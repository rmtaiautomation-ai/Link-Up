"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BaserowClient,BaserowError,baserowConfigFromEnvironment,reviewedBaserowSchemaHash } from "./client";
import { normalizeCompanyName,matchBaserowCompany,COMPANY_MATCH_POLICY,type CompanySnapshot,type CompanyMatchInput } from "./matching";
import { buildBaserowImport } from "./worker";
import { readCompanyIdentifiers,type CompanyIdentifiers } from "@/lib/calcom/company";
import { StagingBaserowClient,reviewedStagingSchemaHash } from "./staging-client";
import { matchStagingCompany,sourceEvidenceSchema,STAGING_TABLE_NAMES,type SourceRef,type StagingSnapshot } from "./staging";
import { BASEROW_MAPPING_VERSION } from "./schema";
import { COMPANY_OVERRIDE_FIELDS,companyImportFields,effectiveCompanyFields,validCompanyOverrides,type CompanyField,type CompanyImport } from "./model";
import type { CompanyResearchView,CompanyCandidatePreview,CompanyRefreshData,ResearchResult } from "./display";
const enabled=()=>process.env.BASEROW_CRM_ENABLED==="true";
const id=z.uuid(),revision=z.number().int().nonnegative().safe();
const requestSchema=z.object({coverageVersion:z.number().int().optional(),coverageSchemaHash:z.string().nullable().optional(),rowTableId:z.number().int().optional(),token:id,orgId:id,revision:z.coerce.number().int().nonnegative().safe(),sourceId:id,sourceRevision:z.coerce.number().int().positive().safe(),
  companyId:id.nullable(),companyRevision:z.coerce.number().int().positive().safe().nullable(),rowId:z.number().int().positive().safe().nullable(),
  origin:z.string(),databaseId:z.number(),tableId:z.number(),mappingVersion:z.number(),schemaHash:z.string().nullable()});
