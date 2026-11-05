import { afterEach,beforeEach,expect,test,vi } from "vitest";
const mocks=vi.hoisted(()=>({access:vi.fn(),userRpc:vi.fn(),adminRpc:vi.fn(),userFrom:vi.fn(),snapshot:vi.fn(),row:vi.fn(),related:vi.fn(),invalidate:vi.fn(),admin:vi.fn()}));
vi.mock("@/lib/auth/access",()=>({getAccessState:mocks.access}));
vi.mock("next/cache",()=>({revalidatePath:mocks.invalidate}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({rpc:mocks.userRpc,from:mocks.userFrom})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:mocks.admin}));
vi.mock("@/lib/baserow/client",async()=>{
  const actual=await vi.importActual<typeof import("@/lib/baserow/client")>("@/lib/baserow/client");
  return {...actual,BaserowClient:class{companySnapshot=mocks.snapshot;companyById=mocks.row;relatedRows=mocks.related;}};
});
import { findBaserowCompany,importBaserowCompany,saveCompanyCorrection,getCompanyResearch,refreshCompanyProfile,refreshCompanyResearch } from "@/lib/baserow/actions";
import { reviewedBaserowSchemaHash,BaserowError } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
import type { CompanyCandidate } from "@/lib/baserow/matching";
const org="a0000000-0000-4000-8000-000000000001",client="b0000000-0000-4000-8000-000000000001",source="c0000000-0000-4000-8000-000000000001";
const token="d0000000-0000-4000-8000-000000000001";
const sourceSnapshot=(candidates:CompanyCandidate[])=>({scope:{orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,mappingVersion:1},
  observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:candidates.length,candidates,companyEmailSourceAvailable:false});
const context=()=>({token,orgId:org,revision:0,sourceId:source,sourceRevision:1,companyId:null,companyRevision:null,rowId:null,
  origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,mappingVersion:1,schemaHash:reviewedBaserowSchemaHash()});
