import "server-only";
import { z } from "zod";
import type { BaserowConfig } from "./client";
import { reviewedBaserowSchemaHash,BaserowError } from "./client";
import type { BaserowWorkerDb } from "./worker";
import { buildCompanyProfile,PROFILE_GENERATOR_VERSION,type SourcedCompanyProfile,type ProfileInput } from "./profile";
import { ProfileError } from "./profile-web";
import { BASEROW_MAPPING_VERSION } from "./schema";
import { reviewedStagingSchemaHash } from "./staging-client";
const inputSchema=z.object({tableId:z.union([z.literal(847),z.literal(841)]).optional(),name:z.string().min(1).max(300),rowId:z.number().int().positive().safe(),preparedSummary:z.string().max(20000).nullable(),
  aboutText:z.string().max(20000).nullable(),website:z.string().max(2048).nullable()});
const profileSchema=z.object({summary:z.string().min(120).max(1600),sourceKind:z.enum(["baserow","website"]),sourceUrl:z.string().max(2048).nullable(),
  sourceUrls:z.array(z.string().url().max(2048)).max(3),contentHash:z.string().regex(/^[a-f0-9]{64}$/),generatorVersion:z.literal(PROFILE_GENERATOR_VERSION),
  excerptKind:z.enum(["prepared_summary","source_excerpt"]),extracts:z.array(z.object({url:z.string().max(2048).nullable(),text:z.string().max(12000)})).min(1).max(3)}).strict();
export async function runCompanyProfileWorker(db:BaserowWorkerDb,config:BaserowConfig,options:{
  build?:(input:ProfileInput)=>Promise<SourcedCompanyProfile>;random?:()=>number;
}={}) {
  const rpc=async(name:string,args:Record<string,unknown>)=>{const query=db.rpc(name,args),result=await(query.abortSignal?query.abortSignal(AbortSignal.timeout(5000)):query);
    if(result.error)throw new Error("Company profile storage is unavailable.");return result.data;};
  const source=await rpc("read_crm_baserow_worker_source",{p_org_id:config.orgId}) as Record<string,unknown>|null;
  if(!source||source.profiles_enabled!==true)return {status:"disabled",claimed:0};
  if(source.org_id!==config.orgId||source.instance_origin!==config.origin||source.database_id!==config.databaseId||source.company_table_id!==config.tableId||
    source.mapping_version!==BASEROW_MAPPING_VERSION||source.schema_hash!==reviewedBaserowSchemaHash())throw new BaserowError("configuration");
  if(source.coverage_version===2&&source.coverage_schema_hash!==reviewedStagingSchemaHash())throw new BaserowError("configuration");
  await rpc("reconcile_crm_company_profiles",{p_org_id:config.orgId,p_source_id:source.id});
  const claimed=await rpc("claim_crm_company_profile",{p_org_id:config.orgId,p_source_id:source.id});if(!claimed)return {status:"idle",claimed:0};
  const parsed=z.object({id:z.uuid(),lease_id:z.uuid(),org_id:z.literal(config.orgId),source_id:z.literal(String(source.id)),attempts:z.number().int().min(1).max(8),
    profileInput:inputSchema,cached:z.unknown().nullable()}).safeParse(claimed);
  if(!parsed.success)throw new Error("Invalid profile lease scope.");const job=parsed.data;
  const finish=async(status:string,result:SourcedCompanyProfile|null,error:string|null,retry=60,reused=false)=>{
    const outcome=await rpc("finish_crm_company_profile",{p_org_id:config.orgId,p_job_id:job.id,p_lease_id:job.lease_id,p_status:status,p_result:result,p_error:error,p_retry_seconds:retry,p_reused:reused});
    if(!["completed","failed","retry","cancelled","lease_lost"].includes(String(outcome)))throw new Error("Unconfirmed profile result.");return {status:String(outcome),claimed:1};};
  try{
    const cached=profileSchema.safeParse(job.cached);
    const result=cached.success?cached.data:await (options.build??buildCompanyProfile)(job.profileInput);
    const validated=profileSchema.safeParse(result);if(!validated.success)throw new ProfileError("invalid_content");
    return {...await finish("current",validated.data,null,60,cached.success),reused:cached.success};
  }catch(error){if(!(error instanceof ProfileError))throw error;
    const retry=["website_timeout","website_unavailable"].includes(error.code)&&job.attempts<8;
    const seconds=Math.min(3600,Math.ceil(20*2**(job.attempts-1)+15*Math.max(0,Math.min(1,(options.random??Math.random)()))));
    return await finish(retry?"retry":["no_useful_text","website_restricted","unsafe_destination"].includes(error.code)?"unavailable":"failed",null,error.code,seconds);
  }
}
