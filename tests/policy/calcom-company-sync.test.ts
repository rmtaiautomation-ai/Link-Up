import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll,beforeAll,beforeEach,expect,test,vi } from "vitest";
import {createCalcomTestDb,calcomSqlTransport} from "./calcom-sql-fixture";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClientMeetingCard } from "@/app/(app)/meetings/ClientMeetingCard";
import type { Meeting } from "@/lib/meetings/types";
let db:PGlite;
const org="10000000-0000-4000-8000-000000000001",foreign="10000000-0000-4000-8000-000000000002";
const client="20000000-0000-4000-8000-000000000001",otherClient="20000000-0000-4000-8000-000000000002";
const id="30000000-0000-4000-8000-000000000001";
const fault=vi.hoisted(()=>({company:false}));
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:"local-company-secret",CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>calcomSqlTransport(db,name=>fault.company&&["sync_calcom_booking_company","create_calcom_booking"].includes(name)?{code:"XX000"}:null)}));
vi.mock("@/components/accessibility/ReadAloud",()=>({ReadAloudButton:()=>null}));
vi.mock("next/link",()=>({default:({children,href,target,rel}:React.ComponentProps<"a">)=>createElement("a",{href,target,rel},children)}));
import { POST } from "@/app/api/webhooks/calcom/route";
let time:number,start:string,end:string;
const rows=async(sql:string,args:unknown[]=[]) => JSON.parse(JSON.stringify((await db.query<Record<string,any>>(sql,args)).rows)) as Array<Record<string,any>>;
const current=async()=> (await rows("select * from meetings where id=$1",[id]))[0]!;
const company=async()=> (await rows("select * from clients where id=$1",[client]))[0]!;
const moved=(name:unknown="NEW TIME LLC")=>({uid:"new-booking",rescheduleUid:"old-booking",startTime:start,endTime:end,
  attendees:[{email:"qa@example.com",timeZone:"Asia/Manila"}],responses:{company:{label:"Company",value:name}}});
async function deliver(payload:Record<string,unknown>,event="BOOKING_RESCHEDULED",at:unknown=new Date(time).toISOString(),signature?:string) {
  const body=JSON.stringify({triggerEvent:event,payload,createdAt:at});
  return POST(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body,
    headers:{"x-cal-signature-256":signature??createHmac("sha256","local-company-secret").update(body).digest("hex")}}));
}
beforeAll(async()=>{db=await createCalcomTestDb();});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
  fault.company=false;time=Date.now()-60000;start=new Date(Date.now()+14*86400000).toISOString();end=new Date(Date.parse(start)+3600000).toISOString();
  await db.exec("drop trigger if exists qa_fail_company on clients; drop trigger if exists qa_fail_meeting on meetings; truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'QA','qa@example.com','Old Company'),($3,$4,'Foreign','qa@example.com','Foreign Company')",[client,org,otherClient,foreign]);
  await db.query("insert into org_members values($1,gen_random_uuid(),'administrator','active',null)",[org]);
  await db.query("insert into meetings(id,org_id,client_id,booking_uid,room_id,meeting_type,status,title,starts_at,ends_at,timezone) values($1,$2,$3,'old-booking','same-room','client','scheduled','QA appointment',$4,$5,'UTC')",[id,org,client,new Date(Date.parse(start)-86400000).toISOString(),new Date(Date.parse(end)-86400000).toISOString()]);
});