let userQueries:{table:string;filters:unknown[][]}[];
function builder(table:string){const trace={table,filters:[] as unknown[][]};userQueries.push(trace);const q={select:()=>q,eq:(...args:unknown[])=>{trace.filters.push(args);return q;},maybeSingle:vi.fn(async()=>({data:table==="clients"?{id:client,org_id:org,is_archived:false,company_name:"Local name"}:null,error:null}))};return q;}
beforeEach(()=>{
  vi.clearAllMocks();userQueries=[];
  for(const [key,value] of Object.entries({BASEROW_CRM_ENABLED:"true",BASEROW_ORG_ID:org,BASEROW_API_BASE_URL:REVIEWED_BASEROW_ORIGIN,BASEROW_DATABASE_ID:"263",BASEROW_TABLE_ID:"847",BASEROW_API_TOKEN:"local-actions-read-token"}))vi.stubEnv(key,value);
  mocks.access.mockResolvedValue({kind:"allowed",membership:{orgId:org,role:"administrator",permissions:["teams.manage_clients"]}});
  mocks.userFrom.mockImplementation(builder);mocks.admin.mockReturnValue({rpc:mocks.adminRpc});
  mocks.userRpc.mockImplementation(async(name:string)=>({data:["begin_crm_baserow_manual","begin_crm_baserow_verified_manual"].includes(name)?context():name==="set_crm_company_override"?2:true,error:null}));
  mocks.adminRpc.mockImplementation(async(name:string)=>({data:name==="read_crm_baserow_company_revision"?0:"completed",error:null}));
  mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:["+12125550123"],country:"US",companyEmails:[],archived:false},{id:55,name:"Example Company",phones:[],country:null,companyEmails:[],archived:false}]));
  mocks.row.mockResolvedValue({id:54,name:"Example Company",phone:null,researchEmail:"mixed@example.test",archived:false,ownerFirstName:null,ownerLastName:null,city:null,region:null,country:null,website:null,domain:null,industry:null,subIndustry:null,preparedSummary:null,researchNotes:null,personalization:null,contactIds:[],outreachIds:[],activityIds:[]});
  mocks.related.mockResolvedValue([]);
});
afterEach(()=>vi.unstubAllEnvs());
test("search returns only capped display fields after user/org authorization and publication recheck",async()=>{
  const result=await findBaserowCompany(client,"Example",0);expect(result).toEqual({ok:true,data:{candidates:[{rowId:54,name:"Example Company",phone:"+12125550123",country:"US",city:null,region:null},{rowId:55,name:"Example Company",phone:null,country:null,city:null,region:null}],total:2}});
  expect(userQueries).toEqual([{table:"clients",filters:[["id",client],["org_id",org]]}]);
  expect(mocks.userRpc).toHaveBeenCalledWith("can_manage_client_pipeline",{p_client_id:client});
  expect(mocks.adminRpc).toHaveBeenCalledWith("finish_crm_baserow_manual",expect.objectContaining({p_client_id:client,p_token:token,p_import:null}));
  expect(JSON.stringify(result)).not.toContain("local-actions-read-token");
});
test("search is bounded to 20 previews and excludes archived companies",async()=>{
  mocks.snapshot.mockResolvedValue({candidates:Array.from({length:30},(_,i)=>({id:i+1,name:"Example",phones:[],country:null,archived:i===29}))});
  const result=await findBaserowCompany(client,"Example",0);expect(result.ok&&result.data.total).toBe(29);expect(result.ok&&result.data.candidates).toHaveLength(20);
});
test.each(["signed-out","account-disabled","no-membership"])("%s cannot trigger source enumeration",async kind=>{
  mocks.access.mockResolvedValue({kind});expect((await findBaserowCompany(client,"Example",0)).ok).toBe(false);expect(mocks.snapshot).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();
});
test("client-specific permission denial fails before service client/provider creation",async()=>{
  mocks.userRpc.mockResolvedValue({data:false,error:null});expect((await findBaserowCompany(client,"Example",0)).ok).toBe(false);expect(mocks.admin).not.toHaveBeenCalled();expect(mocks.snapshot).not.toHaveBeenCalled();
});
test("foreign/missing client cannot trigger source calls even with general permission",async()=>{
  mocks.userFrom.mockReturnValue({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:null,error:null})});
  expect((await importBaserowCompany(client,"select",54,0)).ok).toBe(false);expect(mocks.row).not.toHaveBeenCalled();
});
test("revoked permission/stale completion suppresses search results",async()=>{
  mocks.adminRpc.mockResolvedValue({data:"stale",error:null});expect((await findBaserowCompany(client,"Example",0)).ok).toBe(false);
});
test("source configuration mismatch or unavailable begin never sends source credentials",async()=>{
  mocks.userRpc.mockImplementation(async(name:string)=>({data:["begin_crm_baserow_manual","begin_crm_baserow_verified_manual"].includes(name)?{...context(),origin:"https://unreviewed.example"}:true,error:null}));
  expect((await findBaserowCompany(client,"Example",0)).ok).toBe(false);expect(mocks.snapshot).not.toHaveBeenCalled();
});
test("selection reads exact row and related collections then publishes only mapped import",async()=>{
  expect(await importBaserowCompany(client,"select",54,0)).toEqual({ok:true,data:null});expect(mocks.row).toHaveBeenCalledWith(org,54);expect(mocks.related).toHaveBeenCalledTimes(3);
  expect(mocks.adminRpc).toHaveBeenCalledWith("finish_crm_baserow_manual",expect.objectContaining({p_token:token,p_import:expect.objectContaining({rowId:54,name:"Example Company",researchEmail:"mixed@example.test"})}));
  expect(mocks.invalidate).toHaveBeenCalledWith(`/meetings/clients/${client}`);
});
test("refresh ignores a supplied row ID and uses only the saved source identity",async()=>{
  mocks.userRpc.mockImplementation(async(name:string)=>({data:["begin_crm_baserow_manual","begin_crm_baserow_verified_manual"].includes(name)?{...context(),rowId:54,revision:1,companyId:source,companyRevision:1}:true,error:null}));
  expect((await importBaserowCompany(client,"refresh",999,1)).ok).toBe(true);expect(mocks.row).toHaveBeenCalledWith(org,54);
});
test("replacement needs explicit confirmation and missing rows never fall back to name search",async()=>{
  mocks.userRpc.mockImplementation(async(name:string)=>({data:["begin_crm_baserow_manual","begin_crm_baserow_verified_manual"].includes(name)?{...context(),rowId:55,revision:1,companyId:source,companyRevision:1}:true,error:null}));
  expect((await importBaserowCompany(client,"select",54,1)).ok).toBe(false);expect(mocks.row).not.toHaveBeenCalled();
  mocks.row.mockRejectedValue(new BaserowError("source_missing"));expect((await importBaserowCompany(client,"refresh",null,1)).ok).toBe(false);expect(mocks.snapshot).not.toHaveBeenCalled();
});
test("correction uses authenticated narrow RPC with expected revision, never admin DML",async()=>{
  expect((await saveCompanyCorrection(client,"city","",false,1)).ok).toBe(true);
  expect(mocks.userRpc).toHaveBeenCalledWith("set_crm_company_override",{p_client_id:client,p_field:"city",p_value:"",p_clear:false,p_expected_revision:1});expect(mocks.admin).not.toHaveBeenCalled();
});
test("disabled feature and invalid inputs do not access DB/provider",async()=>{
  vi.stubEnv("BASEROW_CRM_ENABLED","false");expect(await getCompanyResearch(client)).toBeNull();expect((await findBaserowCompany(client,"Example",0)).ok).toBe(false);expect(mocks.userFrom).not.toHaveBeenCalled();
});
test("saved view is tenant filtered, maps minimal DTOs and performs no source fetch",async()=>{
  const view=await getCompanyResearch(client);expect(view).toMatchObject({revision:0,rowId:null,canManage:true,fields:{company_name:"Local name"}});
  expect(mocks.snapshot).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();expect(userQueries.every(q=>q.filters.some(([k,v])=>k==="org_id"&&v===org))).toBe(true);
});
test("invalid query, correction key, row and revision are rejected",async()=>{
  expect((await findBaserowCompany(client,"x",0)).ok).toBe(false);expect((await importBaserowCompany(client,"select",-1,0)).ok).toBe(false);
  expect((await saveCompanyCorrection(client,"pipeline_stage" as "city","won",false,0)).ok).toBe(false);
  expect((await saveCompanyCorrection(client,"city","a".repeat(301),false,0)).ok).toBe(false);expect(mocks.userFrom).not.toHaveBeenCalled();
});
test("saved research DTO maps only reviewed display fields and explicitly bounds histories",async()=>{
  mocks.userFrom.mockImplementation((table:string)=>{
    const q=builder(table);
    if(table==="crm_client_company_links")q.maybeSingle.mockResolvedValue({data:{revision:4,company_id:source,match_status:"linked",field_overrides:{city:"Local city"}} as never,error:null});
    if(table==="crm_company_profiles")q.maybeSingle.mockResolvedValue({data:{source_row_id:54,imported_company_name:"Source company",imported_city:"Source city",sync_status:"current",profile_status:"pending",last_synced_at:"2026-10-30T00:00:00Z",imported_research_email:"mixed@example.test",
      imported_contacts:Array.from({length:51},(_,n)=>({id:n+1,fields:{field_8246:"Contact",field_8252:"person@example.test",field_8324:true,unreviewed:"secret fixture"}})),imported_outreach:[{id:9,fields:{field_8212:"Offer",field_8329:"AI_ANSWERING",unreviewed:"secret fixture"}}],imported_activities:[]} as never,error:null});
    return q;
  });
  const result=await getCompanyResearch(client);expect(result).toMatchObject({revision:4,fields:{city:"Local city"},imported:{city:"Source city"},counts:{contacts:51},truncated:true});
  expect(result?.contacts).toHaveLength(50);expect(result?.contacts[0]?.suppressed).toBe(true);expect(JSON.stringify(result)).not.toContain("unreviewed");expect(JSON.stringify(result)).not.toContain("secret fixture");
});
test("profile refresh queues durable work through authenticated RPC with current client permission",async()=>{
  vi.stubEnv("BASEROW_PROFILES_ENABLED","true");mocks.userRpc.mockImplementation(async(name:string)=>({data:name==="request_crm_company_profile"?token:true,error:null}));
  expect(await refreshCompanyProfile(client,3)).toEqual({ok:true,data:null});expect(mocks.userRpc).toHaveBeenCalledWith("request_crm_company_profile",{p_client_id:client,p_expected_revision:3});expect(mocks.admin).not.toHaveBeenCalled();expect(mocks.row).not.toHaveBeenCalled();
});
test("disabled or unauthorized profile requests cannot queue/fetch",async()=>{
  vi.stubEnv("BASEROW_PROFILES_ENABLED","false");expect((await refreshCompanyProfile(client,1)).ok).toBe(false);expect(mocks.userFrom).not.toHaveBeenCalled();
  vi.stubEnv("BASEROW_PROFILES_ENABLED","true");mocks.access.mockResolvedValue({kind:"signed-out"});expect((await refreshCompanyProfile(client,1)).ok).toBe(false);expect(mocks.userRpc).not.toHaveBeenCalled();
});

