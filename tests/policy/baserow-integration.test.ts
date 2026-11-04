import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createBaserowWorkerTestDb, baserowWorkerSqlTransport } from "./baserow-worker-sql-fixture";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { BaserowError, reviewedBaserowSchemaHash, type MappedCompanySource } from "@/lib/baserow/client";
import { buildBaserowImport, runBaserowWorker } from "@/lib/baserow/worker";
import { runCompanyProfileWorker } from "@/lib/baserow/profile-worker";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
import { normalizeCompanyName } from "@/lib/baserow/matching";

const org="a0000000-0000-4000-8000-000000000001", foreign="a0000000-0000-4000-8000-000000000002";
const source="b0000000-0000-4000-8000-000000000001", admin="c0000000-0000-4000-8000-000000000001", member="c0000000-0000-4000-8000-000000000002", team="d0000000-0000-4000-8000-000000000001";
const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:"isolated-integration-fixture-token"};
const summary="Example Plumbing provides installation and maintenance services for homes and businesses. Our team offers scheduled repairs and equipment support for local customers throughout the service area.";
let db:PGlite;
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:"isolated-signed-webhook-secret",CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>calcomSqlTransport(db)}));
// Media/provider reconciliation has separate suites. This suite exercises real
// webhook parsing and SQL, not a live Daily meeting or a vendor booking.
vi.mock("@/lib/daily/booking-poc",()=>({DailyBookingError:class extends Error{},provisionDailyBookingPoc:async()=>null,reconcileDailyBooking:async()=>null}));
import { POST } from "@/app/api/webhooks/calcom/route";
const rpc=async(name:string,args:Record<string,unknown>)=>await baserowWorkerSqlTransport(db).rpc(name,args);
const rows=async<T=Record<string,unknown>>(sql:string,args:unknown[]=[]) => (await db.query<T>(sql,args)).rows;
const company=(id=54,name="Example Plumbing LLC"):MappedCompanySource=>({id,name,phone:"+12125550123",researchEmail:"research@example.test",archived:false,
  ownerFirstName:null,ownerLastName:null,city:"Source city",region:"NY",country:"US",website:null,domain:null,industry:"Plumbing",subIndustry:null,
  preparedSummary:summary,researchNotes:"Research only",personalization:null,contactIds:[],outreachIds:[],activityIds:[]});
const adapter=(companies=[company()])=>({companySnapshot:vi.fn(async()=>({scope:{...config,mappingVersion:1},observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:companies.length,
  candidates:companies.map(c=>({id:c.id,name:c.name,phones:c.phone?[c.phone]:[],companyEmails:[],country:c.country,archived:c.archived})),companyEmailSourceAvailable:false})),
  companyById:vi.fn(async(_org:string,id:number)=>{const c=companies.find(c=>c.id===id);if(!c)throw new BaserowError("source_missing");return c;}),relatedRows:vi.fn(async()=>[])});
