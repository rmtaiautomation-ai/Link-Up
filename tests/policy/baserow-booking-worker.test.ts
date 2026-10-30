import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { createBaserowWorkerTestDb, baserowWorkerSqlTransport } from "./baserow-worker-sql-fixture";
import { BaserowError, reviewedBaserowSchemaHash, type MappedCompanySource } from "@/lib/baserow/client";
import { runBaserowWorker, buildBaserowImport, type BaserowWorkerDb } from "@/lib/baserow/worker";
import { REVIEWED_BASEROW_ORIGIN, TABLE_CONTRACTS } from "@/lib/baserow/schema";

let db:PGlite;
const org="a0000000-0000-4000-8000-000000000001",foreign="a0000000-0000-4000-8000-000000000002";
const source="b0000000-0000-4000-8000-000000000001";
const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:"local-read-only-fixture-token"};
const migration=readFileSync("supabase/migrations/20261029000300_baserow_booking_worker.sql","utf8");
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:"local-enrichment-fixture-secret",CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>calcomSqlTransport(db)}));
vi.mock("@/lib/daily/booking-poc",()=>({DailyBookingError:class extends Error{},provisionDailyBookingPoc:async()=>null,reconcileDailyBooking:async()=>null}));
import { POST } from "@/app/api/webhooks/calcom/route";
const rpc=async(name:string,args:Record<string,unknown>={})=>{
  return await baserowWorkerSqlTransport(db).rpc(name,args);
};
const transport:BaserowWorkerDb={rpc};
const rows=async<T=Record<string,unknown>>(sql:string,args:unknown[]=[])=> (await db.query<T>(sql,args)).rows;
const row=():MappedCompanySource=>({id:54,name:"Example Plumbing LLC",phone:"+12125550123",researchEmail:"contact@example.test",archived:false,
  ownerFirstName:null,ownerLastName:null,city:"Source City",region:"NY",country:"US",website:"https://example.test",domain:"example.test",industry:"Plumbing",subIndustry:null,
  preparedSummary:"Existing source summary",researchNotes:"Research context",personalization:null,contactIds:[],outreachIds:[],activityIds:[]});
const adapter=()=>({companySnapshot:vi.fn(async()=>({scope:{...config,mappingVersion:1},observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:1,
  candidates:[{id:54,name:row().name,phones:[row().phone!],country:"US",companyEmails:[],archived:false}],companyEmailSourceAvailable:false})),
  companyById:vi.fn(async()=>row()),relatedRows:vi.fn(async()=>[])});
async function book(uid="booking-one",company="Example Plumbing LLC",email="booker@example.test") {
  const result=await rpc("create_calcom_booking",{p_org_id:org,p_booking_uid:uid,p_attendee_email:email,p_attendee_name:"Booker",p_company:company,
    p_event_at:new Date(Date.now()-1000).toISOString(),p_title:"Local fixture",p_starts_at:new Date(Date.now()+86400000).toISOString(),p_ends_at:new Date(Date.now()+90000000).toISOString(),
    p_timezone:"UTC",p_notes:"Preserve notes",p_team_id:null,p_room_id:`room-${uid}`});
  if(result.error)throw result.error;
  return result.data as {meetingId:string;clientId:string;outcome:string};
}
async function snapshot(){return JSON.stringify(await rows("select (select jsonb_agg(c order by id) from clients c) clients,(select jsonb_agg(m order by id) from meetings m) meetings,(select jsonb_agg(n order by id) from notifications n) notifications,(select jsonb_agg(e order by id) from booking_email_jobs e) emails"));}
async function run(custom=adapter()){return runBaserowWorker(transport,config,{adapter:custom,random:()=>0});}
async function claim(){await rpc("reconcile_crm_baserow_jobs",{p_org_id:org,p_source_id:source,p_limit:5});return (await rpc("claim_crm_baserow_job",{p_org_id:org,p_source_id:source})).data as Record<string,unknown>;}
async function finish(j:Record<string,unknown>,outcome="linked",result:unknown={method:"unique_name",import:buildBaserowImport(row(),0,{contacts:[],outreach:[],activities:[]})}) {
  return rpc("finish_crm_baserow_job",{p_org_id:org,p_job_id:j.id,p_lease_id:j.lease_id,p_outcome:outcome,p_result:result,p_error:null,p_retry_seconds:60});
}
beforeAll(async()=>{
  db=await createBaserowWorkerTestDb();
});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
  await db.exec(`reset role;drop trigger if exists qa_intent_fail on crm_baserow_booking_intents;drop trigger if exists qa_audit_fail on audit_log;
    truncate organizations,clients,meetings,notifications,org_members cascade;`);
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  await db.query("insert into org_members values($1,gen_random_uuid(),'administrator','active',null)",[org]);
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,now()-interval '1 hour',$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);
});