function combinedFixture(options:{rowId?:number|null;review?:boolean;queueFails?:boolean}={}) {
  vi.stubEnv("BASEROW_PROFILES_ENABLED","true");
  const state={rowId:options.rowId===undefined?54:options.rowId,revision:7,profileStatus:"current"};
  mocks.userFrom.mockImplementation((table:string)=>{
    const q=builder(table);
    if(table==="crm_client_company_links")q.maybeSingle.mockImplementation(async()=>({data:{revision:state.revision,company_id:state.rowId?source:null,match_status:state.rowId?"linked":"not_matched",field_overrides:{city:"My correction"},booking_review_required:!!options.review} as never,error:null}));
    if(table==="crm_company_profiles")q.maybeSingle.mockImplementation(async()=>({data:{source_row_id:state.rowId,imported_company_name:"Example Company",imported_city:"Source city",profile_status:state.profileStatus,sync_status:"current",imported_contacts:[],imported_outreach:[],imported_activities:[]} as never,error:null}));
    // The real booking company name supplies an unmatched refresh's search.
    if(table==="clients")q.maybeSingle.mockResolvedValue({data:{id:client,org_id:org,is_archived:false,company_name:"Example Company"} as never,error:null});
    return q;
  });
  mocks.userRpc.mockImplementation(async(name:string)=>{
    if(["begin_crm_baserow_manual","begin_crm_baserow_verified_manual"].includes(name))return {data:{...context(),rowId:state.rowId,companyId:state.rowId?source:null,revision:state.revision},error:null};
    if(name==="request_crm_company_profile"){
      if(options.queueFails)return {data:null,error:{code:"PT409"}};
      state.profileStatus="pending";return {data:token,error:null};
    }
    return {data:true,error:null};
  });
  mocks.adminRpc.mockImplementation(async(name:string,args:Record<string,unknown>)=>{
    if(name==="read_crm_baserow_company_revision")return {data:3,error:null};
    if(name==="finish_crm_baserow_manual"&&args.p_import){state.rowId=(args.p_import as {rowId:number}).rowId;state.revision++;}
    return {data:"completed",error:null};
  });
  return state;
}