const run=(a=adapter())=>runBaserowWorker(baserowWorkerSqlTransport(db),config,{adapter:a,random:()=>0});
const profile=()=>runCompanyProfileWorker(baserowWorkerSqlTransport(db),config,{random:()=>0});
async function deliver(uid="booking-one",name="Example Plumbing LLC",email="booker@example.test",event="BOOKING_CREATED",extra:Record<string,unknown>={},stamp=0){
  const payload={uid,title:"Isolated integration",type:"mapped-team-event",startTime:new Date(Date.now()+86400000).toISOString(),endTime:new Date(Date.now()+90000000).toISOString(),
    attendees:[{name:"Booking Contact",email,timeZone:"UTC"}],responses:{company:{label:"Company",value:name}},...extra};
  const raw=JSON.stringify({triggerEvent:event,createdAt:new Date(Date.now()-60000+stamp*1000).toISOString(),payload});
  return POST(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body:raw,headers:{"x-cal-signature-256":createHmac("sha256","isolated-signed-webhook-secret").update(raw).digest("hex")}}));
}
async function identity(uid="booking-one"){return (await rows<{id:string;client_id:string}>("select id,client_id from meetings where booking_uid=$1",[uid]))[0]!;}
async function asUser<T>(uid:string,work:()=>Promise<T>){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec("set role authenticated");try{return await work();}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}}
async function revision(client:string){return Number((await rows<{revision:number}>("select revision from crm_client_company_links where client_id=$1",[client]))[0]!.revision);}
async function snapshot(){return rows("select (select jsonb_agg(c order by id) from clients c) clients,(select jsonb_agg(m order by id) from meetings m) meetings,(select jsonb_agg(n order by id) from notifications n) notifications,(select jsonb_agg(e order by id) from booking_email_jobs e) emails");}
beforeAll(async()=>{
  db=await createBaserowWorkerTestDb();await db.exec(`alter table clients add column responsible_team_id uuid;
    create table permission_fixture(user_id uuid,key text);
    create function has_permission(p_org uuid,p_key text) returns boolean language sql stable security definer as $$select is_org_member(p_org) and exists(select 1 from permission_fixture where user_id=auth.uid() and key=p_key)$$;`);
  await db.exec(readFileSync("supabase/migrations/20261014000100_module12_manual_client_pipeline.sql","utf8").match(/create or replace function public.can_manage_client_pipeline\([\s\S]*?\$\$;/)![0]);
  await db.exec(readFileSync("supabase/migrations/20261030000100_baserow_crm_controls.sql","utf8"));
  await db.exec(readFileSync("supabase/migrations/20261030000200_baserow_company_profiles.sql","utf8"));await db.exec(readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8"));
});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
  await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);truncate organizations,profiles,permission_fixture,teams,team_members,clients,meetings,org_members,notifications,booking_type_mappings cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  for(const [id,role] of [[admin,"administrator"],[member,"team_member"]]){await db.query("insert into profiles values($1)",[id]);await db.query("insert into org_members values($1,$2,$3,'active',null)",[org,id,role]);await db.query("insert into permission_fixture values($1,'teams.manage_clients')",[id]);}
  await db.query("insert into teams values($1,$2,null)",[team,org]);await db.query("insert into team_members values($1,$2,null)",[team,member]);await db.query("insert into booking_type_mappings values($1,'mapped-team-event',$2)",[org,team]);
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,schema_hash,enabled,profiles_enabled,starts_at) values($1,$2,$3,263,847,$4,true,true,now()-interval '1 hour')",[source,org,config.origin,reviewedBaserowSchemaHash()]);
});

test("signed booking → research → prepared profile preserves booking/contact/email effects",async()=>{
  expect((await deliver()).status).toBe(200);const before=await snapshot();expect((await run()).status).toBe("completed");expect((await profile()).status).toBe("completed");expect(await snapshot()).toEqual(before);
  expect(await rows("select imported_company_name,profile_summary,profile_status from crm_company_profiles")).toEqual([{imported_company_name:company().name,profile_summary:summary,profile_status:"current"}]);
  expect(await rows("select distinct email from clients")).toEqual([{email:"booker@example.test"}]);
  expect(await rows("select kind,status from crm_baserow_jobs order by created_at,id")).toEqual(expect.arrayContaining([{kind:"match",status:"completed"},{kind:"profile",status:"completed"}]));
  expect((await run()).status).toBe("idle");expect((await profile()).status).toBe("idle");
});

test("domain-only booking imports an HTTPS website and publishes a sourced profile",async()=>{
  await deliver();const before=await snapshot();
  const sourceCompany={...company(),website:"",domain:"flexprorenovation.com",preparedSummary:null};
  expect((await run(adapter([sourceCompany]))).status).toBe("completed");
  expect(await rows("select imported_website_url,imported_website_domain from crm_company_profiles"))
    .toEqual([{imported_website_url:"https://flexprorenovation.com/",imported_website_domain:"flexprorenovation.com"}]);
  const {buildCompanyProfile}=await import("@/lib/baserow/profile");
  const result=await runCompanyProfileWorker(baserowWorkerSqlTransport(db),config,{build:input=>{
    expect(input.website).toBe("https://flexprorenovation.com/");
    return buildCompanyProfile(input,async url=>({pages:[{url:url+"about",text:summary}]}));
  }});
  expect(result.status).toBe("completed");
  expect(await rows("select profile_status,profile_source_url from crm_company_profiles"))
    .toEqual([{profile_status:"current",profile_source_url:"https://flexprorenovation.com/about"}]);
  expect(await snapshot()).toEqual(before);
});

