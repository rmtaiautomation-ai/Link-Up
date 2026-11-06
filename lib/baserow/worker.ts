import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { BaserowClient, BaserowError, reviewedBaserowSchemaHash, type BaserowConfig, type MappedCompanySource, type RelatedResearchRow } from "./client";
import { matchBaserowCompany, matchLegacyBaserowCompany, COMPANY_MATCH_POLICY, normalizeCompanyName,normalizeCompanyPhone, type CompanySnapshot } from "./matching";
import { BASEROW_MAPPING_VERSION, TABLE_CONTRACTS } from "./schema";
import { companyWebsite } from "./website";
import { StagingBaserowClient,reviewedStagingSchemaHash } from "./staging-client";
import { matchStagingCompany,sourceEvidenceSchema,type StagingSnapshot,type SourceRef } from "./staging";

type RpcResult = { data: unknown; error: unknown };
type RpcQuery = PromiseLike<RpcResult> & { abortSignal?: (signal: AbortSignal) => PromiseLike<RpcResult> };
export type BaserowWorkerDb = { rpc: (name: string, args: Record<string, unknown>) => RpcQuery };
type Adapter = Pick<BaserowClient, "companySnapshot" | "companyById" | "relatedRows">;
const revision = z.coerce.number().int().nonnegative().safe();
const jobSchema = z.object({ id: z.uuid(), org_id: z.uuid(), source_id: z.uuid(), client_id: z.uuid(),
  company_id: z.uuid().nullable(), meeting_id: z.uuid(), kind: z.enum(["match","refresh"]), lease_id: z.uuid(), attempts: z.number().int().min(1).max(8),
  input: z.object({ companyName: z.string().max(300).nullable(),companyPhone:z.string().max(100).optional(),
    companyEmail:z.string().max(320).optional(),companyCity:z.string().max(300).optional(),companyRegion:z.string().max(300).optional(),companyCountry:z.string().regex(/^[A-Z]{2}$/).optional(),policyVersion:z.literal(COMPANY_MATCH_POLICY).optional(),identifierIssues:z.partialRecord(z.enum(["companyPhone","companyEmail","companyCity","companyRegion","companyCountry"]),z.enum(["invalid","conflicting"])).optional(),identifiersIssue:z.literal("invalid_identifiers").optional() }).strict(),
  accepted_company_name: z.string().max(300).nullable(),
  contact_company_conflict: z.boolean(),
  source_table_id:z.number().int().optional(), coverage_version:z.number().int().optional(),contact_email:z.string().max(320).nullable().optional(),
  source_row_id: z.number().int().positive().safe().nullable(), stored_match_method: z.enum(["unique_name","company_phone","company_email","company_phone_city","manual"]).nullable() });
const short = (limit: number) => z.string().max(limit).nullable();
const linkIds = z.array(z.number().int().positive().safe()).max(1000);
const importSchema = z.object({ rowId: z.number().int().positive().safe().max(999999999999999), observedRevision: revision,
  mappingVersion: z.literal(BASEROW_MAPPING_VERSION), contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  name: z.string().trim().min(1).max(300).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)), phone: short(100), researchEmail: short(320),
  ownerFirstName: short(300), ownerLastName: short(300), city: short(300), region: short(300), country: short(100),
  website: short(2048), domain: short(300), industry: short(300), subIndustry: short(300), preparedSummary: short(20000),
  contacts: z.array(z.unknown()).max(1000), outreach: z.array(z.unknown()).max(1000), activities: z.array(z.unknown()).max(1000),
  tableId:z.number().int().optional(),
  extra: z.object({ researchNotes: short(20000), personalization: short(20000),sourceLocationHint:short(300).optional(),
    evidenceTruncated:z.boolean().optional(),evidence:sourceEvidenceSchema.optional(),
    sourceContact:z.object({firstName:short(300),lastName:short(300),title:short(300),email:short(320),phone:short(100)}).strict().optional() }).strict() }).strict();

