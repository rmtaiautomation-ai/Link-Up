import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createDailyTestDb } from "./daily-shared-fixture";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { dailyProviderFixture } from "./daily-token-fixture";
import { runDailyLifecycleWorker } from "@/lib/daily/lifecycle";
import { reconcileDailyRoom } from "@/lib/daily/rooms";
import { readGuestBooking } from "@/lib/meetings/guest";
import { buildBookingEmail } from "@/lib/booking-email/template";
import { dailyClientMeetingSelected, dailyMemberMeetingSelected } from "@/lib/daily/selection";
import { getGuestConferenceAccess } from "@/lib/meetings/guest-conference";
import type { SupabaseClient } from "@supabase/supabase-js";

const org="a0000000-0000-4000-8000-000000000001", foreign="a0000000-0000-4000-8000-000000000002";
const originalUid="phase7-original-booking", uidB="phase7-rescheduled-booking", uidC="phase7-rescheduled-again";
const domain="qa-phase7.daily.co", secret="test-phase7-webhook-signature";
let db:PGlite;
let provider:ReturnType<typeof dailyProviderFixture>;
const transport=()=>calcomSqlTransport(db);
// Preserve the actual guest reader and current-UID filter; only translate its
// joined PostgREST projection to the local SQL fixture transport.
function store(){return {...transport(),from:(table:string)=>{
  if(table!=="meetings")return transport().from(table);
  const normal=transport().from(table);const originalSelect=normal.select;
  normal.select=(columns:string)=>{
    if(!columns.includes("client:clients"))return originalSelect(columns);
    const filters:Record<string,unknown>={};
    const q={eq:(key:string,value:unknown)=>{filters[key]=value;return q;},maybeSingle:async()=>{
      const result=await db.query<Record<string,any>>(`select m.*,jsonb_build_object('name',c.name,'email',c.email) client
        from meetings m left join clients c on c.id=m.client_id and c.org_id=m.org_id
        where m.booking_uid=$1 and m.meeting_type=$2`,[filters.booking_uid,filters.meeting_type]);
      return {data:result.rows[0]??null,error:null};
    }};return q as unknown as typeof normal;
  };return normal;
}};}
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:secret,CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>store()}));
import { POST } from "@/app/api/webhooks/calcom/route";
import { POST as guestJoin } from "@/app/api/guest/meetings/[bookingUid]/conference/route";
let tick=0;
const start=new Date(Date.now()+48*3600000).toISOString(),end=new Date(Date.now()+49*3600000).toISOString();
const payload=(uid=originalUid)=>({uid,title:"Phase 7 QA",startTime:start,endTime:end,
  attendees:[{name:"QA client",email:"phase7@example.com",timeZone:"Asia/Manila"}],responses:{company:"QA Company"}});
async function deliver(triggerEvent:string,data:Record<string,unknown>,eventAt?:string){
  const body=JSON.stringify({triggerEvent,payload:data,createdAt:eventAt??new Date(Date.now()-60000+(++tick)*1000).toISOString()});
  return POST(new Request("https://app.example/api/webhooks/calcom",{method:"POST",body,headers:{"x-cal-signature-256":createHmac("sha256",secret).update(body).digest("hex")}}));
}
async function create(){const r=await deliver("BOOKING_CREATED",payload());expect(r.status).toBe(200);return (await r.json()).meetingId as string;}
async function current(){return (await db.query<Record<string,any>>("select * from meetings order by created_at limit 1")).rows[0]!;}
async function resources(){return (await db.query<Record<string,any>>("select * from daily_meeting_rooms order by generation")).rows;}
async function drainCooldown(){await db.exec("update daily_meeting_rooms set updated_at=now()-interval '2 minutes',retry_at=null,lease_until=null");}
async function reschedule(uid=uidB,prior=originalUid,offset=24){
  return deliver("BOOKING_RESCHEDULED",{...payload(uid),rescheduleUid:prior,
    startTime:new Date(Date.parse(start)+offset*3600000).toISOString(),endTime:new Date(Date.parse(end)+offset*3600000).toISOString()});
}
beforeAll(async()=>{db=await createDailyTestDb(true);for(const file of ["20261023000100_daily_lifecycle_worker.sql","20261023000200_daily_booking_lifecycle.sql","20261023000300_daily_internal_rollout.sql","20261026000100_daily_client_rollout.sql"]){await db.exec(readFileSync(`supabase/migrations/${file}`,"utf8"));}});
afterAll(async()=>{await db?.close();});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
beforeEach(async()=>{
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  vi.stubEnv("DAILY_API_KEY","test-provider-key");vi.stubEnv("DAILY_DOMAIN",domain);
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID",org);vi.stubEnv("DAILY_BOOKING_POC_UID",originalUid);
  vi.stubEnv("DAILY_BACKEND_ORG_ID","");vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");vi.stubEnv("DAILY_CONFERENCE_PUBLIC_ORIGIN","");
  provider=dailyProviderFixture(domain);vi.stubGlobal("fetch",provider.fetcher);tick=0;
});