test("manual refresh repairs a previously blank website and keeps client corrections",async()=>{
  await deliver();await run(adapter([{...company(),website:"",domain:null,preparedSummary:null}]));await profile();
  expect(await rows("select profile_status,profile_error_code from crm_company_profiles"))
    .toEqual([{profile_status:"unavailable",profile_error_code:"no_useful_text"}]);
  const b=await identity();
  const correctionRevision=await revision(b.client_id);
  expect((await asUser(admin,()=>rpc("set_crm_company_override",{p_client_id:b.client_id,p_field:"city",p_value:"Keep my city",p_clear:false,p_expected_revision:correctionRevision}))).error).toBeNull();
  const rev=await revision(b.client_id),request=await asUser(admin,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"refresh",p_expected_revision:rev}));
  expect(request.error).toBeNull();
  const companyRevision=Number((await rows<{revision:number}>("select revision from crm_company_profiles"))[0]!.revision);
  const imported=buildBaserowImport({...company(),website:"",domain:"flexprorenovation.com",preparedSummary:null},companyRevision,{contacts:[],outreach:[],activities:[]});
  expect((await rpc("finish_crm_baserow_manual",{p_client_id:b.client_id,p_token:(request.data as {token:string}).token,p_import:imported})).data).toBe("completed");
  expect(await rows("select imported_website_url from crm_company_profiles"))
    .toEqual([{imported_website_url:"https://flexprorenovation.com/"}]);
  // Existing records use the explicit Refresh Company Profile control after
  // source Refresh. Age only the fixture job past its normal click cooldown.
  await db.exec("update crm_baserow_jobs set created_at=now()-interval '11 seconds' where kind='profile'");
  const profileRevision=await revision(b.client_id);
  expect((await asUser(admin,()=>rpc("request_crm_company_profile",{p_client_id:b.client_id,p_expected_revision:profileRevision}))).error).toBeNull();
  const {buildCompanyProfile}=await import("@/lib/baserow/profile");
  expect((await runCompanyProfileWorker(baserowWorkerSqlTransport(db),config,{build:input=>
    buildCompanyProfile(input,async url=>({pages:[{url,text:summary}]}))})).status).toBe("completed");
  expect(await rows("select profile_status from crm_company_profiles")).toEqual([{profile_status:"current"}]);
  expect(await rows("select field_overrides->>'city' city from crm_client_company_links")).toEqual([{city:"Keep my city"}]);
});
test("duplicate delivery and different contacts retain one company and separate booking recipients",async()=>{
  expect((await deliver()).status).toBe(200);await run();await profile();expect((await deliver()).status).toBe(200);
  expect((await deliver("second",company().name,"second@example.test")).status).toBe(200);await run();await profile();
  expect(await rows("select * from clients")).toHaveLength(2);expect(await rows("select * from meetings")).toHaveLength(2);expect(await rows("select * from crm_company_profiles")).toHaveLength(1);
  expect(await rows("select count(distinct company_id)::int count from crm_client_company_links")).toEqual([{count:1}]);
  expect(await rows("select distinct c.email from booking_email_jobs j join meetings m on m.id=j.meeting_id join clients c on c.id=m.client_id order by c.email")).toEqual([{email:"booker@example.test"},{email:"second@example.test"}]);
});
test("one contact booking a different company requires review and retains the established identity",async()=>{
  await deliver();await run();await profile();const saved=await rows("select * from crm_company_profiles");
  expect((await deliver("other-company","Different Solar LLC")).status).toBe(200);const a=adapter([company(),company(55,"Different Solar LLC")]);
  expect((await run(a)).status).toBe("review_required");expect(a.companyById).not.toHaveBeenCalled();expect(await rows("select * from crm_company_profiles")).toEqual(saved);
  expect(await rows("select booking_review_required from crm_client_company_links")).toEqual([{booking_review_required:true}]);expect(await rows("select * from clients")).toHaveLength(1);
});
test("two different company bookings before first enrichment never select one silently for both",async()=>{
  await deliver("first","Example Plumbing LLC");await deliver("second","Different Solar LLC");
  const a=adapter([company(),company(55,"Different Solar LLC")]);
  for(let i=0;i<3;i++)await run(a);
  expect(a.companyById).not.toHaveBeenCalled();expect(await rows("select * from crm_company_profiles")).toHaveLength(0);
  expect(await rows("select company_name from crm_baserow_booking_intents order by company_name")).toEqual([{company_name:"Different Solar LLC"},{company_name:"Example Plumbing LLC"}]);
  expect(await rows("select match_status from crm_client_company_links")).toEqual([{match_status:"review_required"}]);
});
test("a company change while the source read is in flight is rechecked before publishing",async()=>{
  await deliver();const a=adapter(),original=a.companyById;
  a.companyById.mockImplementationOnce(async(org,id)=>{await deliver("second","Different Solar LLC");return original(org,id);});
  expect((await run(a)).status).toBe("review_required");expect(await rows("select * from crm_company_profiles")).toHaveLength(0);
  expect(await rows("select * from meetings")).toHaveLength(2);
});
test("harmless company punctuation and case changes do not create a false conflict",async()=>{
  for(const name of ["Example, Plumbing LLC.","  Example  Plumbing LLC  ","Owner’s Company","CAFÉ Company","Cafe\u0301 Company"]){
    expect((await rows<{key:string}>("select crm_baserow_company_name_key($1) key",[name]))[0]!.key).toBe(normalizeCompanyName(name));
  }
  await deliver("first","EXAMPLE PLUMBING, LLC.");await deliver("second","Example Plumbing LLC");
  for(let i=0;i<3;i++){await run();await profile();}
  expect(await rows("select count(*)::int count from crm_company_profiles")).toEqual([{count:1}]);
  expect(await rows("select booking_review_required from crm_client_company_links")).toEqual([{booking_review_required:false}]);
});
test("explicit selection resolves the booking conflict; an ordinary refresh cannot confirm it",async()=>{
  await deliver();await run();await profile();await deliver("second","Different Solar LLC");expect((await run()).status).toBe("review_required");
  const b=await identity("second"),baseline=(await rows("select booking_company_name,linked_at from crm_client_company_links"))[0];
  let rev=await revision(b.client_id),r=await asUser(admin,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"refresh",p_expected_revision:rev}));
  const observed=Number((await rows<{revision:number}>("select revision from crm_company_profiles"))[0]!.revision);
  expect((await rpc("finish_crm_baserow_manual",{p_client_id:b.client_id,p_token:(r.data as {token:string}).token,p_import:buildBaserowImport(company(),observed,{contacts:[],outreach:[],activities:[]})})).data).toBe("completed");
  expect((await rows("select booking_company_name,linked_at from crm_client_company_links"))[0]).toEqual(baseline);
  expect(await rows("select booking_review_required from crm_client_company_links")).toEqual([{booking_review_required:true}]);
  rev=await revision(b.client_id);expect((await asUser(admin,()=>rpc("request_crm_company_profile",{p_client_id:b.client_id,p_expected_revision:rev}))).error).toHaveProperty("code","PT409");
  await db.exec("update crm_baserow_manual_requests set requested_at=now()-interval '3 seconds'");
  r=await asUser(admin,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"select",p_expected_revision:rev}));
  expect((await rpc("finish_crm_baserow_manual",{p_client_id:b.client_id,p_token:(r.data as {token:string}).token,p_import:buildBaserowImport(company(55,"Different Solar LLC"),0,{contacts:[],outreach:[],activities:[]}),p_replace:true})).data).toBe("completed");
  expect(await rows("select booking_company_name,booking_review_required from crm_client_company_links")).toEqual([{booking_company_name:"Different Solar LLC",booking_review_required:false}]);
  expect(await rows("select * from crm_company_profiles")).toHaveLength(2);expect(await rows("select * from meetings")).toHaveLength(2);
});
test("a source-side company rename refreshes the established row without silently relinking",async()=>{
  await deliver();await run();await profile();await deliver("repeat");
  expect((await run(adapter([company(54,"Renamed Source Company")]))).status).toBe("completed");
  expect(await rows("select source_row_id,imported_company_name from crm_company_profiles")).toEqual([{source_row_id:54,imported_company_name:"Renamed Source Company"}]);
  expect(await rows("select booking_company_name from crm_client_company_links")).toEqual([{booking_company_name:"Example Plumbing LLC"}]);
});
test("actual UID rotation and stale replay retain meeting, company, corrections and original contact",async()=>{
  await deliver();await run();await profile();const before=await identity();
  const rev=await revision(before.client_id);expect((await asUser(admin,()=>rpc("set_crm_company_override",{p_client_id:before.client_id,p_field:"city",p_value:"My correction",p_clear:false,p_expected_revision:rev}))).error).toBeNull();
  expect((await deliver("rotated",company().name,"booker@example.test","BOOKING_RESCHEDULED",{rescheduleUid:"booking-one",startTime:new Date(Date.now()+172800000).toISOString(),endTime:new Date(Date.now()+176400000).toISOString()},10)).status).toBe(200);
  const moved=await identity("rotated");expect(moved).toEqual(before);await run();await profile();
  const state=await snapshot();await deliver("booking-one",company().name,"booker@example.test","BOOKING_CREATED",{},-10);expect(await snapshot()).toEqual(state);
  expect(await rows("select field_overrides->>'city' city from crm_client_company_links")).toEqual([{city:"My correction"}]);
});
test("cancellation during a profile attempt blocks stale publication and keeps saved company data",async()=>{
  await deliver();await run();const claimed=await rpc("claim_crm_company_profile",{p_org_id:org,p_source_id:source});expect(claimed.error).toBeNull();const j=claimed.data as {id:string;lease_id:string};
  const saved=await rows("select imported_company_name,imported_extra from crm_company_profiles");
  expect((await deliver("booking-one",company().name,"booker@example.test","BOOKING_CANCELLED",{},10)).status).toBe(200);
  expect((await rpc("finish_crm_company_profile",{p_org_id:org,p_job_id:j.id,p_lease_id:j.lease_id,p_status:"failed",p_error:"website_timeout"})).data).toBe("cancelled");
  expect(await rows("select imported_company_name,imported_extra from crm_company_profiles")).toEqual(saved);expect(await rows("select * from crm_client_company_links")).toHaveLength(1);
  expect((await run()).status).toBe("idle");expect((await profile()).status).toBe("idle");
});
test("override during automatic profile generation remains protected and can recover on later ticks",async()=>{
  await deliver();await run();const b=await identity();const rev=await revision(b.client_id);
  const {buildCompanyProfile}=await import("@/lib/baserow/profile");
  const result=await runCompanyProfileWorker(baserowWorkerSqlTransport(db),config,{build:async input=>{
    expect((await asUser(admin,()=>rpc("set_crm_company_override",{p_client_id:b.client_id,p_field:"profile_summary",p_value:"",p_clear:false,p_expected_revision:rev}))).error).toBeNull();return buildCompanyProfile(input);
  }});expect(result.status).toBe("cancelled");
  for(let i=0;i<3;i++){await run();await profile();}
  expect(await rows("select profile_status from crm_company_profiles")).toEqual([{profile_status:"current"}]);expect(await rows("select field_overrides->>'profile_summary' text from crm_client_company_links")).toEqual([{text:""}]);
});
test("failed source reads do not interrupt bookings; delayed work recovers in separate bounded ticks",async()=>{
  await deliver();const before=await snapshot(),a=adapter();a.companySnapshot.mockRejectedValueOnce(new BaserowError("rate_limit",120));expect((await run(a)).status).toBe("retry");expect(await snapshot()).toEqual(before);
  expect((await run()).status).toBe("idle");await db.exec("update crm_baserow_jobs set next_attempt_at=now()-interval '1 second'");
  expect((await run()).status).toBe("completed");expect((await profile()).status).toBe("completed");expect(await snapshot()).toEqual(before);
});
test("team mapping remains attached to the meeting; company data never assigns a responsible team",async()=>{
  await deliver();await run();await profile();expect(await rows("select team_id from meetings")).toEqual([{team_id:team}]);expect(await rows("select responsible_team_id from clients")).toEqual([{responsible_team_id:null}]);
  const b=await identity(),rev=await revision(b.client_id);expect((await asUser(member,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"search",p_expected_revision:rev}))).error).toHaveProperty("code","42501");
  await db.query("update clients set responsible_team_id=$1 where id=$2",[team,b.client_id]);expect((await asUser(member,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"search",p_expected_revision:rev}))).error).toBeNull();
});
test("source disable and re-enable cancel old work and recover without repeating booking side effects",async()=>{
  await deliver();await rpc("reconcile_crm_baserow_jobs",{p_org_id:org,p_source_id:source});await rpc("claim_crm_baserow_job",{p_org_id:org,p_source_id:source});const before=await snapshot();
  await db.exec("update crm_baserow_sources set enabled=false");expect((await run()).status).toBe("disabled");expect(await snapshot()).toEqual(before);
  await db.exec("update crm_baserow_sources set enabled=true;update crm_baserow_jobs set lease_until=now()-interval '1 second'");
  for(let i=0;i<3;i++){await run();await profile();}expect(await rows("select profile_status from crm_company_profiles")).toEqual([{profile_status:"current"}]);expect(await snapshot()).toEqual(before);
});
test("manual replacement during a profile lease never publishes into the former company link",async()=>{
  await deliver();await run();const b=await identity(),j=(await rpc("claim_crm_company_profile",{p_org_id:org,p_source_id:source})).data as {id:string;lease_id:string};
  const rev=await revision(b.client_id);const r=await asUser(admin,()=>rpc("begin_crm_baserow_manual",{p_client_id:b.client_id,p_kind:"select",p_expected_revision:rev}));expect(r.error).toBeNull();
  expect((await rpc("finish_crm_baserow_manual",{p_client_id:b.client_id,p_token:(r.data as {token:string}).token,p_import:buildBaserowImport(company(55,"Different Solar LLC"),0,{contacts:[],outreach:[],activities:[]}),p_replace:true})).data).toBe("completed");
  expect((await rpc("finish_crm_company_profile",{p_org_id:org,p_job_id:j.id,p_lease_id:j.lease_id,p_status:"failed",p_error:"website_timeout"})).data).toBe("cancelled");
  expect(await rows("select p.source_row_id from crm_client_company_links l join crm_company_profiles p on p.id=l.company_id")).toEqual([{source_row_id:55}]);
});
test("the four protected historical IDs and their synthetic associated history stay unchanged",async()=>{
  const ids=["b8ce4ea8-88d2-4d6f-8d32-79897173b6b1","09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1","1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee","67091df4-097a-4dff-96cb-7074291ae0a8"];
  for(let i=0;i<ids.length;i++)await db.query("insert into clients(id,org_id,name,email,company_name,pipeline_stage,last_activity_at) values($1,$2,'Synthetic preserved client',$3,'Historical company',$4,'2026-10-01')",[ids[i],org,i<2?"rally-fixture@example.test":"ivan-fixture@example.test",i===3?"meeting_scheduled":"proposal"]);
  await db.query("update crm_baserow_sources set protected_client_ids=$1::uuid[]",[ids]);
  for(const [index,count] of [[0,4],[2,8]]){const m=(await rows<{id:string}>("insert into meetings(org_id,client_id,booking_uid,meeting_type,status,notes,created_at) values($1,$2,$3,'client','ended','Preserve historical note',now()-interval '10 days') returning id",[org,ids[index!],`protected-history-${index}`]))[0]!;
    for(let n=0;n<count!;n++)await db.query("insert into notifications(org_id,user_id,kind,title,related_type,related_id,event_id) values($1,$2,'client_booking','Synthetic historical notification','meeting',$3,$4)",[org,admin,m.id,`history-${index}-${n}`]);}
  const state=()=>rows("select (select jsonb_agg(c order by id) from clients c where id=any($1::uuid[])) clients,(select jsonb_agg(m order by id) from meetings m where client_id=any($1::uuid[])) meetings,(select jsonb_agg(n order by id) from notifications n where event_id like 'history-%') notifications",[ids]);
  const before=await state();await deliver();await run();await profile();
  for(const id of ids)expect((await asUser(admin,()=>rpc("begin_crm_baserow_manual",{p_client_id:id,p_kind:"select",p_expected_revision:0}))).error).toHaveProperty("code","PT409");
  expect(await state()).toEqual(before);expect(await rows("select * from crm_client_company_links where client_id=any($1::uuid[])",[ids])).toHaveLength(0);
});
test("combined migration grants and RLS keep private work/cache inaccessible and deny cross-org access",async()=>{
  await deliver();await run();await profile();
  await db.query("insert into profiles values('c0000000-0000-4000-8000-000000000003')");await db.query("insert into org_members values($1,'c0000000-0000-4000-8000-000000000003','administrator','active',null)",[foreign]);
  expect(await asUser("c0000000-0000-4000-8000-000000000003",()=>rows("select * from crm_client_company_links"))).toEqual([]);
  expect(await asUser("c0000000-0000-4000-8000-000000000003",()=>rows("select * from crm_company_profiles"))).toEqual([]);
  for(const role of ["anon","authenticated","service_role"]){await db.exec(`set role ${role}`);try{
    for(const table of ["crm_company_profile_cache","crm_baserow_manual_requests"])await expect(rows(`select * from ${table}`)).rejects.toHaveProperty("code","42501");
    expect((await rpc("crm_baserow_company_name_key",{p_value:"Example"})).error).toHaveProperty("code","42501");
    if(role!=="service_role")for(const table of ["crm_baserow_jobs","crm_baserow_sources","crm_baserow_booking_intents"])await expect(rows(`select * from ${table}`)).rejects.toHaveProperty("code","42501");
    if(role==="authenticated")await expect(rows("update crm_client_company_links set booking_review_required=false")).rejects.toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}}
  expect(await rows("select proname from pg_proc where pronamespace='public'::regnamespace and (proname like '%crm_baserow%' or proname like '%crm_company_profile%') and prosrc ~ 'errcode[[:space:]]*=[[:space:]]*''40001''' ")).toHaveLength(0);
});