function mappedRelated(kind: "contacts"|"outreach"|"activities", rows: RelatedResearchRow[], companyId: number) {
  const fields = Object.fromEntries(TABLE_CONTRACTS[kind].fields.map(([id,,type]) => [`field_${id}`,
    type==="link_row" ? linkIds : type==="boolean" ? z.boolean() : short(20000)]));
  const schema = z.array(z.object({ id:z.number().int().positive().safe(), companyRowIds:linkIds,
    fields:z.object(fields).strict() }).strict()).max(1000);
  const result = schema.safeParse(rows);
  if (!result.success || new Set(rows.map(row=>row.id)).size!==rows.length || rows.some(row=>!row.companyRowIds.includes(companyId))) throw new BaserowError("invalid_response");
  return result.data;
}
export function buildBaserowImport(row: MappedCompanySource, observedRevision: number,
  related: { contacts: RelatedResearchRow[]; outreach: RelatedResearchRow[]; activities: RelatedResearchRow[] }) {
  if(row.archived) throw new BaserowError("source_conflict");
  // Check reciprocal collections so an ignored/missing link is not accepted as a
  // successful blank refresh. Legacy outreach has two reviewed company paths.
  const sameIds=(a:number[],b:number[])=>a.length===b.length&&a.every(id=>b.includes(id));
  if(!sameIds(row.contactIds,related.contacts.map(r=>r.id)) || !sameIds(row.activityIds,related.activities.map(r=>r.id)) ||
    row.outreachIds.some(id=>!related.outreach.some(r=>r.id===id))) throw new BaserowError("incomplete");
  const value = { rowId:row.id,observedRevision,mappingVersion:BASEROW_MAPPING_VERSION,
    name:row.name,phone:row.phone,researchEmail:row.researchEmail,ownerFirstName:row.ownerFirstName,ownerLastName:row.ownerLastName,
    city:row.city,region:row.region,country:row.country,website:companyWebsite(row.website,row.domain),domain:row.domain,industry:row.industry,subIndustry:row.subIndustry,
    preparedSummary:row.preparedSummary,contacts:mappedRelated("contacts",related.contacts,row.id),
    outreach:mappedRelated("outreach",related.outreach,row.id),activities:mappedRelated("activities",related.activities,row.id),
    ...(row.sourceTableId?{tableId:row.sourceTableId}:{}),
    extra:{researchNotes:row.researchNotes,personalization:row.personalization,...(row.evidence?{evidence:row.evidence,evidenceTruncated:row.evidenceTruncated??false}:{}),...(row.sourceContact?{sourceContact:row.sourceContact,sourceLocationHint:row.sourceLocationHint??null}:{})} };
  const parsed=importSchema.safeParse({...value,contentHash:createHash("sha256").update(JSON.stringify({...value,observedRevision:undefined})).digest("hex")});
  if(!parsed.success)throw new BaserowError("invalid_response");
  return parsed.data;
}