function normalRollout(){vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_BOOKING_POC_ORG_ID","");vi.stubEnv("DAILY_BOOKING_POC_UID","");}

test("normal booking rollout aligns webhook, host page, guest page and guarded guest token without per-ID settings",async()=>{
  normalRollout();const id=await create();
  const selected=transport() as unknown as Pick<SupabaseClient,"from">;
  expect(await dailyMemberMeetingSelected(selected,org,id)).toBe(true);
  expect(await dailyClientMeetingSelected(selected,org,id)).toBe(true);
  expect(await getGuestConferenceAccess(originalUid)).toMatchObject({ok:false});
  await db.query("update meetings set status='in_progress',starts_at=now(),ends_at=now()+interval '1 hour' where id=$1",[id]);
  // Represent the admitted meeting's same schedule before provisioning access.
  await db.exec("update daily_meeting_rooms r set source_hash=public.daily_meeting_source_hash(m) from meetings m where m.id=r.meeting_id");
  const access=await getGuestConferenceAccess(originalUid);
  expect(access).toMatchObject({ok:true,jwt:null,dailyEndpoint:`/api/guest/meetings/${originalUid}/conference`});
  const response=await guestJoin(new Request("https://app.example/api/conference",{method:"POST",body:"{}"}),{params:Promise.resolve({bookingUid:originalUid})});
  expect(response.status).toBe(200);expect(provider.tokens.at(-1)).toMatchObject({is_owner:false,permissions:{canSend:["audio","screenVideo"],canAdmin:false}});
});

test("normal client cancellation deletes its assigned room and blocks both guest paths",async()=>{
  normalRollout();await create();expect((await deliver("BOOKING_CANCELLED",{uid:originalUid})).status).toBe(200);
  expect(provider.rooms.size).toBe(0);expect(await getGuestConferenceAccess(originalUid)).toMatchObject({ok:false});
  expect((await guestJoin(new Request("https://app.example/api/conference",{method:"POST"}),{params:Promise.resolve({bookingUid:originalUid})})).status).toBe(404);
});

test("normal reschedule recovers the assigned client generation with no UID allowlist",async()=>{
  normalRollout();const id=await create();expect((await reschedule()).status).toBe(503);await drainCooldown();
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:0,pending:0});
  expect((await current()).id).toBe(id);expect((await resources()).at(-1)).toMatchObject({generation:2,status:"ready"});
  expect(await readGuestBooking(originalUid)).toBeNull();expect((await readGuestBooking(uidB))?.id).toBe(id);
  expect(await dailyClientMeetingSelected(transport() as unknown as Pick<SupabaseClient,"from">,org,id)).toBe(true);
});

test("a canceled booking's duplicate create replay never recreates its room",async()=>{
  normalRollout();await create();await deliver("BOOKING_CANCELLED",{uid:originalUid});
  expect((await deliver("BOOKING_CREATED",payload())).status).toBe(200);expect(provider.rooms.size).toBe(0);
  expect((await resources()).at(-1)).toMatchObject({status:"retired"});
});

test("legacy unassigned client appointment is not migrated by reschedule",async()=>{
  // Created before normal client selection, with no exact/POC selector.
  vi.stubEnv("DAILY_BOOKING_POC_UID","");const id=await create();expect(await resources()).toHaveLength(0);
  normalRollout();expect((await reschedule()).status).toBe(200);expect(provider.rooms.size).toBe(0);
  expect(await dailyMemberMeetingSelected(transport() as unknown as Pick<SupabaseClient,"from">,org,id)).toBe(false);
});

test.each(["anon","authenticated"])("%s cannot discover client cleanup work",async role=>{
  await db.exec(`set role ${role}`);
  try{
    expect((await transport().rpc("list_daily_client_lifecycle_work",{p_org_id:org})).error).toHaveProperty("code","42501");
    expect((await transport().rpc("daily_client_booking_eligible",{p_org_id:org,p_meeting_id:"00000000-0000-4000-8000-000000000000"})).error).toHaveProperty("code","42501");
    await expect(db.query("select * from daily_client_rollout_boundary")).rejects.toHaveProperty("code","42501");
  }
  finally{await db.exec("reset role");}
});