test("deferred capture records the final Company answer in the same booking transaction",async()=>{
  const b=await book();
  expect(await rows("select company_name,revision::int,job_id from crm_baserow_booking_intents")).toEqual([{company_name:row().name,revision:1,job_id:null}]);
  const before=await snapshot();await db.exec(migration);expect(await snapshot()).toBe(before);
  expect(b.meetingId).toBeTruthy();
});
test("a rolled-back booking leaves no intent, meeting, client or email job",async()=>{
  await db.exec("begin");await book();await db.exec("rollback");
  for(const table of ["crm_baserow_booking_intents","meetings","clients","booking_email_jobs"])expect(await rows(`select * from ${table}`)).toEqual([]);
});
test("optional intent failure cannot reject a valid booking; bounded reconciliation recovers it",async()=>{
  await db.exec("create or replace function qa_intent_fail() returns trigger language plpgsql as $$begin raise exception 'fixture';end$$;create trigger qa_intent_fail before insert on crm_baserow_booking_intents for each row execute function qa_intent_fail()");
  await book();expect(await rows("select * from crm_baserow_booking_intents")).toEqual([]);
  expect(await rows("select * from meetings")).toHaveLength(1);
  await db.exec("drop trigger qa_intent_fail on crm_baserow_booking_intents");
  expect(await run()).toEqual({status:"completed",claimed:1});
});
test("signed webhook delivery/replay and worker import retain one booking, alerts and email schedule",async()=>{
  const event={triggerEvent:"BOOKING_CREATED",createdAt:new Date().toISOString(),payload:{uid:"signed-booking",title:"Signed fixture",startTime:new Date(Date.now()+86400000).toISOString(),endTime:new Date(Date.now()+90000000).toISOString(),type:"existing-type",
    attendees:[{name:"Booker",email:"booker@example.test",timeZone:"UTC"}],responses:{company:{label:"Company",value:row().name},attendeePhoneNumber:{value:"+19999999999"},email:{value:"personal@example.test"}}}};
  const raw=JSON.stringify(event),headers={"x-cal-signature-256":createHmac("sha256","local-enrichment-fixture-secret").update(raw).digest("hex")};
  for(let i=0;i<2;i++)expect((await POST(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body:raw,headers}))).status).toBe(200);
  expect((await POST(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body:raw,headers:{"x-cal-signature-256":"0".repeat(64)}}))).status).toBe(401);
  const before=await snapshot();expect(await run()).toEqual({status:"completed",claimed:1});expect(await run()).toEqual({status:"idle",claimed:0});expect(await snapshot()).toBe(before);
  expect(await rows("select input from crm_baserow_jobs")).toEqual([{input:{companyName:row().name}}]);
  expect(await rows("select imported_research_email,imported_company_name,sync_status from crm_company_profiles")).toEqual([{imported_research_email:row().researchEmail,imported_company_name:row().name,sync_status:"current"}]);
  expect(await rows("select field_overrides,match_status from crm_client_company_links")).toEqual([{field_overrides:{company_name:row().name},match_status:"linked"}]);
});
test("concurrent deliveries use one stable intent/job; UID rotation does not create another enrichment",async()=>{
  const [a,b]=await Promise.all([book(),book()]);expect(a.meetingId).toBe(b.meetingId);
  const first=await run();expect(first.status).toBe("completed");
  await db.query("update meetings set booking_uid='rotated' where id=$1",[a.meetingId]);
  expect(await run()).toEqual({status:"idle",claimed:0});expect(await rows("select * from crm_baserow_jobs")).toHaveLength(1);
});
test("multiple contacts reuse one source company while retaining CRM identities and pipelines",async()=>{
  await book();await run();await book("another",row().name,"another@example.test");await run();
  expect(await rows("select * from crm_company_profiles")).toHaveLength(1);expect(await rows("select * from crm_client_company_links")).toHaveLength(2);
  expect(await rows("select pipeline_stage,outcome from clients")).toEqual([{pipeline_stage:"proposal",outcome:"interested"},{pipeline_stage:"proposal",outcome:"interested"}]);
});
test("no match and ambiguity produce explicit review states without an unrelated import",async()=>{
  await book("no-match","Unknown Company");expect((await run()).status).toBe("completed");
  expect(await rows("select match_status from crm_client_company_links")).toEqual([{match_status:"not_matched"}]);
  await book("ambiguous",row().name,"other@example.test");const a=adapter();const original=a.companySnapshot;
  a.companySnapshot=vi.fn(async()=>{const s=await original();return {...s,sourceCount:2,candidates:[...s.candidates,{...s.candidates[0]!,id:55}]};});
  expect((await run(a)).status).toBe("review_required");expect(a.companyById).not.toHaveBeenCalled();expect(await rows("select * from crm_company_profiles")).toEqual([]);
});
test.each(["timeout","rate_limit","unavailable","incomplete"] as const)("%s retries without repeating booking or alert effects",async code=>{
  await book();const before=await snapshot(),a=adapter();a.companySnapshot.mockRejectedValueOnce(new BaserowError(code,120));
  expect((await run(a)).status).toBe("retry");expect(await snapshot()).toBe(before);
  expect((await rows<{delay:number}>("select extract(epoch from next_attempt_at-updated_at)::int delay from crm_baserow_jobs"))[0]!.delay).toBeGreaterThanOrEqual(119);
  await db.exec("update crm_baserow_jobs set next_attempt_at=now()-interval '1 second'");expect((await run()).status).toBe("completed");
});
test.each(["auth","schema_changed","invalid_response","source_conflict"] as const)("%s stops for operator action rather than retrying forever",async code=>{
  await book();const a=adapter();a.companySnapshot.mockRejectedValueOnce(new BaserowError(code));
  expect((await run(a)).status).toBe("failed");expect(await run()).toEqual({status:"idle",claimed:0});
});
test("crash/expired lease reclaims work; old owner cannot finish; eight attempts exhaust safely",async()=>{
  await book();const first=await claim();expect(first.attempts).toBe(1);
  expect(await run()).toEqual({status:"idle",claimed:0});
  await db.exec("update crm_baserow_jobs set lease_until=now()-interval '1 second'");
  const second=await claim();expect(second.attempts).toBe(2);expect((await finish(first)).data).toBe("lease_lost");
  await db.exec("update crm_baserow_jobs set attempts=8,lease_until=now()-interval '1 second'");
  expect(await run()).toEqual({status:"idle",claimed:0});expect(await rows("select status,error_code from crm_baserow_jobs")).toEqual([{status:"failed",error_code:"attempt_limit"}]);
});
test.each(["cancel","end","archive","protect","duplicate","disable","source_version","override"])("%s during fetch cancels stale results without publishing",async change=>{
  const b=await book(),a=adapter();a.companyById.mockImplementationOnce(async()=>{
    if(change==="cancel"||change==="end")await db.query("update meetings set status=$1,ended_at=now() where id=$2",[change==="end"?"ended":"cancelled",b.meetingId]);
    if(change==="archive")await db.query("update clients set is_archived=true where id=$1",[b.clientId]);
    if(change==="protect")await db.query("update crm_baserow_sources set protected_client_ids=array[$1::uuid] where id=$2",[b.clientId,source]);
    if(change==="duplicate")await db.query("insert into clients(org_id,email,name) values($1,' BOOKER@example.test ','duplicate')",[org]);
    if(change==="disable")await db.query("update crm_baserow_sources set enabled=false where id=$1",[source]);
    if(change==="source_version")await db.query("update crm_baserow_sources set mapping_version=2 where id=$1",[source]);
    if(change==="override")await db.query("update crm_client_company_links set field_overrides=field_overrides||'{\"city\":\"Manual city\"}' where client_id=$1",[b.clientId]);
    return row();
  });
  expect((await run(a)).status).toBe("cancelled");expect(await rows("select * from crm_company_profiles")).toEqual([]);
});
test("manual edit invalidates old work; recovery keeps the correction",async()=>{
  const b=await book();const j=await claim();
  await db.query("update crm_client_company_links set field_overrides=field_overrides||'{\"city\":\"Manual city\"}' where client_id=$1",[b.clientId]);
  expect((await finish(j)).data).toBe("cancelled");expect((await run()).status).toBe("completed");
  expect(await rows("select field_overrides from crm_client_company_links")).toEqual([{field_overrides:{company_name:row().name,city:"Manual city"}}]);
});
test("shared company revision CAS rejects an older result and reconciliation retries it",async()=>{
  await book();const j=await claim();
  await db.query("insert into crm_company_profiles(org_id,source_id,source_row_id,imported_company_name) values($1,$2,54,'Newer import')",[org,source]);
  expect((await finish(j)).data).toBe("cancelled");expect((await run()).status).toBe("completed");
  expect(await rows("select status from crm_baserow_jobs order by created_at,id")).toEqual([{status:"cancelled"},{status:"completed"}]);
});
test("missing linked source retains last-good research and never searches by name",async()=>{
  const b=await book();await run();await db.query("update meetings set booking_uid='same-identity' where id=$1",[b.meetingId]);
  // A new booking creates refresh work for the established row.
  await book("next-booking");const a=adapter();a.companyById.mockRejectedValueOnce(new BaserowError("source_missing"));
  expect((await run(a)).status).toBe("failed");expect(a.companySnapshot).not.toHaveBeenCalled();
  expect(await rows("select imported_company_name,imported_city,sync_status,last_synced_at is not null last_good from crm_company_profiles")).toEqual([{imported_company_name:row().name,imported_city:"Source City",sync_status:"source_missing",last_good:true}]);
});
test("audit failure rolls back import and completion; recovery can finish once",async()=>{
  await book();await db.exec("create or replace function qa_audit_fail() returns trigger language plpgsql as $$begin raise exception 'fixture';end$$;create trigger qa_audit_fail before insert on audit_log for each row execute function qa_audit_fail()");
  await expect(run()).rejects.toThrow("storage is unavailable");expect(await rows("select * from crm_company_profiles")).toEqual([]);
  expect(await rows("select status from crm_baserow_jobs")).toEqual([{status:"processing"}]);
  await db.exec("drop trigger qa_audit_fail on audit_log;update crm_baserow_jobs set lease_until=now()-interval '1 second'");
  expect((await run()).status).toBe("completed");expect(await rows("select action from audit_log")).toEqual([{action:"crm.baserow_job_finished"}]);
});
test("disabled, old, archived and historical duplicate records are never queued",async()=>{
  await db.query("update crm_baserow_sources set enabled=false where id=$1",[source]);const b=await book();expect(await rows("select * from crm_baserow_booking_intents")).toEqual([]);
  expect(await run()).toEqual({status:"disabled",claimed:0});await db.query("update crm_baserow_sources set enabled=true,starts_at=now()+interval '1 hour' where id=$1",[source]);
  expect(await run()).toEqual({status:"idle",claimed:0});
  await db.query("update crm_baserow_sources set starts_at=now()-interval '1 hour' where id=$1",[source]);
  await db.query("insert into clients(org_id,email,name) values($1,'BOOKER@example.test','historical duplicate')",[org]);
  const before=await snapshot();expect(await run()).toEqual({status:"idle",claimed:0});expect(await snapshot()).toBe(before);expect(b.clientId).toBeTruthy();
});
test("anonymous/authenticated callers cannot read intents, claim, reconcile or publish",async()=>{
  await book();for(const role of ["anon","authenticated"]){await db.exec(`set role ${role}`);try{
    await expect(rows("select * from crm_baserow_booking_intents")).rejects.toHaveProperty("code","42501");
    for(const name of ["read_crm_baserow_worker_source","reconcile_crm_baserow_jobs","claim_crm_baserow_job"]){
      const result=await rpc(name,name==="read_crm_baserow_worker_source"?{p_org_id:org}:{p_org_id:org,p_source_id:source});expect(result.error).toHaveProperty("code","42501");
    }
    expect((await finish({id:"d0000000-0000-4000-8000-000000000001",lease_id:"d0000000-0000-4000-8000-000000000002"})).error).toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}}
});
test("foreign organization, malformed imports and wrong leases cannot publish",async()=>{
  await book();const j=await claim();
  expect((await finish({...j,lease_id:"d0000000-0000-4000-8000-000000000002"})).data).toBe("lease_lost");
  expect((await rpc("finish_crm_baserow_job",{p_org_id:foreign,p_job_id:j.id,p_lease_id:j.lease_id,p_outcome:"linked"})).data).toBe("lease_lost");
  expect((await finish(j,"linked",{method:"unique_name",import:{...buildBaserowImport(row(),0,{contacts:[],outreach:[],activities:[]}),pipeline_stage:"won"}})).error).toHaveProperty("code","22023");
  expect(await rows("select * from crm_company_profiles")).toEqual([]);
});
test("service worker can execute the narrow RPCs while implementation helpers remain private",async()=>{
  await book();await db.exec("set role service_role");try{
    expect((await run()).status).toBe("completed");
    expect((await rpc("prepare_crm_baserow_booking_work",{p_org_id:org,p_meeting_id:"d0000000-0000-4000-8000-000000000001",p_source_id:source})).error).toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}
});
test("expired lease cannot publish even before another worker reclaims it",async()=>{
  await book();const j=await claim();await db.exec("update crm_baserow_jobs set lease_until=now()-interval '1 second'");
  expect((await finish(j)).data).toBe("lease_lost");expect(await rows("select * from crm_company_profiles")).toEqual([]);
});
test("source binding/configuration drift fails before a Baserow read",async()=>{
  await book();await db.query("update crm_baserow_sources set mapping_version=2,schema_hash=$1 where id=$2",["a".repeat(64),source]);
  const a=adapter();await expect(run(a)).rejects.toHaveProperty("code","configuration");expect(a.companySnapshot).not.toHaveBeenCalled();
});
test("cross-organization snapshot is not a usable match",async()=>{
  await book();const a=adapter(),original=a.companySnapshot;
  a.companySnapshot=vi.fn(async()=>{const s=await original();return {...s,scope:{...s.scope,orgId:foreign}};});
  expect((await run(a)).status).toBe("retry");expect(a.companyById).not.toHaveBeenCalled();
});
test("new Company input invalidates an older lease but does not undo a manual selection",async()=>{
  const b=await book();const j=await claim();
  await db.query("select sync_calcom_booking_company($1,'booking-one','New Company',now()+interval '1 second')",[org]);
  expect((await finish(j)).data).toBe("cancelled");expect(await rows("select * from crm_company_profiles")).toEqual([]);
  expect((await run()).status).toBe("completed");
  expect(await rows("select match_status from crm_client_company_links")).toEqual([{match_status:"not_matched"}]);
  expect((await rows("select id from clients"))[0]!.id).toBe(b.clientId);
});
test("protected stale candidates cannot starve later eligible bookings in the recovery scan",async()=>{
  const protectedIds:string[]=[];
  for(let n=0;n<6;n++){const b=await book(`blocked-${n}`,row().name,`blocked-${n}@example.test`);protectedIds.push(b.clientId);}
  await db.query("update crm_baserow_sources set protected_client_ids=$1::uuid[] where id=$2",[protectedIds,source]);
  await book("eligible-later",row().name,"eligible@example.test");expect((await run()).status).toBe("completed");
  expect(await rows("select * from crm_baserow_jobs")).toHaveLength(1);
});
test("reviewed related data maps through to SQL; extra or unrelated fields fail closed",async()=>{
  await book();const a=adapter(),company={...row(),contactIds:[17],outreachIds:[9],activityIds:[21]};
  const collections=Object.fromEntries((["contacts","outreach","activities"] as const).map((kind,index)=>[kind,[{id:[17,9,21][index]!,companyRowIds:[54],fields:Object.fromEntries(TABLE_CONTRACTS[kind].fields.map(([id,,type])=>[`field_${id}`,type==="link_row"?[54]:type==="boolean"?false:`mapped ${id}`]))}]]));
  a.companyById.mockResolvedValue(company);
  a.relatedRows=vi.fn(async(_org?:string,kind?:string)=>collections[kind!]) as typeof a.relatedRows;
  expect((await run(a)).status).toBe("completed");
  const saved=(await rows<{imported_contacts:unknown[]}>("select imported_contacts from crm_company_profiles"))[0]!;expect(saved.imported_contacts).toHaveLength(1);
  const importValue=buildBaserowImport(company,1,collections as unknown as Parameters<typeof buildBaserowImport>[2]);
  const invalid={...importValue,contacts:[{...collections.contacts![0],fields:{...collections.contacts![0]!.fields,raw_payload:"unreviewed"}}]};
  expect((await rows<{valid:boolean}>("select crm_baserow_import_valid($1::jsonb) valid",[JSON.stringify(invalid)]))[0]!.valid).toBe(false);
});
test("missing reciprocal rows or overlong source values cannot erase a known import",()=>{
  expect(()=>buildBaserowImport({...row(),contactIds:[17]},0,{contacts:[],outreach:[],activities:[]})).toThrowError(BaserowError);
  expect(()=>buildBaserowImport({...row(),city:"a".repeat(301)},0,{contacts:[],outreach:[],activities:[]})).toThrowError(BaserowError);
  expect(()=>buildBaserowImport({...row(),archived:true},0,{contacts:[],outreach:[],activities:[]})).toThrowError(BaserowError);
  expect(buildBaserowImport(row(),1,{contacts:[],outreach:[],activities:[]}).contentHash).toBe(buildBaserowImport(row(),2,{contacts:[],outreach:[],activities:[]}).contentHash);
});
test.each([null,""])("missing local Company input becomes review without blocking a booking (%j)",async value=>{
  const b=await book();await db.query("update clients set company_name=$1 where id=$2",[value,b.clientId]);
  await db.query("update meetings set title=title where id=$1",[b.meetingId]);
  const before=await snapshot(),a=adapter();expect((await run(a)).status).toBe("review_required");expect(a.companySnapshot).not.toHaveBeenCalled();expect(await snapshot()).toBe(before);
});
test.each(["a".repeat(301),"invalid\ncompany"])("invalid legacy Company is flagged without seeding an invalid override (%j)",async value=>{
  const b=await book();await db.query("update clients set company_name=$1 where id=$2",[value,b.clientId]);
  await db.query("update meetings set title=title where id=$1",[b.meetingId]);const before=await snapshot(),a=adapter();
  expect(await run(a)).toEqual({status:"idle",claimed:0});expect(a.companySnapshot).not.toHaveBeenCalled();expect(await snapshot()).toBe(before);
  expect(await rows("select issue_code from crm_baserow_booking_intents")).toEqual([{issue_code:"invalid_company"}]);
  await db.query("update clients set company_name=$1 where id=$2",[row().name,b.clientId]);expect((await run()).status).toBe("completed");
});
