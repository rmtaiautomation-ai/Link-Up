import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { BaserowClient,BaserowError,baserowReadGate,type BaserowConfig,type MappedCompanySource } from "./client";
import { REVIEWED_BASEROW_ORIGIN } from "./schema";
import { companyWebsite } from "./website";
import { LEAD_FIELDS,STAGING_PROSPECT_TABLES,validSourceRef,type SourceRef,type StagingSnapshot,type SourceEvidence } from "./staging";
import { normalizeCompanyEmail } from "./matching";
export const reviewedStagingSchemaHash=()=>createHash("sha256").update(JSON.stringify({version:2,tables:STAGING_PROSPECT_TABLES,fields:{841:LEAD_FIELDS[841]},evidence:evidenceFields,phoneVerified:false,locationVerified:false})).digest("hex");
const pages=z.object({count:z.number().int().min(0).max(5000),next:z.string().nullable(),results:z.array(z.record(z.string(),z.unknown())).max(200)});
const cache=new Map<string,StagingSnapshot>(),inflight=new Map<string,Promise<StagingSnapshot>>();
const metadata=z.array(z.object({id:z.number().int().positive(),name:z.string(),type:z.string(),link_row_table_id:z.number().int().nullish()})).max(1000);
const namedFields={name:"Field 1",first:"first_name",last:"last_name",title:"job_title",email:"email",phone:"phone",website:"website",category:"category",locationHint:"city_tab"} as const;
const evidenceFields={
  847:[[8242,"Recommended Service","link_row",848]],
  848:[[8196,"Service Name","text"],[8197,"Description","long_text"],[8198,"Category","text"]],
  851:[[8222,"Name","text"],[8223,"Notes","long_text"],[8227,"Updated","date"],[8228,"Company","link_row",847]],
  854:[[8277,"Name","text"],[8285,"Classification Intent","single_select"],[8287,"Processing Status","single_select"],[8307,"Subject","text"],[8309,"Received At","date"],[8319,"Matched Company","link_row",847]],
} as const;
export const evidenceContract=evidenceFields;
type LeadRow=Record<string,string|number|null>&{id:number};
/** Staging-only adapter; every network request is a constructed authenticated GET.
 * Use one bounded fetch supplied by the caller for the whole worker invocation. */