test("a replayed legacy create cannot switch provider; new-booking reservation failures remain eligible",async()=>{
  vi.stubEnv("DAILY_BOOKING_POC_UID","");const id=await create();
  await db.query("update meetings set created_at='2020-01-01T00:00:00Z' where id=$1",[id]);normalRollout();
  expect((await deliver("BOOKING_CREATED",payload())).status).toBe(200);expect(await resources()).toHaveLength(0);
  const before=(await db.query("select * from daily_client_rollout_boundary")).rows;
  await db.exec(readFileSync("supabase/migrations/20261026000100_daily_client_rollout.sql","utf8"));
  expect((await db.query("select * from daily_client_rollout_boundary")).rows).toEqual(before);
  const fresh=await deliver("BOOKING_CREATED",payload("fresh-normal-booking"));expect(fresh.status).toBe(200);
  expect(await resources()).toHaveLength(1);
});

test("normal failed provisioning before a reservation recovers on duplicate delivery",async()=>{
  normalRollout();vi.stubEnv("DAILY_API_KEY","");
  expect((await deliver("BOOKING_CREATED",payload())).status).toBe(503);expect(await resources()).toHaveLength(0);
  vi.stubEnv("DAILY_API_KEY","test-provider-key");
  expect((await deliver("BOOKING_CREATED",payload())).status).toBe(200);expect(await resources()).toHaveLength(1);
  expect((await db.query("select id from meetings")).rows).toHaveLength(1);
});

test("client cleanup discovery excludes other organizations and unassigned appointments and can be reapplied",async()=>{
  normalRollout();const id=await create();
  await db.query("update meetings set status='cancelled' where id=$1",[id]);
  await drainCooldown();
  expect((await transport().rpc("list_daily_client_lifecycle_work",{p_org_id:foreign})).data).toEqual([]);
  expect((await transport().rpc("list_daily_client_lifecycle_work",{p_org_id:org})).data).toEqual([id]);
  const before=await resources();await db.exec(readFileSync("supabase/migrations/20261026000100_daily_client_rollout.sql","utf8"));
  expect(await resources()).toEqual(before);
});

