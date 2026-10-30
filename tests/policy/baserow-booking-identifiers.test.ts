import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {afterAll,beforeAll,beforeEach,expect,test,vi} from "vitest";
import type {PGlite} from "@electric-sql/pglite";
import {createBaserowWorkerTestDb,baserowWorkerSqlTransport} from "./baserow-worker-sql-fixture";
import {calcomSqlTransport} from "./calcom-sql-fixture";
import {readCompanyIdentifiers} from "@/lib/calcom/company";
import {runBaserowWorker} from "@/lib/baserow/worker";
import {reviewedBaserowSchemaHash,type MappedCompanySource} from "@/lib/baserow/client";
let db:PGlite;const org="a0000000-0000-4000-8000-000000000001",source="b0000000-0000-4000-8000-000000000001";
const config={orgId:org,origin:"https://baserow-robotshelper.freeddns.org",databaseId:263,tableId:847,token:"local-fixture-read-token"};
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:"fixture-secret",CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({ ...calcomSqlTransport(db),rpc:baserowWorkerSqlTransport(db).rpc})}));
vi.mock("@/lib/daily/booking-poc",()=>({DailyBookingError:class extends Error{},provisionDailyBookingPoc:async()=>null,reconcileDailyBooking:async()=>null}));
import {POST} from "@/app/api/webhooks/calcom/route";
const migration=readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8");
const rows=async(sql:string,args:unknown[]=[])=> (await db.query<Record<string,unknown>>(sql,args)).rows;
const now="2026-10-30T12:00:00Z";
async function deliver(details:Record<string,unknown>,options:{event?:string;timestamp?:string;uid?:string;previous?:string}={}){
 const raw=JSON.stringify({createdAt:options.timestamp??now,triggerEvent:options.event??"BOOKING_CREATED",payload:{uid:options.uid??"fixture",rescheduleUid:options.previous,
 title:"QA",type:"qa",startTime:"2026-11-02T12:00:00Z",endTime:"2026-11-02T13:00:00Z",attendees:[{name:"Booker",email:"booker@example.com",timeZone:"UTC"}],responses:{Company:"Example LLC",...details}}});
 return POST(new Request("https://example.test/api/webhooks/calcom",{method:"POST",body:raw,headers:{"x-cal-signature-256":createHmac("sha256","fixture-secret").update(raw).digest("hex")}}));
}
beforeAll(async()=>{db=await createBaserowWorkerTestDb();await db.exec(readFileSync("supabase/migrations/20261030000100_baserow_crm_controls.sql","utf8"));await db.exec(readFileSync("supabase/migrations/20261030000200_baserow_company_profiles.sql","utf8"));await db.exec(migration);});afterAll(async()=>{await db?.close();});
beforeEach(async()=>{vi.stubEnv("BASEROW_CRM_ENABLED","true");vi.stubEnv("BASEROW_ORG_ID",org);await db.exec("reset role;drop trigger if exists qa_optional_capture_failure on crm_baserow_booking_intents;truncate organizations,clients,meetings,notifications,org_members cascade");await db.query("insert into organizations(id) values($1)",[org]);await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,now()-interval '1 hour',$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);});

