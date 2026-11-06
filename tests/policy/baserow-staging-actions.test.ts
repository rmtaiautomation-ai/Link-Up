import {afterEach,beforeEach,expect,test,vi} from 'vitest';
const mocks=vi.hoisted(()=>({snapshot:vi.fn(),row:vi.fn(),contact:vi.fn(),related:vi.fn(),admin:vi.fn(),user:vi.fn(),linked:false,revision:0,table:841,profileStatus:'current',profile:null as Record<string,unknown>|null}));
const org='a0000000-0000-4000-8000-000000000001',client='b0000000-0000-4000-8000-000000000001',source='c0000000-0000-4000-8000-000000000001',token='d0000000-0000-4000-8000-000000000001';
vi.mock('@/lib/auth/access',()=>({getAccessState:async()=>({kind:'allowed',membership:{orgId:org}})}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('@/lib/supabase/admin',()=>({createAdminClient:()=>({rpc:mocks.admin})}));
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({rpc:mocks.user,from:(table:string)=>{const q={select:()=>q,eq:()=>q,single:()=>q.maybeSingle(),maybeSingle:async()=>({error:null,data:table==='clients'?{id:client,org_id:org,is_archived:false,company_name:'Lead Company',email:'attendee@example.test'}:table==='crm_client_company_links'?(mocks.linked?{revision:mocks.revision,company_id:token,match_status:'linked',field_overrides:{company_phone:''},booking_review_required:false}:null):mocks.profile})};return q;}})}));
vi.mock('@/lib/baserow/staging-client',async()=>({...await vi.importActual<typeof import('@/lib/baserow/staging-client')>('@/lib/baserow/staging-client'),StagingBaserowClient:class{snapshot=mocks.snapshot;byRef=mocks.row;contactCandidates=mocks.contact;}}));
vi.mock('@/lib/baserow/client',async()=>({...await vi.importActual<typeof import('@/lib/baserow/client')>('@/lib/baserow/client'),BaserowClient:class{relatedRows=mocks.related;}}));
import {refreshCompanyResearch,getCompanyResearch} from '@/lib/baserow/actions';
import {reviewedBaserowSchemaHash} from '@/lib/baserow/client';
import {reviewedStagingSchemaHash} from '@/lib/baserow/staging-client';
import {STAGING_PROSPECT_TABLES} from '@/lib/baserow/staging';
beforeEach(()=>{
 vi.clearAllMocks();mocks.linked=false;mocks.revision=0;mocks.table=841;mocks.profile=null;
 for(const [k,v] of Object.entries({BASEROW_CRM_ENABLED:'true',BASEROW_PROFILES_ENABLED:'true',BASEROW_ORG_ID:org,BASEROW_API_BASE_URL:'https://baserow-robotshelper.freeddns.org',BASEROW_DATABASE_ID:'263',BASEROW_TABLE_ID:'847',BASEROW_API_TOKEN:'local-staging-actions-token'}))vi.stubEnv(k,v);
 mocks.snapshot.mockResolvedValue({scope:{orgId:org,origin:'https://baserow-robotshelper.freeddns.org',databaseId:263,tableId:847,mappingVersion:1},coverageVersion:2,tables:STAGING_PROSPECT_TABLES,observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:1,companyEmailSourceAvailable:false,candidates:[{tableId:841,id:54,name:'Lead Company',phones:[],companyEmails:[],phoneVerified:false,country:null,archived:false}]});
 mocks.row.mockResolvedValue({id:54,sourceTableId:841,name:'Lead Company',phone:null,researchEmail:'research@example.test',ownerFirstName:null,ownerLastName:null,city:null,region:null,country:null,website:'https://example.test/',domain:null,industry:'Solar',subIndustry:null,preparedSummary:null,researchNotes:null,personalization:null,archived:false,contactIds:[],outreachIds:[],activityIds:[],sourceContact:{firstName:'Research',lastName:'Person',title:null,email:'research@example.test',phone:'+12025550123'}});
 mocks.related.mockResolvedValue([]);mocks.contact.mockResolvedValue([]);
 mocks.user.mockImplementation(async(name:string)=>({error:null,data:name.startsWith('begin_crm_baserow_')?{token,orgId:org,revision:mocks.revision,sourceId:source,sourceRevision:3,companyId:mocks.linked?token:null,companyRevision:mocks.linked?1:null,rowId:mocks.linked?54:null,rowTableId:mocks.table,coverageVersion:2,coverageSchemaHash:reviewedStagingSchemaHash(),origin:'https://baserow-robotshelper.freeddns.org',databaseId:263,tableId:847,mappingVersion:1,schemaHash:reviewedBaserowSchemaHash()}:name==='read_crm_baserow_company_answers'?{}:name==='request_crm_company_profile'?token:true}));
 mocks.admin.mockImplementation(async(name:string,args:Record<string,unknown>)=>{
  if(name==='read_crm_baserow_company_revision_ref')return {data:mocks.linked?1:0,error:null};
  if(name==='finish_crm_baserow_manual'&&args.p_import){const p=args.p_import as Record<string,unknown>;mocks.linked=true;mocks.revision++;mocks.table=Number(p.tableId);mocks.profile={source_row_id:p.rowId,source_table_id:p.tableId,imported_company_name:p.name,imported_company_phone:p.phone,imported_research_email:p.researchEmail,imported_extra:p.extra,imported_website_url:p.website,profile_status:'pending',sync_status:'current',imported_contacts:[],imported_outreach:[],imported_activities:[]};}
  return {data:'completed',error:null};
 });
});
afterEach(()=>vi.unstubAllEnvs());
test('single Refresh discovers a Solar-only company and explicit selection imports its scraped phone and contact names',async()=>{
 const found=await refreshCompanyResearch(client,0);expect(found).toMatchObject({ok:true,data:{state:'review_required',candidates:[{tableId:841,rowId:54,name:'Lead Company'}]}});
 expect(mocks.row).not.toHaveBeenCalled();const saved=await refreshCompanyResearch(client,0,{rowId:54,tableId:841});expect(saved).toMatchObject({ok:true,data:{state:'pending',view:{rowId:54,tableId:841,sourcePhone:'+12025550123',fields:{company_phone:''},contacts:[{name:'Research Person',phone:'+12025550123'}]}}});
 expect(mocks.row).toHaveBeenCalledWith(org,{tableId:841,rowId:54});expect(mocks.admin).toHaveBeenCalledWith('read_crm_baserow_company_revision_ref',expect.objectContaining({p_table_id:841,p_row_id:54}));
});
test('an ordinary linked Refresh reads the exact stored Solar record without searching for a replacement',async()=>{await refreshCompanyResearch(client,0,{rowId:54,tableId:841});mocks.snapshot.mockClear();mocks.row.mockClear();const r=await refreshCompanyResearch(client,1);expect(r.ok).toBe(true);expect(mocks.snapshot).not.toHaveBeenCalled();expect(mocks.row).toHaveBeenCalledWith(org,{tableId:841,rowId:54});});
test('equal row numbers in different tables do not bypass replacement confirmation',async()=>{await refreshCompanyResearch(client,0,{rowId:54,tableId:841});mocks.row.mockClear();const r=await refreshCompanyResearch(client,1,{rowId:54,tableId:847});expect(r).toMatchObject({ok:false,error:'Confirm the company replacement before refreshing.'});expect(mocks.row).not.toHaveBeenCalled();});
test('source phone remains separate from a protected intentionally blank company-phone field',async()=>{await refreshCompanyResearch(client,0,{rowId:54,tableId:841});const view=await getCompanyResearch(client);expect(view?.sourcePhone).toBe('+12025550123');expect(view?.fields.company_phone).toBe('');expect(view?.researchEmail).toBe('research@example.test');expect(view?.fields.company_email).toBeNull();});