test("cancel automatically deletes the exact room and blocks guest access and fresh credentials",async()=>{
  await create();expect(provider.rooms.size).toBe(1);
  const canceled=await deliver("BOOKING_CANCELLED",{uid:originalUid});expect(canceled.status).toBe(200);
  expect((await canceled.json()).dailyRoom.status).toBe("retired");expect(provider.rooms.size).toBe(0);
  const r=await guestJoin(new Request("https://app.example/api/conference",{method:"POST"}),{params:Promise.resolve({bookingUid:originalUid})});
  expect(r.status).toBe(404);expect(provider.tokens).toHaveLength(0);
  expect((await current()).status).toBe("cancelled");
});
test("reschedule retires old room, keeps client/meeting/Jitsi identity and creates only one replacement after cooldown",async()=>{
  const id=await create(),before=await current(),old=(await resources())[0]!;
  expect((await reschedule()).status).toBe(503); // deletion confirmed; one-minute anti-reuse fence
  expect(provider.rooms.has(old.room_name)).toBe(false);expect((await resources())[0]!.status).toBe("retired");
  expect(await readGuestBooking(originalUid)).toBeNull();expect((await readGuestBooking(uidB))?.id).toBe(id);
  expect(await current()).toMatchObject({id,client_id:before.client_id,room_id:before.room_id,booking_uid:uidB,status:"scheduled"});
  await drainCooldown();expect((await runDailyLifecycleWorker(transport())).pending).toBe(0);
  const saved=await resources();expect(saved).toHaveLength(2);expect(saved[1]).toMatchObject({generation:2,status:"ready"});
  expect(saved[1]!.room_name).not.toBe(old.room_name);expect(provider.rooms.size).toBe(1);
  // Reconciliation/repeated delivery never allocates generation 3.
  expect((await reschedule()).status).toBe(200);expect(await resources()).toHaveLength(2);
  expect((await db.query("select id from clients")).rows).toHaveLength(1);
  expect((await db.query("select id from meetings")).rows).toHaveLength(1);
});
test("original bounded booking selector follows a second UID rotation without selecting another client",async()=>{
  await create();await reschedule();await drainCooldown();await runDailyLifecycleWorker(transport());
  expect((await reschedule(uidC,uidB,48)).status).toBe(503);await drainCooldown();await runDailyLifecycleWorker(transport());
  expect(await readGuestBooking(uidB)).toBeNull();expect((await current()).booking_uid).toBe(uidC);
  expect((await resources()).at(-1)).toMatchObject({generation:3,status:"ready"});expect(provider.rooms.size).toBe(1);
});
test("provider outage on cancel leaves durable work and replay finishes retirement without duplicates",async()=>{
  await create();vi.stubGlobal("fetch",vi.fn(async()=>Response.json({},{status:503})));
  const failed=await deliver("BOOKING_CANCELLED",{uid:originalUid});expect(failed.status).toBe(503);
  expect((await failed.json()).bookingSaved).toBe(true);expect((await current()).status).toBe("cancelled");
  expect((await resources())[0]!.status).toBe("retiring");
  await drainCooldown();vi.stubGlobal("fetch",provider.fetcher);
  expect((await deliver("BOOKING_CANCELLED",{uid:originalUid})).status).toBe(200);expect(provider.rooms.size).toBe(0);
});
test("same-window duplicate keeps the room and company/timezone changes retain appointment identity",async()=>{
  const id=await create();const original=(await resources())[0]!.room_name;
  const r=await deliver("BOOKING_RESCHEDULED",{...payload(),rescheduleUid:originalUid,responses:{company:"Updated Company"}});
  expect(r.status).toBe(200);expect((await current()).id).toBe(id);
  expect((await resources())[0]!.room_name).toBe(original);expect(await resources()).toHaveLength(1);
  expect((await db.query<{company_name:string}>("select company_name from clients")).rows[0]!.company_name).toBe("Updated Company");
});
test("stale reschedule cannot restore a canceled appointment or recreate its provider room",async()=>{
  await create();const old=new Date(Date.now()-100000).toISOString();
  await deliver("BOOKING_CANCELLED",{uid:originalUid});
  const response=await deliver("BOOKING_RESCHEDULED",{...payload(),rescheduleUid:originalUid},old);
  expect(response.status).toBe(200);expect((await response.json()).outcome).toBe("stale");
  expect((await current()).status).toBe("cancelled");expect(provider.rooms.size).toBe(0);
});
test("worker reconciles a committed source change even if the webhook process stopped before Daily",async()=>{
  await create();await db.exec("update meetings set starts_at=starts_at+interval '1 day',ends_at=ends_at+interval '1 day'");
  await db.exec("update daily_meeting_rooms set retry_at=null");
  expect((await runDailyLifecycleWorker(transport())).pending).toBe(1);expect(provider.rooms.size).toBe(0);
  await drainCooldown();expect((await runDailyLifecycleWorker(transport())).pending).toBe(0);expect(provider.rooms.size).toBe(1);
});
test("confirmation/update links target Robots Helper with current UID and preserve five-hour reminder due time",async()=>{
  await create();const first=(await db.query<{due_at:Date;created_at:Date}>("select due_at,created_at from booking_email_jobs where kind='confirmation'")).rows[0]!;
  expect(new Date(first.due_at).getTime()-new Date(first.created_at).getTime()).toBe(5*3600000);
  await reschedule();const m=await current();
  const message=buildBookingEmail({clientName:"QA",title:m.title,startsAt:new Date(m.starts_at).toISOString(),endsAt:new Date(m.ends_at).toISOString(),timezone:m.timezone,bookingUid:m.booking_uid},
    {kind:"updated",siteUrl:"https://app.example",from:"qa@example.com",to:"client@example.com"});
  expect(JSON.stringify(message)).toContain(`https://app.example/guest/meeting/${uidB}`);
  expect(JSON.stringify(message)).not.toContain(domain);expect(JSON.stringify(message)).not.toContain(originalUid);
  const after=(await db.query<{due_at:Date}>("select due_at from booking_email_jobs where kind='confirmation'")).rows[0]!;
  expect(new Date(after.due_at).getTime()).toBe(new Date(first.due_at).getTime());
  await deliver("BOOKING_CANCELLED",{uid:uidB});
  expect((await db.query("select id from booking_email_jobs where status in ('pending','retry')")).rows).toHaveLength(0);
});
test.each(["anon","authenticated"])("%s cannot read lifecycle selectors or UID history",async role=>{
  const id=await create();await db.exec(`set role ${role}`);
  try{for(const [name,args] of [["read_daily_lifecycle_state",{p_org_id:org,p_meeting_id:id,p_booking_selector:null}],["resolve_daily_booking_selection",{p_org_id:org,p_booking_selector:originalUid}]] as const){
    expect((await transport().rpc(name,args)).error).toHaveProperty("code","42501");
  }}finally{await db.exec("reset role");}
});
test("a different booking and foreign organization cannot inherit the POC selection",async()=>{
  const id=await create();expect(await reconcileDailyRoom(transport(),org,id,"unrelated-booking")).toBeNull();
  expect((await transport().rpc("resolve_daily_booking_selection",{p_org_id:foreign,p_booking_selector:originalUid})).data).toEqual([]);
  expect((await deliver("BOOKING_CREATED",payload("ordinary-booking-untargeted"))).status).toBe(200);
  expect(await resources()).toHaveLength(1);expect(provider.rooms.size).toBe(1);
  await db.query("delete from calcom_booking_aliases where meeting_id=$1",[id]);
  await db.query("update meetings set booking_uid=null where id=$1",[id]);
  expect(await reconcileDailyRoom(transport(),org,id,originalUid)).toBeNull();
});
test("worker provisions a selected committed booking if the first delivery stopped before reserving its room",async()=>{
  vi.stubEnv("DAILY_BOOKING_POC_UID","");await create();expect(provider.rooms.size).toBe(0);
  vi.stubEnv("DAILY_BOOKING_POC_UID",originalUid);
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:0,pending:0});
  expect((await resources())[0]).toMatchObject({generation:1,status:"ready"});
});
test("guest admission obtains only the current replacement room token; old UID and canceled UID are denied",async()=>{
  const id=await create();const old=(await resources())[0]!.room_name;
  await reschedule();await drainCooldown();await runDailyLifecycleWorker(transport());
  vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_BACKEND_MEETING_IDS",id);
  const join=(bookingUid:string)=>guestJoin(new Request("https://app.example/api/conference",{method:"POST",body:"{}"}),{params:Promise.resolve({bookingUid})});
  expect((await join(originalUid)).status).toBe(404);
  expect((await join(uidB)).status).toBe(404); // scheduled, not admitted
  await db.query("update meetings set status='in_progress' where id=$1",[id]);
  const joined=await join(uidB);expect(joined.status).toBe(200);
  const body=await joined.json();expect(body.joinReady).toBe(true);
  expect(body.roomUrl).toBe(`https://${domain}/${(await resources())[1]!.room_name}`);
  expect(provider.tokens).toHaveLength(1);expect(provider.tokens[0]!.room_name).not.toBe(old);
  await deliver("BOOKING_CANCELLED",{uid:uidB});expect((await join(uidB)).status).toBe(404);
});
test("concurrent reschedule deliveries converge after cooldown without duplicate generations",async()=>{
  await create();const changes={...payload(uidB),rescheduleUid:originalUid,startTime:new Date(Date.parse(start)+86400000).toISOString(),endTime:new Date(Date.parse(end)+86400000).toISOString()};
  const at=new Date(Date.now()-1000).toISOString();
  const replies=await Promise.all([deliver("BOOKING_RESCHEDULED",changes,at),deliver("BOOKING_RESCHEDULED",changes,at),deliver("BOOKING_RESCHEDULED",changes,at)]);
  expect(replies.every(r=>r.status===503)).toBe(true);expect(provider.rooms.size).toBe(0);
  await drainCooldown();await Promise.all([runDailyLifecycleWorker(transport()),runDailyLifecycleWorker(transport())]);
  expect(await resources()).toHaveLength(2);expect(provider.rooms.size).toBe(1);
});
test("cancellation racing replacement creation cannot publish a ready room and later worker removes the exact failed resource",async()=>{
  await create();await reschedule();await drainCooldown();
  vi.stubGlobal("fetch",async(input:RequestInfo|URL,init?:RequestInit)=>{
    const response=await provider.fetcher(input,init);
    if(init?.method==="POST"&&String(input).endsWith("/rooms"))await db.exec("update meetings set status='cancelled',cancelled_at=now()");
    return response;
  });
  expect((await runDailyLifecycleWorker(transport())).pending).toBe(1);
  expect((await resources()).at(-1)?.status).toBe("failed");
  await drainCooldown();await db.exec("update daily_meeting_rooms set updated_at=now()-interval '2 minutes'");
  vi.stubGlobal("fetch",provider.fetcher);
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);expect(provider.rooms.size).toBe(0);
});
test("migration reapplication keeps all booking and provider identities",async()=>{
  await create();const before=await resources();
  await db.exec(readFileSync("supabase/migrations/20261023000200_daily_booking_lifecycle.sql","utf8"));
  expect(await resources()).toEqual(before);
});