function errorMessage(error:unknown) {
  if(error instanceof BaserowError)return error.code==="source_missing"?"The saved company is missing in Baserow. Your last saved information is retained.":
    error.code==="schema_changed"?"The Baserow fields changed. Ask an administrator to review the connection.":"Baserow is temporarily unavailable or its data needs review. Your saved information is retained.";
  return "Could not complete the company request. Reload the record, check your access and try again.";
}
async function authorized(clientId:string) {
  if(!enabled()||!id.safeParse(clientId).success)throw new Error("Unavailable");
  const access=await getAccessState();if(access.kind!=="allowed")throw new Error("Unauthorized");
  const db=await createClient();
  const client=await db.from("clients").select("id,org_id,is_archived").eq("id",clientId).eq("org_id",access.membership.orgId).maybeSingle();
  if(client.error||!client.data||client.data.is_archived)throw new Error("Unavailable");
  const permitted=await db.rpc("can_manage_client_pipeline",{p_client_id:clientId});
  if(permitted.error||permitted.data!==true)throw new Error("Unauthorized");
  return {db,orgId:access.membership.orgId};
}
async function begin(clientId:string,kind:"search"|"select"|"refresh",expectedRevision:number,verification?:Record<string,unknown>) {
  if(!revision.safeParse(expectedRevision).success)throw new Error("Invalid revision");
  const {db,orgId}=await authorized(clientId);
  const config=baserowConfigFromEnvironment(orgId);
  const response=await db.rpc(verification?"begin_crm_baserow_verified_manual":"begin_crm_baserow_manual",{p_client_id:clientId,p_kind:kind,p_expected_revision:expectedRevision,...(verification?{p_input:verification}:{})});
  const parsed=requestSchema.safeParse(response.data);
  if(response.error||!parsed.success||parsed.data.orgId!==orgId)throw new Error("Unavailable or stale");
  const context=parsed.data;
  // Do not send the credential to a database-selected/unreviewed host.
  if(context.origin!==config.origin||context.databaseId!==config.databaseId||context.tableId!==config.tableId||
    context.mappingVersion!==BASEROW_MAPPING_VERSION||context.schemaHash!==reviewedBaserowSchemaHash())throw new BaserowError("configuration");
  if(context.coverageVersion===2&&context.coverageSchemaHash!==reviewedStagingSchemaHash())throw new BaserowError("configuration");
  const contact=context.coverageVersion===2?await db.from("clients").select("email").eq("id",clientId).eq("org_id",orgId).single():null;
  if(contact?.error)throw new Error("Contact unavailable");
  return {context,config,contactEmail:contact?.data?.email as string|undefined,adapter:new BaserowClient(config),staging:context.coverageVersion===2?new StagingBaserowClient(config):null,admin:createAdminClient()};
}
type ManualContext=Awaited<ReturnType<typeof begin>>;
async function finish(clientId:string,work:ManualContext,imported:ReturnType<typeof buildBaserowImport>|null,replace=false,error:string|null=null) {
  const result=await work.admin.rpc("finish_crm_baserow_manual",{p_client_id:clientId,p_token:work.context.token,p_import:imported,p_replace:replace,p_error:error});
  if(result.error||result.data!==(error?"failed":"completed"))throw new Error("State or access changed");
}
async function importSelectedCompany(clientId:string,work:ManualContext,selected:number,confirmReplace:boolean,proof?:{input:CompanyMatchInput;snapshot:CompanySnapshot;method:string},tableId:number=847,stagingProof?:{input:CompanyMatchInput;snapshot:StagingSnapshot;method:string}) {
  const observed=await work.admin.rpc(work.staging?"read_crm_baserow_company_revision_ref":"read_crm_baserow_company_revision",{p_org_id:work.config.orgId,p_source_id:work.context.sourceId,p_row_id:selected,...(work.staging?{p_table_id:tableId}:{})});
  const version=z.coerce.number().int().nonnegative().safe().safeParse(observed.data);
  if(observed.error||!version.success)throw new Error("Unavailable");
  if(!work.staging&&tableId!==847)throw new BaserowError("configuration");
  const row=work.staging?await work.staging.byRef(work.config.orgId,{tableId:tableId as SourceRef["tableId"],rowId:selected}):await work.adapter.companyById(work.config.orgId,selected);
  if(stagingProof){const verified=matchStagingCompany(stagingProof.input,{...stagingProof.snapshot,candidates:stagingProof.snapshot.candidates.map(c=>c.tableId===tableId&&c.id===selected?{...c,name:row.name,phones:row.phone?[row.phone]:[],city:row.city,region:row.region,country:row.country,archived:row.archived}:c)});if(verified.status!=="linked"||verified.ref.tableId!==tableId||verified.ref.rowId!==selected||verified.method!==stagingProof.method)throw new BaserowError("incomplete");}
  if(row.id!==selected)throw new BaserowError("invalid_response");
  if(proof){const verified=matchBaserowCompany(proof.input,{...proof.snapshot,candidates:proof.snapshot.candidates.map(c=>c.id===selected?{...c,name:row.name,phones:row.phone?[row.phone]:[],city:row.city,region:row.region,country:row.country,archived:row.archived}:c)},proof.snapshot.scope);if(verified.status!=="linked"||verified.candidateId!==selected||verified.method!==proof.method)throw new BaserowError("incomplete");}
  const [contacts,outreach,activities]=tableId!==847?[[],[],[]]:await Promise.all([work.adapter.relatedRows(work.config.orgId,"contacts",selected),
    work.adapter.relatedRows(work.config.orgId,"outreach",selected),work.adapter.relatedRows(work.config.orgId,"activities",selected)]);
  await finish(clientId,work,buildBaserowImport(row,version.data,{contacts,outreach,activities}),confirmReplace);
}
export async function findBaserowCompany(clientId:string,query:string,expectedRevision:number):Promise<ResearchResult<{candidates:CompanyCandidatePreview[];total:number}>> {
  const search=z.string().trim().min(2).max(300).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)).safeParse(query);
  if(!search.success)return {ok:false,error:"Enter at least two characters of the company name."};
  let work:ManualContext|undefined;
  try{
    work=await begin(clientId,"search",expectedRevision);
    const snapshot=work.staging?await work.staging.snapshot(work.config.orgId):await work.adapter.companySnapshot(work.config.orgId),needle=normalizeCompanyName(search.data);
    const matches=snapshot.candidates.filter(c=>!c.archived&&normalizeCompanyName(c.name).includes(needle))
      .sort((a,b)=>Number(normalizeCompanyName(b.name)===needle)-Number(normalizeCompanyName(a.name)===needle)||a.name.localeCompare(b.name)||a.id-b.id);
    // Recheck the actor's current permission/revisions after the external read.
    await finish(clientId,work,null);
    return {ok:true,data:{candidates:matches.slice(0,20).map(c=>({...('tableId' in c?{tableId:Number(c.tableId),sourceName:STAGING_TABLE_NAMES[c.tableId as SourceRef['tableId']]}:{}),rowId:c.id,name:c.name,phone:c.phones[0]?.slice(0,100)??null,country:c.country?.slice(0,100)??null,city:c.city?.slice(0,300)??null,region:c.region?.slice(0,300)??null})),total:matches.length}};
  }catch(error){if(work){try{await finish(clientId,work,null,false,error instanceof BaserowError?error.code:"request_failed");}catch{}}
    return {ok:false,error:errorMessage(error)};}
}
export async function importBaserowCompany(clientId:string,kind:"select"|"refresh",rowId:number|null,expectedRevision:number,confirmReplace=false,sourceTableId:number=847):Promise<ResearchResult<null>> {
  if(![847,841].includes(sourceTableId)||!["select","refresh"].includes(kind)||!z.boolean().safeParse(confirmReplace).success||kind==="select"&&!z.number().int().positive().safe().safeParse(rowId).success)
    return {ok:false,error:"Choose a valid company."};
  let work:ManualContext|undefined;
  try{
    work=await begin(clientId,kind,expectedRevision);
    const selected=kind==="refresh"?work.context.rowId:rowId;
    if(!selected)throw new Error("No saved company");
    if(kind==="select"&&work.context.rowId&&(work.context.rowId!==selected||(work.context.rowTableId??847)!==sourceTableId)&&!confirmReplace)throw new Error("Confirm replacement");
    await importSelectedCompany(clientId,work,selected,confirmReplace,undefined,kind==="refresh"?work.context.rowTableId??847:sourceTableId);
    revalidatePath(`/meetings/clients/${clientId}`);return {ok:true,data:null};
  }catch(error){if(work){try{await finish(clientId,work,null,false,error instanceof BaserowError?error.code:"request_failed");}catch{}}
    return {ok:false,error:errorMessage(error)};}
}
/** One user action: refresh the exact linked company (or safely resolve a missing
 * link), then queue its profile using the newly saved revision. Each publication
 * retains the existing actor, tenant, reservation, revision and lease guards.
 */