test("signed reschedule updates the intended existing client, time, timezone and guest UID atomically",async()=>{
  expect((await deliver(moved())).status).toBe(200);
  expect(await company()).toMatchObject({company_name:"NEW TIME LLC",pipeline_stage:"proposal",outcome:"interested"});
  const m=await current();expect(m).toMatchObject({booking_uid:"new-booking",room_id:"same-room",client_id:client,timezone:"Asia/Manila",status:"scheduled"});
  expect(Date.parse(m.starts_at)).toBe(Date.parse(start));expect(Date.parse(m.ends_at)).toBe(Date.parse(end));
  expect((await rows("select count(*)::int n from clients"))[0]!.n).toBe(2);
  expect((await rows("select count(*)::int n from meetings"))[0]!.n).toBe(1);
});
test("company-only correction does not reset an admitted meeting or create time-change alerts",async()=>{
  await deliver(moved());await rows("update meetings set status='in_progress',started_at=now(),last_activity_at=now() where id=$1",[id]);
  const before=await current(),notifications=(await rows("select count(*)::int n from notifications"))[0]!.n;
  expect((await deliver({...moved("Corrected"),rescheduleUid:"new-booking"},undefined,new Date(time+1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Corrected");
  expect(await current()).toMatchObject({status:"in_progress",started_at:before.started_at,last_activity_at:before.last_activity_at,booking_version:before.booking_version});
  expect((await rows("select count(*)::int n from notifications"))[0]!.n).toBe(notifications);
});
test.each([undefined,null,"","   "])("omitted or blank company %j preserves CRM value",async value=>{
  const payload=moved(value);if(value===undefined)delete (payload as {responses?:unknown}).responses;
  expect((await deliver(payload)).status).toBe(200);expect((await company()).company_name).toBe("Old Company");
});
test.each([42,[],{wrong:"shape"}])("malformed company %j rejects the whole reschedule without erasing data",async value=>{
  expect((await deliver(moved(value))).status).toBe(400);expect((await current()).booking_uid).toBe("old-booking");expect((await company()).company_name).toBe("Old Company");
});
test("invalid timezone rejects before any write",async()=>{
  expect((await deliver({...moved(),attendees:[{timeZone:"Invalid/Zone"}]})).status).toBe(400);expect((await current()).booking_uid).toBe("old-booking");
});
test("company synchronization requires source timestamp; invalid date never uses server arrival order",async()=>{
  expect((await deliver(moved(),undefined,null)).status).toBe(400);
  expect((await deliver(moved(),undefined,"bad-time")).status).toBe(400);
  expect((await company()).company_name).toBe("Old Company");
});
test("identical replay keeps one set of email jobs and one reschedule alert",async()=>{
  expect((await deliver(moved())).status).toBe(200);const before=await current();
  expect((await deliver(moved())).status).toBe(200);expect((await current()).booking_version).toBe(before.booking_version);
  expect((await rows("select count(*)::int n from booking_email_jobs"))[0]!.n).toBe(1);
  expect((await rows("select count(*)::int n from notifications"))[0]!.n).toBe(1);
  const due=(await rows("select extract(epoch from (due_at-created_at))::int delay from booking_email_jobs"))[0]!;
  expect(due.delay).toBe(18000);
});
test("older same-UID event cannot restore an obsolete company or time",async()=>{
  await deliver(moved());
  await deliver({...moved("Latest"),rescheduleUid:"new-booking"},undefined,new Date(time+2000).toISOString());
  expect((await deliver({...moved("Stale"),rescheduleUid:"new-booking"},undefined,new Date(time+1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Latest");
});
test("conflicting events at the exact same timestamp fail with 409 and no partial change",async()=>{
  await deliver(moved());expect((await deliver(moved("Conflicting"))).status).toBe(409);
  expect((await company()).company_name).toBe("NEW TIME LLC");
});
test("company write failure rolls back meeting, alias, version, notification and job updates; retry succeeds",async()=>{
  await db.exec("create or replace function qa_fail_company() returns trigger language plpgsql as $$begin raise exception 'QA injected company failure';end$$; create trigger qa_fail_company before update on clients for each row execute function qa_fail_company();");
  expect((await deliver(moved())).status).toBe(500);
  expect((await current()).booking_uid).toBe("old-booking");expect((await company()).company_name).toBe("Old Company");
  expect((await rows("select count(*)::int n from calcom_booking_aliases"))[0]!.n).toBe(0);
  expect((await rows("select count(*)::int n from notifications"))[0]!.n).toBe(0);
  expect((await current()).booking_version).toBe(0);
  expect((await rows("select booking_version,status from booking_email_jobs"))[0]).toMatchObject({booking_version:0,status:"pending"});
  await db.exec("drop trigger qa_fail_company on clients");
  expect((await deliver(moved())).status).toBe(200);expect((await company()).company_name).toBe("NEW TIME LLC");
});
test("meeting write failure cannot change the client company",async()=>{
  await db.exec("create or replace function qa_fail_meeting() returns trigger language plpgsql as $$begin raise exception 'QA injected meeting failure';end$$; create trigger qa_fail_meeting before update on meetings for each row execute function qa_fail_meeting();");
  expect((await deliver(moved())).status).toBe(500);expect((await company()).company_name).toBe("Old Company");
});
test("cancel, replay and genuine later reschedule preserve identity and recover the right current link",async()=>{
  await deliver(moved());await deliver({uid:"new-booking"},"BOOKING_CANCELLED",new Date(time+1000).toISOString());
  expect((await current()).status).toBe("cancelled");await deliver(moved());expect((await current()).status).toBe("cancelled");
  const payload={...moved("After Cancellation"),uid:"third-booking",rescheduleUid:"new-booking",startTime:new Date(Date.parse(start)+86400000).toISOString(),endTime:new Date(Date.parse(end)+86400000).toISOString()};
  expect((await deliver(payload,undefined,new Date(time+2000).toISOString())).status).toBe(200);
  expect(await current()).toMatchObject({id,client_id:client,booking_uid:"third-booking",room_id:"same-room",status:"scheduled",cancelled_at:null});
  expect((await company()).company_name).toBe("After Cancellation");
  expect((await deliver({uid:"new-booking"},"BOOKING_CANCELLED",new Date(time+3000).toISOString())).status).toBe(404);
});
test("shared client uses the latest source-time company while bookings retain separate schedules",async()=>{
  await deliver(moved("Latest shared company"),undefined,new Date(time+2000).toISOString());
  await rows("insert into meetings(org_id,client_id,booking_uid,room_id,meeting_type,status,title,starts_at,ends_at) values($1,$2,'other-booking','other-room','client','scheduled','Other QA',$3,$4)",[org,client,start,end]);
  expect((await deliver({...moved("Older shared company"),uid:"other-new",rescheduleUid:"other-booking"},undefined,new Date(time+1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Latest shared company");expect((await rows("select count(*)::int n from meetings"))[0]!.n).toBe(2);
});
test("wrong organization/client link fails without renaming a foreign client",async()=>{
  await rows("update meetings set client_id=$1 where id=$2",[otherClient,id]);
  expect((await deliver(moved())).status).toBe(404);expect((await current()).booking_uid).toBe("old-booking");
  expect((await rows("select company_name from clients where id=$1",[otherClient]))[0]!.company_name).toBe("Foreign Company");
});
test("invalid signature cannot reach SQL changes",async()=>{
  expect((await deliver(moved(),undefined,undefined,"bad-signature")).status).toBe(401);expect((await current()).booking_uid).toBe("old-booking");
});
test.each(["ended","missed","declined"])("a %s meeting cannot be resurrected",async status=>{
  await rows("update meetings set status=$1 where id=$2",[status,id]);
  expect((await deliver(moved())).status).toBe(409);expect((await current()).status).toBe(status);
});
test("delayed creation of superseded UID cannot duplicate a meeting or overwrite the latest company",async()=>{
  await deliver(moved("Latest"));
  expect((await deliver({uid:"old-booking",attendees:[{email:"qa@example.com"}],responses:{company:"Older"}},"BOOKING_CREATED",new Date(time-1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Latest");expect((await rows("select count(*)::int n from meetings"))[0]!.n).toBe(1);
});
test("creation retry recovers a failed atomic request without duplicate booking notifications",async()=>{
  const payload={uid:"created-booking",attendees:[{name:"QA",email:"qa@example.com",timeZone:"UTC"}],responses:{company:"Creation Company"},startTime:start,endTime:end,title:"Created QA"};
  fault.company=true;expect((await deliver(payload,"BOOKING_CREATED")).status).toBe(500);
  fault.company=false;expect((await deliver(payload,"BOOKING_CREATED")).status).toBe(200);
  expect((await company()).company_name).toBe("Creation Company");
  expect((await rows("select count(*)::int n from meetings where booking_uid='created-booking'"))[0]!.n).toBe(1);
  expect((await rows("select count(*)::int n from notifications where title='New client booking'"))[0]!.n).toBe(1);
});
test("migration rerun preserves company and booking records",async()=>{
  await deliver(moved());await db.exec(readFileSync("supabase/migrations/20261019000200_calcom_company_sync.sql","utf8"));
  expect((await company()).company_name).toBe("NEW TIME LLC");expect((await current()).booking_uid).toBe("new-booking");
});

test("overlapping local identical deliveries apply one logical change",async()=>{
  const outcomes=await Promise.all([deliver(moved()),deliver(moved())]);
  expect(outcomes.map(result=>result.status)).toEqual([200,200]);
  expect((await current()).booking_version).toBe(1);
  expect((await rows("select count(*)::int n from notifications"))[0]!.n).toBe(1);
});
test("an older created event for a current booking cannot overwrite its latest company",async()=>{
  await deliver(moved("Latest"));
  expect((await deliver({uid:"new-booking",attendees:[{email:"qa@example.com"}],responses:{company:"Earlier"}},"BOOKING_CREATED",new Date(time-1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Latest");
});
test("service-only functions and alias history are inaccessible to anonymous and authenticated callers",async()=>{
  for(const role of ["anon","authenticated"]) {
    for(const sql of [
      "select apply_calcom_booking_change(null,null,null,null,null,null,null,null,null)",
      "select sync_calcom_booking_company(null,null,null,null)",
      "select * from calcom_booking_aliases",
    ]) {
      await db.exec("begin;set local role "+role);
      try {await expect(db.query(sql)).rejects.toThrow(/permission denied/);}
      finally {await db.exec("rollback");}
    }
  }
});
test("authenticated direct writes cannot forge event ordering metadata",async()=>{
  for(const sql of [
    "update clients set company_booking_event_at=now()+interval '1 year'",
    "update meetings set calcom_last_event_at=now()+interval '1 year'",
    "update meetings set calcom_last_event_hash='forged'",
    "update meetings set company_sync_pending=true",
  ]) {
    await db.exec("begin;set local role authenticated");
    try {await expect(db.query(sql)).rejects.toThrow(/server-managed/);}
    finally {await db.exec("rollback");}
  }
});
test("equivalent shared-client timestamps with conflicting names fail instead of silently choosing one",async()=>{
  await deliver(moved("First"));
  await rows("insert into meetings(org_id,client_id,booking_uid,meeting_type,status,title,starts_at,ends_at) values($1,$2,'second-booking','client','scheduled','Second',$3,$4)",[org,client,start,end]);
  expect((await deliver({...moved("Conflict"),uid:"second-new",rescheduleUid:"second-booking"})).status).toBe(409);
  expect((await company()).company_name).toBe("First");
  expect((await rows("select booking_uid from meetings where title='Second'"))[0]!.booking_uid).toBe("second-booking");
});
test("the refreshed meeting heading renders the synchronized linked company",async()=>{
  const heading=async()=>{
    const m=await current(),c=await company();
    const meeting:Meeting & {clientName:string;clientCompany:string}={
      id:m.id,orgId:m.org_id,title:m.title,roomId:m.room_id,meetingType:"client",hostId:"qa-host",teamId:null,
      status:m.status,startsAt:m.starts_at,endsAt:m.ends_at,startedAt:m.started_at,endedAt:m.ended_at,
      createdAt:m.created_at,lastActivityAt:m.last_activity_at,durationSeconds:m.duration_seconds,
      clientName:c.name,clientCompany:c.company_name,
    };
    const html=renderToStaticMarkup(createElement(ClientMeetingCard,{meeting}));
    return html.match(/<h3[^>]*>(.*?)<\/h3>/s)?.[1];
  };
  expect(await heading()).toBe("Old Company");
  expect((await deliver(moved())).status).toBe(200);
  expect(await heading()).toBe("NEW TIME LLC");
});
test("changed attendee details cannot reassign the reschedule to another client",async()=>{
  expect((await deliver({...moved(),attendees:[{name:"Foreign",email:"other@example.com",timeZone:"Asia/Manila"}]})).status).toBe(200);
  expect((await current()).client_id).toBe(client);
  expect((await company()).company_name).toBe("NEW TIME LLC");
  expect((await rows("select company_name from clients where id=$1",[otherClient]))[0]!.company_name).toBe("Foreign Company");
});
test("legacy created-event replay cannot overwrite a pre-existing CRM company without source metadata",async()=>{
  expect((await deliver({uid:"old-booking",attendees:[{email:"qa@example.com"}],responses:{company:"Outdated"}},"BOOKING_CREATED",new Date(time-1000).toISOString())).status).toBe(200);
  expect((await company()).company_name).toBe("Old Company");
});
test("new-client creation retry completes the linked company without duplicating client or booking",async()=>{
  const payload={uid:"brand-new",attendees:[{name:"Fresh QA",email:"fresh@example.com",timeZone:"UTC"}],responses:{company:"Fresh Company"},startTime:start,endTime:end,title:"Fresh QA"};
  fault.company=true;expect((await deliver(payload,"BOOKING_CREATED")).status).toBe(500);
  fault.company=false;expect((await deliver(payload,"BOOKING_CREATED")).status).toBe(200);
  expect((await deliver(payload,"BOOKING_CREATED")).status).toBe(200);
  const clients=await rows("select * from clients where email='fresh@example.com'");
  expect(clients).toHaveLength(1);expect(clients[0]!.company_name).toBe("Fresh Company");
  const bookings=await rows("select * from meetings where booking_uid='brand-new'");
  expect(bookings).toHaveLength(1);expect(bookings[0]!.client_id).toBe(clients[0]!.id);expect(bookings[0]!.company_sync_pending).toBe(false);
});