test("one Refresh imports the exact linked row then queues its profile with the newly saved revision",async()=>{
  combinedFixture();const result=await refreshCompanyResearch(client,7);
  expect(result).toMatchObject({ok:true,data:{state:"pending",view:{revision:8,rowId:54,fields:{city:"My correction"}}}});
  expect(mocks.snapshot).not.toHaveBeenCalled();expect(mocks.row).toHaveBeenCalledWith(org,54);
  expect(mocks.userRpc).toHaveBeenCalledWith("request_crm_company_profile",{p_client_id:client,p_expected_revision:8});
  expect(mocks.adminRpc.mock.invocationCallOrder[1]).toBeLessThan(mocks.userRpc.mock.invocationCallOrder.at(-1)!);
});

test("one Refresh can resolve an unlinked exact name and company phone, import and queue the profile",async()=>{
  combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:["+12125550123"],companyEmails:[],country:"US",archived:false}]));
  mocks.row.mockResolvedValueOnce({...await mocks.row.getMockImplementation()!(),phone:"+12125550123",country:"US"});
  expect(await refreshCompanyResearch(client,7,{companyPhone:"+12125550123"})).toMatchObject({ok:true,data:{state:"pending",view:{rowId:54,revision:8}}});
  expect(mocks.userRpc).toHaveBeenCalledWith("begin_crm_baserow_verified_manual",expect.objectContaining({p_client_id:client,p_kind:"select",p_expected_revision:7,p_input:expect.objectContaining({companyPhone:"+12125550123",policyVersion:"company-name-phone-city-v1"})}));
});