export async function refreshCompanyResearch(clientId:string,expectedRevision:number,options:{search?:string;tableId?:number;rowId?:number;confirmReplace?:boolean;companyPhone?:string|null;companyCity?:string|null;companyRegion?:string|null;companyCountry?:string|null}={}):Promise<ResearchResult<CompanyRefreshData>> {
  const input=z.object({search:z.string().trim().max(300).refine(v=>v.length===0||v.length>=2).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)).optional(),
    tableId:z.union([z.literal(847),z.literal(841)]).optional(),rowId:z.number().int().positive().safe().optional(),confirmReplace:z.boolean().optional(),companyPhone:z.string().max(100).nullable().optional(),companyCity:z.string().max(300).nullable().optional(),companyRegion:z.string().max(300).nullable().optional(),companyCountry:z.string().max(100).nullable().optional()}).strict().safeParse(options);
  if(!id.safeParse(clientId).success||!revision.safeParse(expectedRevision).success||!input.success)return {ok:false,error:"Reload the record and choose a valid company."};
  let work:ManualContext|undefined;
  try {
    const current=await getCompanyResearch(clientId);
    if(!current?.canManage||current.revision!==expectedRevision)throw new Error("Access or company changed");
    const review=Boolean(current.bookingReviewRequired||current.matchStatus==="review_required"||current.rowId&&input.data.search!==undefined);
    const selecting=!current.rowId||review||input.data.rowId!==undefined;
    if(input.data.tableId!==undefined&&input.data.rowId===undefined)return {ok:false,error:"Choose a source record."};
    if(input.data.rowId!==undefined&&current.rowId&&(input.data.rowId!==current.rowId||(input.data.tableId??847)!==(current.tableId??847))&&!input.data.confirmReplace)
      return {ok:false,error:"Confirm the company replacement before refreshing."};
    const query=input.data.search??current.bookingCompanyName??current.fields.company_name??current.imported.company_name??"";
    const defaults=normalizeCompanyName(query)===normalizeCompanyName(current.bookingCompanyName??"")?current.verification??{}:{};
    const provided=Object.fromEntries(["companyPhone","companyCity","companyRegion","companyCountry"].filter(k=>Object.hasOwn(input.data,k)).map(k=>[k,(input.data as Record<string,unknown>)[k]]));
    const answers={...defaults,...readCompanyIdentifiers(provided)};
    // Explicitly corrected fields clear only their own old validation issues.
    const issues={...defaults.issues};for(const k of Object.keys(provided))delete issues[k as keyof typeof issues];Object.assign(issues,readCompanyIdentifiers(provided).issues);if(Object.keys(issues).length)answers.issues=issues;else delete answers.issues;
    const matchInput:CompanyMatchInput={companyName:query,companyPhone:answers.companyPhone,companyCity:answers.companyCity,companyRegion:answers.companyRegion,companyCountry:answers.companyCountry};
    const verification={...answers,companyName:query,policyVersion:COMPANY_MATCH_POLICY,selectionMode:!selecting?"refresh":input.data.rowId!==undefined?"explicit":"automatic"};
    work=await begin(clientId,selecting?"select":"refresh",expectedRevision,query.trim()?verification:undefined);
    let proof:{input:CompanyMatchInput;snapshot:CompanySnapshot;method:string}|undefined;
    let selected=selecting?input.data.rowId:work.context.rowId??undefined;
    let tableId=selecting?input.data.tableId??847:work.context.rowTableId??847;
    let stagingProof:{input:CompanyMatchInput;snapshot:StagingSnapshot;method:string}|undefined;
    if(work.staging&&selected===undefined){
      const snapshot=await work.staging.snapshot(work.config.orgId),matched=query.trim()?matchStagingCompany(matchInput,snapshot):{status:"not_matched" as const,candidates:[]};
      if(matched.status==="pending")throw new BaserowError("incomplete");
      if(matched.status==="linked"&&!review&&!answers.issue&&!Object.keys(answers.issues??{}).some(k=>k!=="companyEmail")){selected=matched.ref.rowId;tableId=matched.ref.tableId;stagingProof={input:matchInput,snapshot,method:matched.method};}
      else{const needle=normalizeCompanyName(query),available=snapshot.candidates.filter(c=>!c.archived),exact=available.filter(c=>normalizeCompanyName(c.name)===needle),matches=exact.length?exact:needle?available.filter(c=>normalizeCompanyName(c.name).includes(needle)):[];
        if(!matches.length&&work.contactEmail)matches.push(...await work.staging.contactCandidates(work.config.orgId,work.contactEmail,snapshot));
        await finish(clientId,work,null);return {ok:true,data:{state:matches.length?"review_required":"not_matched",view:current,total:matches.length,candidates:matches.slice(0,20).map(c=>({tableId:c.tableId,sourceName:STAGING_TABLE_NAMES[c.tableId],rowId:c.id,name:c.name,phone:c.phones[0]??null,country:c.country,city:c.city,region:c.region})),message:matches.length?"Review the source and company details, select the correct record, then click Refresh. Lead-table phones and contact-email associations do not verify company identity.":"No matching company found in the supported staging tables."}};}
    }
    if(selected===undefined) {
      const needle=normalizeCompanyName(query);
      if(!needle)throw new Error("Company name required");
      const snapshot=await work.adapter.companySnapshot(work.config.orgId);
      const available=snapshot.candidates.filter(c=>!c.archived),exact=available.filter(c=>normalizeCompanyName(c.name)===needle);
      // A new link needs name and business-phone verification. A known company change
      // and substring results always require explicit selection, even if only one.
      const matched=matchBaserowCompany(matchInput,snapshot,{orgId:work.config.orgId,origin:work.config.origin,
        databaseId:work.config.databaseId,tableId:work.config.tableId,mappingVersion:BASEROW_MAPPING_VERSION});
      if(matched.status==="pending")throw new BaserowError("incomplete");
      if(matched.status==="linked"&&!review&&!answers.issue&&!Object.keys(answers.issues??{}).some(k=>k!=="companyEmail")){selected=matched.candidateId;proof={input:matchInput,snapshot,method:matched.method};}
      else {
        const matches=exact.length?exact:available.filter(c=>normalizeCompanyName(c.name).includes(needle));
        await finish(clientId,work,null);
        return {ok:true,data:{state:matches.length?"review_required":"not_matched",view:current,total:matches.length,
          candidates:matches.slice(0,20).map(c=>({rowId:c.id,name:c.name,phone:c.phones[0]?.slice(0,100)??null,country:c.country?.slice(0,100)??null,city:c.city?.slice(0,300)??null,region:c.region?.slice(0,300)??null})),
          message:matches.length?"Company verification needs review. Check the business phone and location, or select the correct company, then click Refresh.":"No matching company found. Check the company name and click Refresh."}};
      }
    }
    if(!selecting&&(selected!==work.context.rowId||tableId!==(work.context.rowTableId??847)))throw new Error("Linked company changed");
    await importSelectedCompany(clientId,work,selected,Boolean(input.data.confirmReplace),proof,tableId,stagingProof);
    const saved=await getCompanyResearch(clientId);
    if(!saved?.canManage||saved.rowId!==selected||(saved.tableId??847)!==tableId)throw new Error("Access or company changed");
    revalidatePath(`/meetings/clients/${clientId}`);
    if(!saved.profileRefreshEnabled)return {ok:true,data:{state:"partial",view:saved,message:"Company details updated. Company profile refresh is disabled."}};
    // Read the revision after source import; never reuse the pre-import revision.
    const queued=await refreshCompanyProfile(clientId,saved.revision);
    if(!queued.ok)return {ok:true,data:{state:"partial",view:saved,message:"Company details updated, but the profile refresh could not start. Wait briefly and click Refresh to retry."}};
    const refreshed=await getCompanyResearch(clientId);
    if(!refreshed?.canManage||refreshed.rowId!==selected||(refreshed.tableId??847)!==tableId||refreshed.revision!==saved.revision)throw new Error("Access or company changed");
    const state=refreshed.profileStatus==="pending"?"pending":refreshed.profileStatus==="current"?"complete":"partial";
    return {ok:true,data:{state,view:refreshed,message:state==="pending"?"Company details updated. Updating company profile…":state==="complete"?
      "Company details and profile refreshed. Your corrections were kept.":"Company details updated. The profile could not be refreshed; saved information was retained."}};
  }catch(error){if(work){try{await finish(clientId,work,null,false,error instanceof BaserowError?error.code:"request_failed");}catch{}}
    return {ok:false,error:errorMessage(error)};}
}
export async function saveCompanyCorrection(clientId:string,field:CompanyField,value:string|null,clear:boolean,expectedRevision:number):Promise<ResearchResult<null>> {
  if(!COMPANY_OVERRIDE_FIELDS.includes(field)||!validCompanyOverrides({[field]:value})||!z.boolean().safeParse(clear).success||!revision.safeParse(expectedRevision).success)
    return {ok:false,error:"Enter a valid company correction."};
  try{const {db}=await authorized(clientId);const result=await db.rpc("set_crm_company_override",{p_client_id:clientId,p_field:field,p_value:value,p_clear:clear,p_expected_revision:expectedRevision});
    if(result.error||!z.coerce.number().int().positive().safe().safeParse(result.data).success)throw new Error("Save failed");
    revalidatePath(`/meetings/clients/${clientId}`);return {ok:true,data:null};
  }catch(error){return {ok:false,error:errorMessage(error)};}
}
export async function refreshCompanyProfile(clientId:string,expectedRevision:number):Promise<ResearchResult<null>> {
  if(process.env.BASEROW_PROFILES_ENABLED!=="true"||!revision.safeParse(expectedRevision).success)return {ok:false,error:"Company profile refresh is not enabled."};
  try{const {db}=await authorized(clientId);const result=await db.rpc("request_crm_company_profile",{p_client_id:clientId,p_expected_revision:expectedRevision});
    if(result.error||!z.uuid().safeParse(result.data).success)throw new Error("Could not queue profile");revalidatePath(`/meetings/clients/${clientId}`);return {ok:true,data:null};
  }catch(error){return {ok:false,error:errorMessage(error)};}
}
// Reads existing imports only. No source fetch/profile generation on page load.
export async function getCompanyResearch(clientId:string):Promise<CompanyResearchView|null> {
  if(!enabled()||!id.safeParse(clientId).success)return null;
  const access=await getAccessState();if(access.kind!=="allowed")return null;
  const db=await createClient(),orgId=access.membership.orgId;
  const client=await db.from("clients").select("id,company_name,is_archived").eq("id",clientId).eq("org_id",orgId).maybeSingle();
  if(client.error||!client.data)return null;
  const [permission,link]=await Promise.all([db.rpc("can_use_crm_baserow_controls",{p_client_id:clientId}),db.from("crm_client_company_links")
    .select("revision,company_id,match_status,field_overrides,booking_review_required").eq("client_id",clientId).eq("org_id",orgId).maybeSingle()]);
  if(link.error||permission.error)return null;
  const profile=link.data?.company_id?await db.from("crm_company_profiles")
    .select("source_table_id,imported_extra,source_row_id,imported_company_name,imported_company_phone,imported_research_email,imported_owner_first_name,imported_owner_last_name,imported_city,imported_region,imported_country,imported_website_url,imported_about_text,imported_prepared_summary,profile_summary,profile_status,profile_source_url,profile_source_urls,profile_source_kind,profile_excerpt_kind,profile_retrieved_at,profile_attempted_at,profile_error_code,sync_status,last_synced_at,imported_contacts,imported_outreach,imported_activities")
    .eq("id",link.data.company_id).eq("org_id",orgId).maybeSingle():null;
  if(profile?.error)return null;
  let verification:CompanyIdentifiers|undefined;
  if(permission.data===true&&!client.data.is_archived){
    const saved=await db.rpc("read_crm_baserow_company_answers",{p_client_id:clientId});
    const parsed=z.object({companyPhone:z.string().max(100).nullable().optional(),companyEmail:z.string().max(320).nullable().optional(),companyCity:z.string().max(300).nullable().optional(),companyRegion:z.string().max(300).nullable().optional(),companyCountry:z.string().max(2).nullable().optional(),issue:z.literal("invalid_identifiers").optional(),issues:z.partialRecord(z.enum(["companyPhone","companyEmail","companyCity","companyRegion","companyCountry"]),z.enum(["invalid","conflicting"])).optional()}).strict().safeParse(saved.data);
    if(!saved.error&&parsed.success){const {companyEmail:discarded,...minimal}=parsed.data;void discarded;verification=minimal;}
  }
  const p=profile?.data;
  const imported=companyImportFields((p??{imported_company_name:client.data.company_name??null}) as CompanyImport);
  for(const key of COMPANY_OVERRIDE_FIELDS)if(imported[key]===undefined)imported[key]=null;
  const overrides=validCompanyOverrides(link.data?.field_overrides)?link.data.field_overrides:{};
  const collection=(value:unknown)=>Array.isArray(value)?value.filter((r):r is {id:number;fields:Record<string,unknown>}=>Boolean(r&&typeof r==="object"&&Number.isSafeInteger(r.id)&&r.fields&&typeof r.fields==="object")):[];
  const text=(fields:Record<string,unknown>,key:number)=>typeof fields[`field_${key}`]==="string"?(fields[`field_${key}`] as string).slice(0,20000):null;
  const contacts=collection(p?.imported_contacts),outreach=collection(p?.imported_outreach),activities=collection(p?.imported_activities);
  const evidence=sourceEvidenceSchema.safeParse(p?.imported_extra?.evidence??[]);
  const tableId=p?.source_table_id??847;
  const contact=z.object({firstName:z.string().max(300).nullable(),lastName:z.string().max(300).nullable(),title:z.string().max(300).nullable(),email:z.string().max(320).nullable(),phone:z.string().max(100).nullable()}).safeParse(p?.imported_extra?.sourceContact);
  const leadContacts=tableId!==847&&contact.success?[{id:p!.source_row_id,name:[contact.data.firstName,contact.data.lastName].filter(Boolean).join(" "),title:contact.data.title,email:contact.data.email,phone:contact.data.phone,suppressed:false}]:[];
  return {sourcePhone:tableId!==847&&contact.success?contact.data.phone:null,evidence:evidence.success?evidence.data:[],evidenceTruncated:p?.imported_extra?.evidenceTruncated===true,tableId,sourceName:STAGING_TABLE_NAMES[tableId as SourceRef["tableId"]]??"Baserow",sourceLocationHint:typeof p?.imported_extra?.sourceLocationHint==="string"?p.imported_extra.sourceLocationHint:null,revision:Number(link.data?.revision??0),rowId:p?.source_row_id??null,bookingCompanyName:client.data.company_name??null,verification,matchStatus:link.data?.match_status??"not_started",syncStatus:p?.sync_status??null,
    profileStatus:p?.profile_status??null,bookingReviewRequired:link.data?.booking_review_required===true,lastSyncedAt:p?.last_synced_at??null,canManage:permission.data===true&&!client.data.is_archived,
    profileRefreshEnabled:process.env.BASEROW_PROFILES_ENABLED==="true",profileSourceKind:p?.profile_source_kind??null,profileExcerptKind:p?.profile_excerpt_kind??null,
    profileSourceUrls:Array.isArray(p?.profile_source_urls)?p.profile_source_urls.filter((v:unknown):v is string=>typeof v==="string").slice(0,3):[],
    profileRetrievedAt:p?.profile_retrieved_at??null,profileAttemptedAt:p?.profile_attempted_at??null,profileError:p?.profile_error_code??null,
    fields:effectiveCompanyFields(imported,overrides),imported,overrides,researchEmail:p?.imported_research_email??null,preparedSummary:p?.imported_prepared_summary??null,
    contacts:[...leadContacts,...contacts.slice(0,50).map(r=>({id:r.id,name:text(r.fields,8246)??[text(r.fields,8249),text(r.fields,8250)].filter(Boolean).join(" "),title:text(r.fields,8251),email:text(r.fields,8252),phone:text(r.fields,8254),suppressed:r.fields.field_8324===true}))],
    outreach:outreach.slice(0,50).map(r=>({id:r.id,offer:text(r.fields,8212),sequence:text(r.fields,8213),status:text(r.fields,8241),route:text(r.fields,8329),sentAt:text(r.fields,8490),sendStatus:text(r.fields,8492)})),
    activities:activities.slice(0,50).map(r=>({id:r.id,date:text(r.fields,8202),type:text(r.fields,8240),description:text(r.fields,8205)})),
    counts:{contacts:contacts.length+leadContacts.length,outreach:outreach.length,activities:activities.length},truncated:[contacts,outreach,activities].some(r=>r.length>50)};
}