/** One job per invocation. No HTTP in booking ingestion and no source writes. */
export async function runBaserowWorker(db: BaserowWorkerDb, config: BaserowConfig, options: {
  adapter?: Adapter;stagingAdapter?:Pick<StagingBaserowClient,"snapshot"|"byRef"|"contactCandidates">&{base:Pick<BaserowClient,"relatedRows">}; now?:()=>number; random?:()=>number;
} = {}) {
  const now=options.now??Date.now, deadline=now()+40000;
  const rpc=async(name:string,args:Record<string,unknown>)=>{
    const remaining=Math.min(5000,deadline-now());
    if(remaining<=0)throw new BaserowError("timeout");
    const query=db.rpc(name,args);
    const result=await (query.abortSignal ? query.abortSignal(AbortSignal.timeout(remaining)) : query);
    if(result.error)throw new Error("Company enrichment storage is unavailable.");
    return result.data;
  };
  const source=await rpc("read_crm_baserow_worker_source",{p_org_id:config.orgId}) as Record<string,unknown>|null;
  if(!source)return {status:"disabled" as const,claimed:0};
  if(!z.uuid().safeParse(source.id).success || source.org_id!==config.orgId || source.instance_origin!==config.origin ||
    source.database_id!==config.databaseId || source.company_table_id!==config.tableId || source.enabled!==true ||
    source.mapping_version!==BASEROW_MAPPING_VERSION || source.schema_hash!==reviewedBaserowSchemaHash()) throw new BaserowError("configuration");
  const sourceId=source.id as string;
  await rpc("reconcile_crm_baserow_jobs",{p_org_id:config.orgId,p_source_id:sourceId,p_limit:5});
  const claimed=await rpc("claim_crm_baserow_job",{p_org_id:config.orgId,p_source_id:sourceId});
  if(!claimed)return {status:"idle" as const,claimed:0};
  const parsed=jobSchema.safeParse(claimed);
  if(!parsed.success || parsed.data.org_id!==config.orgId || parsed.data.source_id!==sourceId) throw new Error("Invalid enrichment lease scope.");
  const job=parsed.data;
  if((job.coverage_version??1)===2&&(source.coverage_version!==2||source.coverage_schema_hash!==reviewedStagingSchemaHash()))throw new BaserowError("configuration");
  const finish=async(outcome:string,result:unknown=null,error:string|null=null,retrySeconds=60)=>{
    const status=await rpc("finish_crm_baserow_job",{p_org_id:config.orgId,p_job_id:job.id,p_lease_id:job.lease_id,
      p_outcome:outcome,p_result:result,p_error:error,p_retry_seconds:retrySeconds});
    if(!["completed","review_required","retry","failed","cancelled","lease_lost"].includes(String(status))) throw new Error("Unconfirmed enrichment result.");
    return {status:String(status),claimed:1};
  };
  try {
    if(job.input.identifiersIssue||Object.keys(job.input.identifierIssues??{}).some(k=>k!=="companyEmail"))return await finish("review_required",{candidateIds:job.source_row_id?[job.source_row_id]:[]},job.kind==="refresh"?"company_changed":"invalid_identifiers");
    if(job.contact_company_conflict)return await finish("review_required",{candidateIds:job.source_row_id?[job.source_row_id]:[]},"company_changed");
    if(job.kind==="refresh" && (!job.input.companyName?.trim() || !job.accepted_company_name?.trim() ||
      normalizeCompanyName(job.input.companyName)!==normalizeCompanyName(job.accepted_company_name)))
      return await finish("review_required",{candidateIds:job.source_row_id?[job.source_row_id]:[]},"company_changed");
    // Leave five seconds of the invocation budget for recording a failure. The
    // native transport combines this deadline with the adapter's request timeout.
    const boundedFetch:typeof fetch=(input,init)=>{
      const left=deadline-now()-5000;
      if(left<=0)throw new BaserowError("timeout");
      const signal=AbortSignal.timeout(left);
      return fetch(input,{...init,signal:init?.signal ? AbortSignal.any([init.signal,signal]) : signal});
    };
    const adapter=options.adapter??new BaserowClient(config,{fetch:boundedFetch,now});
    if(job.coverage_version===2){
      const staging=options.stagingAdapter??new StagingBaserowClient(config,{fetch:boundedFetch,now});
      let ref:SourceRef={tableId:(job.source_table_id??847) as SourceRef["tableId"],rowId:job.source_row_id??0};
      let staged:StagingSnapshot|undefined,method=job.stored_match_method;
      const matchInput={...job.input,companyName:job.input.companyName??""};
      if(job.kind==="match"){
        staged=await staging.snapshot(config.orgId);const decision=job.input.companyName?.trim()?matchStagingCompany(matchInput,staged,now()):{status:"not_matched" as const,candidates:[]};
        if(decision.status==="pending")throw new BaserowError("incomplete");
        if(decision.status!=="linked"){
          const contactCandidates=decision.status==="not_matched"&&job.contact_email?await staging.contactCandidates(config.orgId,job.contact_email,staged):[];
          const refs=contactCandidates.map(c=>({tableId:c.tableId,rowId:c.id}));
          return await finish(contactCandidates.length||!job.input.companyName?.trim()?"review_required":decision.status,{candidateIds:[],candidateRefs:(contactCandidates.length?refs:decision.candidates).slice(0,100)},contactCandidates.length?"contact_evidence_only":decision.status==="review_required"?decision.reason:!job.input.companyName?.trim()?"missing_company":null);
        }
        ref=decision.ref;method=decision.method;
      }
      const observed=revision.safeParse(await rpc("read_crm_baserow_company_revision_ref",{p_org_id:config.orgId,p_source_id:sourceId,p_table_id:ref.tableId,p_row_id:ref.rowId}));
      if(!observed.success||!method)throw new BaserowError("invalid_response");
      const row=await staging.byRef(config.orgId,ref);
      if(staged){const checked=matchStagingCompany(matchInput,{...staged,candidates:staged.candidates.map(c=>c.tableId===ref.tableId&&c.id===ref.rowId?{...c,name:row.name,phones:row.phone?[row.phone]:[],city:row.city,region:row.region,country:row.country,archived:row.archived}:c)},now());
        if(checked.status!=="linked"||checked.ref.tableId!==ref.tableId||checked.ref.rowId!==ref.rowId||checked.method!==method)throw new BaserowError("incomplete");}
      const [contacts,outreach,activities]=ref.tableId===847?await Promise.all([staging.base.relatedRows(config.orgId,"contacts",ref.rowId),staging.base.relatedRows(config.orgId,"outreach",ref.rowId),staging.base.relatedRows(config.orgId,"activities",ref.rowId)]):[[],[],[]];
      return await finish("linked",{method,import:buildBaserowImport(row,observed.data,{contacts,outreach,activities})});
    }
    let rowId=job.source_row_id, method=job.stored_match_method;
    let snapshot:CompanySnapshot|null=null;
    if(job.kind==="match") {
      if(!job.input.companyName?.trim()) return await finish("review_required",{candidateIds:[]},"missing_company");
      snapshot=await adapter.companySnapshot(config.orgId);
      const match=(job.input.policyVersion?matchBaserowCompany:matchLegacyBaserowCompany)({companyName:job.input.companyName,companyPhone:job.input.companyPhone,companyEmail:job.input.companyEmail,companyCity:job.input.companyCity,companyRegion:job.input.companyRegion,companyCountry:job.input.companyCountry},snapshot,{orgId:config.orgId,origin:config.origin,
        databaseId:config.databaseId,tableId:config.tableId,mappingVersion:BASEROW_MAPPING_VERSION},now());
      if(match.status==="pending")throw new BaserowError("incomplete");
      if(match.status==="not_matched")return await finish("not_matched",{candidateIds:[]});
      if(match.status==="review_required")return await finish("review_required",{candidateIds:match.candidateIds.slice(0,100)},match.candidateIds.length>100?"candidate_limit":match.reason);
      rowId=match.candidateId;method=match.method;
    }
    if(!rowId||!method)throw new BaserowError("invalid_response");
    const observed=revision.safeParse(await rpc("read_crm_baserow_company_revision",{p_org_id:config.orgId,p_source_id:sourceId,p_row_id:rowId}));
    if(!observed.success)throw new BaserowError("invalid_response");
    const row=await adapter.companyById(config.orgId,rowId);
    if(row.id!==rowId)throw new BaserowError("invalid_response");
    if(snapshot && normalizeCompanyName(row.name)!==normalizeCompanyName(job.input.companyName!)) throw new BaserowError("incomplete");
    if(snapshot&&job.input.policyVersion){
      const verified=matchBaserowCompany({companyName:job.input.companyName!,companyPhone:job.input.companyPhone,companyCity:job.input.companyCity,companyRegion:job.input.companyRegion,companyCountry:job.input.companyCountry},
        {...snapshot,candidates:snapshot.candidates.map(c=>c.id===row.id?{...c,name:row.name,phones:row.phone?[row.phone]:[],city:row.city,region:row.region,country:row.country,archived:row.archived}:c)},snapshot.scope,now());
      if(verified.status!=="linked"||verified.candidateId!==row.id||verified.method!==method)throw new BaserowError("incomplete");
    }else if(snapshot&&method==="company_phone"&&normalizeCompanyPhone(row.phone,row.country)!==normalizeCompanyPhone(job.input.companyPhone))throw new BaserowError("incomplete");
    const [contacts,outreach,activities]=await Promise.all([
      adapter.relatedRows(config.orgId,"contacts",rowId),adapter.relatedRows(config.orgId,"outreach",rowId),adapter.relatedRows(config.orgId,"activities",rowId),
    ]);
    const imported=buildBaserowImport(row,observed.data,{contacts,outreach,activities});
    return await finish("linked",{method,import:imported});
  } catch(error) {
    // Unknown storage/programming failures leave the lease intact for bounded
    // recovery. Never turn a failed completion write into a second publication.
    if(!(error instanceof BaserowError))throw error;
    const retryable=["rate_limit","timeout","unavailable","incomplete"].includes(error.code);
    const jitter=Math.min(1,Math.max(0,(options.random??Math.random)()));
    const seconds=Math.max(1,Math.min(3600,Math.max(error.retryAfterSeconds??0,Math.ceil(15*2**(job.attempts-1)+15*jitter))));
    return await finish(retryable&&job.attempts<8?"retry":"failed",null,error.code,seconds);
  }
}