export class StagingBaserowClient {
  readonly base:BaserowClient;
  #fetch:typeof fetch; #now:()=>number; #key:string;#boundTables=new Set<number>();#evidenceTruncated=false;
  constructor(readonly config:BaserowConfig,options:{fetch?:typeof fetch;now?:()=>number}={}) {
    this.base=new BaserowClient(config,options);this.#fetch=options.fetch??fetch;this.#now=options.now??Date.now;
    this.#key=JSON.stringify([this.base.scope,reviewedStagingSchemaHash(),createHash("sha256").update(config.token).digest("hex")]);
  }
  async #get(path:string,deadline:number):Promise<unknown>{
    const url=new URL(path,REVIEWED_BASEROW_ORIGIN),remaining=Math.min(8000,deadline-this.#now());
    if(url.origin!==REVIEWED_BASEROW_ORIGIN||!/^\/api\/database\/(tables\/all-tables\/|(?:fields|rows)\/table\/(?:841|847|848|851|854)\/(?:\d+\/)?)$/.test(url.pathname)||remaining<=0)throw new BaserowError(remaining<=0?"timeout":"configuration");
    return baserowReadGate(REVIEWED_BASEROW_ORIGIN).run(async()=>{try{
      const available=Math.min(8000,deadline-this.#now());if(available<=0)throw new BaserowError("timeout");
      const r=await this.#fetch(url.href,{method:"GET",headers:{Authorization:`Token ${this.config.token}`,Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(available)});
      if(!r.ok){await r.body?.cancel();throw new BaserowError(r.status===401||r.status===403?"auth":r.status===404?"source_missing":r.status===429?"rate_limit":"unavailable");}
      if(!/\bapplication\/json\b/i.test(r.headers.get("content-type")??"")||Number(r.headers.get("content-length")??0)>2097152){await r.body?.cancel();throw new BaserowError("invalid_response");}
      const reader=r.body?.getReader();if(!reader)throw new BaserowError("invalid_response");let size=0;const chunks:Uint8Array[]=[];
      try{for(;;){const c=await reader.read();if(c.done)break;size+=c.value.length;if(size>2097152){await reader.cancel();throw new BaserowError("invalid_response");}chunks.push(c.value);}}finally{reader.releaseLock();}
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    }catch(e){if(e instanceof BaserowError)throw e;throw new BaserowError(e instanceof Error&&["AbortError","TimeoutError"].includes(e.name)?"timeout":e instanceof SyntaxError?"invalid_response":"unavailable");}},remaining);
  }
  async #binding(deadline:number){
    const result=z.array(z.object({id:z.number().int(),database_id:z.number().int()})).max(2000).safeParse(await this.#get('/api/database/tables/all-tables/',deadline));
    if(!result.success||STAGING_PROSPECT_TABLES.some(id=>result.data.filter(t=>t.id===id&&t.database_id===263).length!==1))throw new BaserowError("scope_mismatch");
    this.#boundTables=new Set(result.data.filter(t=>t.database_id===263).map(t=>t.id));
  }
  async #fields(tableId:841|842|845,deadline:number){
    const parsed=metadata.safeParse(await this.#get(`/api/database/fields/table/${tableId}/`,deadline));
    if(!parsed.success||new Set(parsed.data.map(f=>f.id)).size!==parsed.data.length)throw new BaserowError("schema_changed");
    for(const [key,id] of Object.entries(LEAD_FIELDS[tableId]))if(!parsed.data.some(f=>f.id===id&&f.name===namedFields[key as keyof typeof namedFields]&&f.type==="text"))throw new BaserowError("schema_changed");
  }
  #row(tableId:841|842|845,value:unknown){
    const shape:Record<string,z.ZodType>={id:z.number().int().positive().max(999999999999999)};
    for(const id of Object.values(LEAD_FIELDS[tableId]))shape[`field_${id}`]=z.string().max(20000).nullable();
    const row=z.object(shape).safeParse(value);if(!row.success)throw new BaserowError("invalid_response");
    return row.data as LeadRow;
  }
  async #leadRows(tableId:841|842|845,deadline:number){
    await this.#fields(tableId,deadline);const rows:LeadRow[]=[];let count:number|undefined;
    for(let page=1;page<=25;page++){
      const parsed=pages.safeParse(await this.#get(`/api/database/rows/table/${tableId}/?size=200&page=${page}&include=${Object.values(LEAD_FIELDS[tableId]).map(i=>`field_${i}`).join(',')}`,deadline));
      if(!parsed.success)throw new BaserowError("invalid_response");const p=parsed.data,more=page*200<p.count;
      if(count!==undefined&&count!==p.count||p.results.length!==Math.min(200,Math.max(0,p.count-(page-1)*200))||Boolean(p.next)!==more)throw new BaserowError("incomplete");
      count=p.count;rows.push(...p.results.map(v=>this.#row(tableId,v)));
      if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new BaserowError("incomplete");
      if(!more)return rows;
    }throw new BaserowError("incomplete");
  }
  async snapshot(orgId:string):Promise<StagingSnapshot>{
    if(orgId!==this.config.orgId)throw new BaserowError("scope_mismatch");
    const cached=cache.get(this.#key);if(cached&&cached.observedAt<=this.#now()&&cached.expiresAt>this.#now())return cached;
    const pending=inflight.get(this.#key);if(pending)return pending;
    const work=(async()=>{
      const started=this.#now(),deadline=started+25000;await this.#binding(deadline);
      const leads=[];
      // Walk populated prospect tables sequentially in staging table order.
      // A partial/denied source cannot become a confident all-source match.
      for(const t of [841] as const){for(const row of await this.#leadRows(t,deadline)){
        const f=LEAD_FIELDS[t],name=row[`field_${f.name}`] as string|null;
        if(!name?.trim())continue; // Blank placeholder is not a company.
        if(name.length>300||/[\u0000-\u001f\u007f]/.test(name))throw new BaserowError("invalid_response");
        const email=normalizeCompanyEmail(row[`field_${f.email}`] as string|null);
        leads.push({id:row.id,tableId:t,name,phones:[],companyEmails:[],contactEmails:email?[email]:[],phoneVerified:false,country:null,city:null,region:null,archived:false});
      }}
      const base=await this.base.companySnapshot(orgId);
      const candidates=base.candidates.map(c=>({...c,tableId:847 as const,phoneVerified:true}));
      if(this.#now()>=deadline)throw new BaserowError("timeout");
      const result:StagingSnapshot={...base,coverageVersion:2,tables:STAGING_PROSPECT_TABLES,observedAt:Math.min(started,base.observedAt),expiresAt:Math.min(started+60000,base.expiresAt),candidates:[...candidates,...leads],sourceCount:candidates.length+leads.length};
      if(cache.size>=16&&!cache.has(this.#key))cache.delete(cache.keys().next().value!);cache.set(this.#key,result);return result;
    })();inflight.set(this.#key,work);try{return await work;}finally{inflight.delete(this.#key);}
  }
  async byRef(orgId:string,ref:SourceRef):Promise<MappedCompanySource>{
    if(orgId!==this.config.orgId||!validSourceRef(ref))throw new BaserowError("scope_mismatch");
    const deadline=this.#now()+20000;await this.#binding(deadline);
    this.#evidenceTruncated=false;
    if(ref.tableId===847){if([849,850,852].some(t=>!this.#boundTables.has(t)))throw new BaserowError("scope_mismatch");const row=await this.base.companyById(orgId,ref.rowId),evidence=await this.#evidence(ref.rowId,deadline);return {...row,sourceTableId:847,evidence,evidenceTruncated:this.#evidenceTruncated};}
    await this.#fields(ref.tableId,deadline);
    const f=LEAD_FIELDS[ref.tableId],row=this.#row(ref.tableId,await this.#get(`/api/database/rows/table/${ref.tableId}/${ref.rowId}/?include=${Object.values(f).map(i=>`field_${i}`).join(',')}`,deadline));
    const text=(id:number,max:number)=>{const v=row[`field_${id}`] as string|null;if(v&&v.length>max)throw new BaserowError("invalid_response");return v?.trim()||null;};
    const name=text(f.name,300);if(row.id!==ref.rowId||!name||/[\u0000-\u001f\u007f]/.test(name))throw new BaserowError("source_missing");
    return {id:row.id,sourceTableId:ref.tableId,name,phone:null,researchEmail:text(f.email,320),ownerFirstName:null,ownerLastName:null,
      city:null,region:null,country:null,website:companyWebsite(text(f.website,2048),text(f.website,2048)),domain:null,industry:text(f.category,300),subIndustry:null,
      preparedSummary:null,researchNotes:null,personalization:null,archived:false,contactIds:[],outreachIds:[],activityIds:[],
      sourceContact:{firstName:text(f.first,300),lastName:text(f.last,300),title:text(f.title,300),email:text(f.email,320),phone:text(f.phone,100)},sourceLocationHint:text(f.locationHint,300),evidence:[]};
  }
  async contactCandidates(orgId:string,email:string,snapshot:StagingSnapshot){
    if(orgId!==this.config.orgId||snapshot.scope.orgId!==orgId||!snapshot.complete||snapshot.expiresAt<=this.#now())throw new BaserowError("scope_mismatch");
    const key=normalizeCompanyEmail(email);if(!key)return [];
    await this.#binding(this.#now()+20000);if(!this.#boundTables.has(852))throw new BaserowError("scope_mismatch");
    const companyRows=await this.base.contactEmailCompanyRows(orgId,key);
    return snapshot.candidates.filter(c=>!c.archived&&(c.tableId===847?companyRows.includes(c.id):c.contactEmails?.includes(key)));
  }
  async #evidenceRows(table: keyof typeof evidenceFields,deadline:number,companyRow?:number,exactRow?:number){
    if(!this.#boundTables.has(table))throw new BaserowError("scope_mismatch");
    const fields=evidenceFields[table],meta=metadata.safeParse(await this.#get(`/api/database/fields/table/${table}/`,deadline));
    // Validate both field identity and explicit relationship target.
    const raw=meta.success?meta.data:[];
    if(!meta.success||new Set(raw.map(f=>f.id)).size!==raw.length||fields.some(field=>{const [id,name,type]=field,target=field.length>3?field[3]:undefined;return !raw.some(f=>f.id===id&&f.name===name&&f.type===type&&(target===undefined||f.link_row_table_id===target));}))throw new BaserowError("schema_changed");
    const read=(r:Record<string,unknown>)=>{if(!Number.isSafeInteger(r.id)||Number(r.id)<=0)throw new BaserowError("invalid_response");for(const [id,,type] of fields){const v=r[`field_${id}`];if(type==='link_row'){if(!z.array(z.object({id:z.number().int().positive()})).max(1000).safeParse(v).success)throw new BaserowError("invalid_response");}else if(type==='single_select'){if(!z.object({value:z.string().max(300)}).nullable().safeParse(v).success)throw new BaserowError("invalid_response");}else if(v!==null&&(typeof v!=='string'||v.length>20000))throw new BaserowError("invalid_response");}return r;};
    const include=fields.map(f=>`field_${f[0]}`).join(',');
    if(exactRow){const value=z.record(z.string(),z.unknown()).parse(await this.#get(`/api/database/rows/table/${table}/${exactRow}/?include=${include}`,deadline));if(value.id!==exactRow)throw new BaserowError("invalid_response");return [read(value)];}
    const link=table===851?8228:8319;
    const p=pages.safeParse(await this.#get(`/api/database/rows/table/${table}/?size=200&include=${include}&filter__field_${link}__link_row_has=${companyRow}`,deadline));
    if(!p.success)throw new BaserowError("invalid_response");if(p.data.results.length!==Math.min(200,p.data.count)||Boolean(p.data.next)!==(p.data.count>200)||new Set(p.data.results.map(r=>r.id)).size!==p.data.results.length)throw new BaserowError("incomplete");
    if(p.data.count>100)this.#evidenceTruncated=true;
    return p.data.results.slice(0,100).map(read).map(r=>{if(!(r[`field_${link}`] as {id:number}[]).some(v=>v.id===companyRow))throw new BaserowError("source_conflict");return r;});
  }
  #text(r:Record<string,unknown>,id:number,max=1000){const v=r[`field_${id}`];return typeof v==='string'?v.slice(0,max):v&&typeof v==='object'&&'value' in v&&typeof v.value==='string'?v.value.slice(0,max):null;}
  async #evidence(companyRow:number,deadline:number):Promise<SourceEvidence[]>{
    const owner=(await this.#evidenceRows(847,deadline,undefined,companyRow))[0]!;
    const serviceIds=owner.field_8242 as {id:number}[];if(serviceIds.length>10)throw new BaserowError("incomplete");const result:SourceEvidence[]=[];
    for(const link of serviceIds){const r=(await this.#evidenceRows(848,deadline,undefined,link.id))[0]!;result.push({tableId:848,rowId:link.id,kind:'service',title:this.#text(r,8196,300),summary:this.#text(r,8197),status:this.#text(r,8198,300),date:null,url:null});}
    for(const table of [851,854] as const)for(const r of await this.#evidenceRows(table,deadline,companyRow))result.push({tableId:table,rowId:Number(r.id),kind:table===851?'opportunity':'reply',title:this.#text(r,table===851?8222:8307,300),summary:table===851?this.#text(r,8223):this.#text(r,8285,300),status:table===854?this.#text(r,8287,300):null,date:this.#text(r,table===851?8227:8309,100),url:null});
    if(result.length>100)this.#evidenceTruncated=true;return result.slice(0,100);
  }
}