test("only distinct optional company fields are read, including object responses and blank clearing",()=>{
 expect(readCompanyIdentifiers({email:"person@example.com",attendeePhoneNumber:"+12025550199"})).toEqual({});
 expect(readCompanyIdentifiers({companyPhone:{response:" +1 (202) 555-0123 "},companyEmail:{label:"Company email address",value:" SALES@EXAMPLE.COM "}})).toEqual({companyPhone:"+1 (202) 555-0123",companyEmail:"sales@example.com"});
 expect(readCompanyIdentifiers({company_email:"",company_phone:null})).toEqual({companyEmail:null,companyPhone:null});
});
test.each([{companyPhone:7},{companyEmail:"bad"},{companyPhone:"abc"},{company_phone:"+12025550123",companyPhone:"+12025550124"}])("malformed/conflicting optional identifiers %j flag review",value=>{
 expect(readCompanyIdentifiers(value)).toEqual({companyPhone:null,companyEmail:null,issue:"invalid_identifiers"});
});
test("real signed handler stores company answers atomically, excludes attendee fields, and replay is idempotent",async()=>{
 expect((await deliver({companyPhone:"+12025550123",companyEmail:"SALES@EXAMPLE.COM",email:"person@example.com"})).status).toBe(200);
 expect((await deliver({companyPhone:"+12025550123",companyEmail:"SALES@EXAMPLE.COM"})).status).toBe(200);
 const details=await rows("select details from crm_baserow_booking_answers");expect(details).toEqual([{details:{companyPhone:"+12025550123",companyEmail:"sales@example.com"}}]);
 expect(await rows("select company_phone,company_email,revision::int from crm_baserow_booking_intents")).toEqual([{company_phone:"+12025550123",company_email:"sales@example.com",revision:1}]);
 expect(await rows("select email from clients")).toEqual([{email:"booker@example.com"}]);
});
test("actual handler -> intent -> lease -> worker resolves duplicate name by submitted company phone",async()=>{
 expect((await deliver({companyPhone:"+12025550123",companyEmail:"sales@example.com"})).status).toBe(200);
 const row:MappedCompanySource={id:54,name:"Example LLC",phone:"+12025550123",researchEmail:"mixed@example.com",archived:false,ownerFirstName:null,ownerLastName:null,city:null,region:null,country:"US",website:null,domain:null,industry:null,subIndustry:null,preparedSummary:null,researchNotes:null,personalization:null,contactIds:[],outreachIds:[],activityIds:[]};
 const adapter={companySnapshot:async()=>({scope:{...config,mappingVersion:1},observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:2,companyEmailSourceAvailable:false,candidates:[54,55].map(id=>({id,name:row.name,phones:[id===54?row.phone!:"+12025550124"],companyEmails:[],country:"US",archived:false}))}),companyById:async()=>row,relatedRows:async()=>[]};
 expect(await runBaserowWorker(baserowWorkerSqlTransport(db),config,{adapter})).toEqual({status:"completed",claimed:1});
 expect(await rows("select match_method,match_status from crm_client_company_links")).toEqual([{match_method:"company_phone",match_status:"linked"}]);
 expect((await rows("select input from crm_baserow_jobs"))[0]?.input).toEqual({companyName:"Example LLC",companyPhone:"+12025550123",companyEmail:"sales@example.com"});
});
test("reschedule retains absent answers, newer answers replace them, stale events cannot overwrite",async()=>{
 await deliver({companyPhone:"+12025550123"});
 expect((await deliver({}, {event:"BOOKING_RESCHEDULED",uid:"rotated",previous:"fixture",timestamp:"2026-10-30T12:01:00Z"})).status).toBe(200);
 expect((await rows("select company_phone from crm_baserow_booking_intents"))[0]?.company_phone).toBe("+12025550123");
 expect((await deliver({companyPhone:"+12025550124"}, {event:"BOOKING_RESCHEDULED",uid:"rotated",previous:"rotated",timestamp:"2026-10-30T12:02:00Z"})).status).toBe(200);
 await deliver({companyPhone:"+12025550199"},{timestamp:now});
 expect((await rows("select company_phone from crm_baserow_booking_intents"))[0]?.company_phone).toBe("+12025550124");
});
test("malformed optional answers do not reject booking and require manual review",async()=>{
 expect((await deliver({companyEmail:"not an email"})).status).toBe(200);
 const adapter={companySnapshot:vi.fn(),companyById:vi.fn(),relatedRows:vi.fn()};
 expect(await runBaserowWorker(baserowWorkerSqlTransport(db),config,{adapter})).toEqual({status:"review_required",claimed:1});expect(adapter.companySnapshot).not.toHaveBeenCalled();
});
test("answer change invalidates an existing lease and source recovery keeps per-meeting identifiers",async()=>{
 await deliver({companyPhone:"+12025550123"});const rpc=baserowWorkerSqlTransport(db).rpc;
 await rpc("reconcile_crm_baserow_jobs",{p_org_id:org,p_source_id:source,p_limit:5});const claimed=await rpc("claim_crm_baserow_job",{p_org_id:org,p_source_id:source});const job=claimed.data as {id:string;lease_id:string};
 await deliver({companyPhone:"+12025550124"},{event:"BOOKING_RESCHEDULED",uid:"rotated",previous:"fixture",timestamp:"2026-10-30T12:01:00Z"});
 const finished=await rpc("finish_crm_baserow_job",{p_org_id:org,p_job_id:job.id,p_lease_id:job.lease_id,p_outcome:"not_matched",p_result:{candidateIds:[]}});expect(finished.data).toBe("cancelled");
 await rpc("reconcile_crm_baserow_jobs",{p_org_id:org,p_source_id:source,p_limit:5});const fresh=await rpc("claim_crm_baserow_job",{p_org_id:org,p_source_id:source});expect((fresh.data as {input:unknown}).input).toEqual({companyName:"Example LLC",companyPhone:"+12025550124"});
});
test("new migration is additive/reapplicable and all raw answers/helpers stay service-only",async()=>{
 await deliver({companyPhone:"+12025550123"});const before=await rows("select details from crm_baserow_booking_answers");await db.exec(migration);expect(await rows("select details from crm_baserow_booking_answers")).toEqual(before);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await expect(rows("select * from crm_baserow_booking_answers")).rejects.toThrow();await db.exec('reset role');}
 const privileges=await rows("select has_function_privilege('authenticated','public.create_calcom_booking_with_company_details(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text,jsonb)','execute') auth,has_function_privilege('service_role','public.create_calcom_booking_with_company_details(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text,jsonb)','execute') service");expect(privileges).toEqual([{auth:false,service:true}]);
});