test("ambiguous exact names are returned for review without choosing the first candidate",async()=>{
  combinedFixture({rowId:null});const result=await refreshCompanyResearch(client,7);
  expect(result).toMatchObject({ok:true,data:{state:"review_required",total:2,candidates:[{rowId:54},{rowId:55}]}});
  expect(mocks.row).not.toHaveBeenCalled();expect(mocks.userRpc.mock.calls.some(([name])=>name==="request_crm_company_profile")).toBe(false);
});

test("a single substring candidate is not automatically treated as a unique exact match",async()=>{
  combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company North",phones:[],companyEmails:[],country:null,archived:false}]));
  expect(await refreshCompanyResearch(client,7)).toMatchObject({ok:true,data:{state:"review_required",total:1}});expect(mocks.row).not.toHaveBeenCalled();
});

test("a no-match Refresh retains the saved view and offers a name correction",async()=>{
  combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([]));
  expect(await refreshCompanyResearch(client,7)).toMatchObject({ok:true,data:{state:"not_matched",total:0,view:{revision:7}}});expect(mocks.row).not.toHaveBeenCalled();
});

test("a known different-company booking still requires explicit selection even with one exact name",async()=>{
  combinedFixture({review:true});mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:[],companyEmails:[],country:null,archived:false}]));
  expect(await refreshCompanyResearch(client,7)).toMatchObject({ok:true,data:{state:"review_required",total:1}});expect(mocks.row).not.toHaveBeenCalled();
});

test("combined Refresh enforces replacement confirmation on the server",async()=>{
  combinedFixture();expect((await refreshCompanyResearch(client,7,{rowId:55})).ok).toBe(false);expect(mocks.row).not.toHaveBeenCalled();
  mocks.row.mockResolvedValueOnce({...await mocks.row.getMockImplementation()!(),id:55});
  expect(await refreshCompanyResearch(client,7,{rowId:55,confirmReplace:true})).toMatchObject({ok:true,data:{state:"pending",view:{rowId:55}}});
});

test("profile queue failure is a partial result after successful source publication, not a full success",async()=>{
  combinedFixture({queueFails:true});const result=await refreshCompanyResearch(client,7);
  expect(result).toMatchObject({ok:true,data:{state:"partial",view:{revision:8,rowId:54}}});
  expect(result.ok&&result.data.message).toContain("profile refresh could not start");
  expect(mocks.adminRpc.mock.calls.filter(([name,args])=>name==="finish_crm_baserow_manual"&&args.p_error)).toHaveLength(0);
});

