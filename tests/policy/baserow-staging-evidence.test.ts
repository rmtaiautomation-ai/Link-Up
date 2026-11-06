import {expect,test,vi} from 'vitest';
import {StagingBaserowClient,evidenceContract} from '@/lib/baserow/staging-client';
import {LEAD_FIELDS} from '@/lib/baserow/staging';
import {TABLE_CONTRACTS,REVIEWED_BASEROW_ORIGIN} from '@/lib/baserow/schema';
let seq=0;const orgId='a0000000-0000-4000-8000-000000000001';
function fixture(options:{foreignEvidence?:boolean;wrongTarget?:boolean;orphan?:boolean;video?:boolean;foreignTable?:number}={}){
 const calls:{path:string;method:string}[]=[];
 const company={id:54,...Object.fromEntries(TABLE_CONTRACTS.companies.fields.map(([id,,type])=>['field_'+id,type==='boolean'?false:type==='link_row'?[]:null])),field_8153:'Company A',field_8242:[{id:1}]};
 const lead={id:1,...Object.fromEntries(Object.values(LEAD_FIELDS[841]).map(id=>['field_'+id,null])),field_8033:'Lead B',field_8037:'person@example.test',field_8058:options.video?'1':null};
 const linked=options.foreignEvidence?55:54;
 const http=vi.fn(async(u:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(u));expect(init?.method).toBe('GET');expect(url.origin).toBe(REVIEWED_BASEROW_ORIGIN);calls.push({path:url.pathname,method:init!.method!});
  const table=Number(url.pathname.match(/table\/(\d+)/)?.[1]),detail=/\/table\/\d+\/\d+\/$/.test(url.pathname);
  let body:unknown;
  if(url.pathname.includes('all-tables'))body=[840,841,842,845,847,848,849,850,851,852,854].map(id=>({id,database_id:id===options.foreignTable?264:263}));
  else if(url.pathname.includes('/fields/')){
   if(table===847)body=[...TABLE_CONTRACTS.companies.fields.map(([id,name,type,...rest])=>({id,name,type,link_row_table_id:rest[0]})),{id:8242,name:'Recommended Service',type:'link_row',link_row_table_id:options.wrongTarget?852:848}];
   else if(table===852)body=TABLE_CONTRACTS.contacts.fields.map(([id,name,type,...rest])=>({id,name,type,link_row_table_id:rest[0]}));
   else if([840,848,851,854].includes(table))body=evidenceContract[table as keyof typeof evidenceContract].map(f=>({id:f[0],name:f[1],type:f[2],link_row_table_id:f.length>3?f[3]:undefined}));
   else body=Object.entries(LEAD_FIELDS[table as 841]).map(([key,id])=>({id,name:({name:'Field 1',first:'first_name',last:'last_name',title:'job_title',email:'email',phone:'phone',website:'website',category:'category',locationHint:'city_tab',videoQueueRow:'video_queue_row_id'} as Record<string,string>)[key],type:'text'}));
  }else{
   const rows=table===847?[company]:table===841?[lead]:table===852?[{id:1,field_8252:'person@example.test',field_8258:[{id:options.orphan?999:54}]}]:table===848?[{id:1,field_8196:'Service',field_8197:'Service description',field_8198:null}]:table===851?[{id:1,field_8222:'Opportunity',field_8223:'Research opportunity notes',field_8227:null,field_8228:[{id:linked}]}]:table===854?[{id:1,field_8277:'Reply',field_8285:{value:'Positive'},field_8287:{value:'Complete'},field_8307:'Reply subject',field_8309:'2026-11-05',field_8319:[{id:linked}]}]:table===840?[{id:1,field_8002:'Production job',field_8015:'https://example.test/video',field_8016:null,field_8029:{value:'Complete'}}]:[];
   body=detail?rows[0]:{count:rows.length,next:null,results:rows};
  }
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
 });return {c:new StagingBaserowClient({orgId,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:'evidence-fixture-token-'+(++seq)},{fetch:http}),calls};
}
test('explicit service/opportunity/reply relationships retain separate provenance with coinciding row numbers',async()=>{const {c,calls}=fixture();const r=await c.byRef(orgId,{tableId:847,rowId:54});expect(r.evidence?.map(e=>[e.tableId,e.rowId,e.kind])).toEqual([[848,1,'service'],[851,1,'opportunity'],[854,1,'reply']]);expect(calls.every(c=>c.method==='GET')).toBe(true);expect(JSON.stringify(r.evidence)).not.toContain('field_8304');});
test('an unrelated reply/opportunity is refused even if provider ignores the relation filter',async()=>{const {c}=fixture({foreignEvidence:true});await expect(c.byRef(orgId,{tableId:847,rowId:54})).rejects.toHaveProperty('code','source_conflict');});
test('a changed explicit service relationship target is refused',async()=>{const {c}=fixture({wrongTarget:true});await expect(c.byRef(orgId,{tableId:847,rowId:54})).rejects.toHaveProperty('code','schema_changed');});
test('empty tables are not queried as prospect sources',async()=>{const {c,calls}=fixture();const s=await c.snapshot(orgId);expect(s.tables).toEqual([841,847]);expect(calls.some(c=>/table\/(840|842|845)\//.test(c.path))).toBe(false);});
test('one contact email can discover different company candidates without merging or verifying them',async()=>{const {c}=fixture(),s=await c.snapshot(orgId);const candidates=await c.contactCandidates(orgId,'PERSON@example.test',s);expect(candidates.map(c=>[c.tableId,c.id])).toEqual([[847,54],[841,1]]);expect(candidates.find(c=>c.tableId===841)?.phoneVerified).toBe(false);});
test('orphaned contact links do not invent an independent company',async()=>{const {c}=fixture({orphan:true}),s=await c.snapshot(orgId);expect((await c.contactCandidates(orgId,'person@example.test',s)).map(c=>[c.tableId,c.id])).toEqual([[841,1]]);});
test('related history cannot be read from a table moved to another database',async()=>{const {c}=fixture({foreignTable:849});await expect(c.byRef(orgId,{tableId:847,rowId:54})).rejects.toHaveProperty('code','scope_mismatch');});
test('contact-email discovery cannot inspect contacts in another database',async()=>{const {c}=fixture({foreignTable:852}),s=await c.snapshot(orgId);await expect(c.contactCandidates(orgId,'person@example.test',s)).rejects.toHaveProperty('code','scope_mismatch');});