test("same-timestamp identifier conflict preserves the booking and requires review",async()=>{
 await deliver({companyPhone:"+12025550123"});await deliver({companyPhone:"+12025550124"});
 expect((await rows("select details from crm_baserow_booking_answers"))[0]?.details).toEqual({companyPhone:null,companyEmail:null,issue:"invalid_identifiers"});
 expect(await rows("select id from meetings")).toHaveLength(1);
});
test("blank optional values clear only their own field while absent answers preserve it",async()=>{
 await deliver({companyPhone:"+12025550123",companyEmail:"company@example.com"});
 await deliver({companyPhone:""},{event:"BOOKING_RESCHEDULED",uid:"rotated",previous:"fixture",timestamp:"2026-10-30T12:01:00Z"});
 expect(await rows("select company_phone,company_email from crm_baserow_booking_intents")).toEqual([{company_phone:null,company_email:"company@example.com"}]);
});
test("the wrapper rolls optional details and the booking back together on invalid service input",async()=>{
 const r=await baserowWorkerSqlTransport(db).rpc("create_calcom_booking_with_company_details",{p_org_id:org,p_booking_uid:"invalid",p_attendee_email:"booker@example.com",p_attendee_name:"QA",p_company:"Example LLC",p_event_at:now,p_title:"QA",p_starts_at:"2026-11-02T12:00:00Z",p_ends_at:"2026-11-02T13:00:00Z",p_timezone:"UTC",p_notes:"",p_team_id:null,p_room_id:"qa",p_details:{attendeeEmail:"wrong"}});
 expect(r.error).toHaveProperty("code","22023");expect(await rows("select id from meetings")).toHaveLength(0);expect(await rows("select id from clients")).toHaveLength(0);
});


test("optional capture failure preserves accepted booking and raw answers for later recovery",async()=>{
 await db.exec("create or replace function qa_optional_capture_failure() returns trigger language plpgsql as $$begin raise exception 'fixture capture unavailable';end$$;create trigger qa_optional_capture_failure before insert on crm_baserow_booking_intents for each row execute function qa_optional_capture_failure()");
 expect((await deliver({companyPhone:"+12025550123"})).status).toBe(200);
 expect(await rows("select id from meetings")).toHaveLength(1);expect((await rows("select details from crm_baserow_booking_answers"))[0]?.details).toEqual({companyPhone:"+12025550123"});
 await db.exec("drop trigger qa_optional_capture_failure on crm_baserow_booking_intents");await baserowWorkerSqlTransport(db).rpc("reconcile_crm_baserow_jobs",{p_org_id:org,p_source_id:source,p_limit:5});
 expect((await rows("select input from crm_baserow_jobs"))[0]?.input).toEqual({companyName:"Example LLC",companyPhone:"+12025550123"});
});