test("combined Refresh does not search by name if the established source row is missing",async()=>{
  combinedFixture();mocks.row.mockRejectedValue(new BaserowError("source_missing"));
  expect((await refreshCompanyResearch(client,7)).ok).toBe(false);expect(mocks.snapshot).not.toHaveBeenCalled();
  expect(mocks.userRpc.mock.calls.some(([name])=>name==="request_crm_company_profile")).toBe(false);
});

test("stale or unauthorized combined Refresh cannot start provider work",async()=>{
  combinedFixture();expect((await refreshCompanyResearch(client,6)).ok).toBe(false);expect(mocks.row).not.toHaveBeenCalled();
  mocks.access.mockResolvedValue({kind:"signed-out"});expect((await refreshCompanyResearch(client,7)).ok).toBe(false);expect(mocks.admin).not.toHaveBeenCalled();
});

test("combined automatic matching retains archived-candidate and stale-snapshot guards",async()=>{
  combinedFixture({rowId:null});
  mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:[],companyEmails:[],country:null,archived:false},
    {id:55,name:"Example Company",phones:[],companyEmails:[],country:null,archived:true}]));
  expect(await refreshCompanyResearch(client,7)).toMatchObject({ok:true,data:{state:"review_required"}});expect(mocks.row).not.toHaveBeenCalled();
  mocks.snapshot.mockResolvedValue({...sourceSnapshot([]),expiresAt:Date.now()-1});
  expect((await refreshCompanyResearch(client,7)).ok).toBe(false);expect(mocks.row).not.toHaveBeenCalled();
});

test("unlinked Refresh cannot automatically import a unique name without a business phone",async()=>{
 combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:["+12125550123"],city:"Austin",region:"TX",companyEmails:[],country:"US",archived:false}]));
 expect(await refreshCompanyResearch(client,7)).toMatchObject({ok:true,data:{state:"review_required",candidates:[{rowId:54,city:"Austin",region:"TX"}]}});
 expect(mocks.row).not.toHaveBeenCalled();
});

test("Refresh uses phone and city together and rechecks decisive values before import",async()=>{
 combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([54,55].map(id=>({id,name:"Example Company",phones:["+12125550123"],city:id===54?"Austin":"Dallas",region:"TX",companyEmails:[],country:"US",archived:false}))));
 mocks.row.mockResolvedValueOnce({...await mocks.row.getMockImplementation()!(),phone:"+12125550123",city:"Austin",region:"TX",country:"US"});
 expect(await refreshCompanyResearch(client,7,{companyPhone:"+12125550123",companyCity:"Austin"})).toMatchObject({ok:true,data:{state:"pending",view:{rowId:54}}});
 expect(mocks.userRpc).toHaveBeenCalledWith("begin_crm_baserow_verified_manual",expect.objectContaining({p_input:expect.objectContaining({selectionMode:"automatic",companyPhone:"+12125550123",companyCity:"Austin"})}));
});

test("Refresh rejects a source-row phone change after matching instead of importing stale identity",async()=>{
 combinedFixture({rowId:null});mocks.snapshot.mockResolvedValue(sourceSnapshot([{id:54,name:"Example Company",phones:["+12125550123"],companyEmails:[],country:"US",archived:false}]));
 mocks.row.mockResolvedValueOnce({...await mocks.row.getMockImplementation()!(),phone:"+12125550124",country:"US"});
 expect((await refreshCompanyResearch(client,7,{companyPhone:"+12125550123"})).ok).toBe(false);
 expect(mocks.adminRpc.mock.calls.some(([name,args])=>name==="finish_crm_baserow_manual"&&args.p_import)).toBe(false);
});
