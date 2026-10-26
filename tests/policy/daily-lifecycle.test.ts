import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, beforeEach, afterEach, expect, test, vi } from "vitest";
import { createDailyTestDb } from "./daily-shared-fixture";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { dailyProviderFixture } from "./daily-token-fixture";
import { ensureDailyRoom, retireDailyRoom } from "@/lib/daily/rooms";
import { closeSelectedDailyMeeting, runDailyLifecycleWorker } from "@/lib/daily/lifecycle";
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => calcomSqlTransport(db) }));

const org = "a0000000-0000-4000-8000-000000000001", foreign = "a0000000-0000-4000-8000-000000000002";
const host = "b0000000-0000-4000-8000-000000000001", domain = "qa-lifecycle.daily.co";
const migration = readFileSync("supabase/migrations/20261023000100_daily_lifecycle_worker.sql", "utf8");
let db: PGlite;
let provider: ReturnType<typeof dailyProviderFixture>;
const transport = () => calcomSqlTransport(db);
beforeAll(async () => { db = await createDailyTestDb(true); await db.exec(migration);
  await db.exec(readFileSync("supabase/migrations/20261023000200_daily_booking_lifecycle.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261023000300_daily_internal_rollout.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261026000100_daily_client_rollout.sql", "utf8")); });
afterAll(async () => { await db?.close(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(async () => {
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)", [org, foreign]);
  vi.stubEnv("DAILY_API_KEY", "test-only"); vi.stubEnv("DAILY_DOMAIN", domain);
  vi.stubEnv("DAILY_BACKEND_ORG_ID", org); vi.stubEnv("DAILY_BACKEND_MEETING_IDS", "");
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID", ""); vi.stubEnv("DAILY_BOOKING_POC_UID", "");
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED", "false");
  provider = dailyProviderFixture(domain); vi.stubGlobal("fetch", provider.fetcher);
});
async function seed(type = "instant") {
  const id = randomUUID();
  await db.query(`insert into meetings(id,org_id,host_id,meeting_type,status,room_id,starts_at,ends_at)
    values($1,$2,$3,$4,'active',$5,now(),now()+interval '1 hour')`, [id,org,host,type,`jitsi-${id}`]);
  await ensureDailyRoom(transport(), org, id);
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS", [process.env.DAILY_BACKEND_MEETING_IDS,id].filter(Boolean).join(","));
  await db.exec("update daily_meeting_rooms set retry_at=null");
  return id;
}
async function end(id: string) { await db.query("update meetings set status='ended',ended_at=now() where id=$1", [id]); }
async function room(id: string) { return (await db.query<{status:string;lease_id:string|null}>("select * from daily_meeting_rooms where meeting_id=$1",[id])).rows[0]!; }

test.each(["instant","team_meeting","call"])("%s ends through the same exact-room cleanup and cannot mint again", async type => {
  const id=await seed(type); await end(id);
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:1,pending:0});
  expect((await room(id)).status).toBe("retired"); expect(provider.rooms.size).toBe(0);
  const claim=await transport().rpc("claim_daily_conference_token",{p_org_id:org,p_meeting_id:id,p_generation:1,p_subject_hash:"a".repeat(64)});
  expect(claim.data).toEqual({outcome:"unavailable"});
  await expect(ensureDailyRoom(transport(),org,id)).rejects.toHaveProperty("code","unavailable");
});
test("active meetings and recent overrun heartbeats are retained; suspension expires under the existing lease", async () => {
  const id=await seed();
  expect((await runDailyLifecycleWorker(transport())).checked).toBe(0);
  await db.query("update meetings set ends_at=now()-interval '3 minutes',last_activity_at=now()-interval '30 seconds' where id=$1",[id]);
  // Simulate elapsed time on the original schedule, not a reschedule event.
  await db.exec("update daily_meeting_rooms r set source_hash=public.daily_meeting_source_hash(m) from meetings m where m.id=r.meeting_id");
  expect((await runDailyLifecycleWorker(transport())).checked).toBe(0);
  await db.query("update meetings set last_activity_at=now()-interval '120 seconds' where id=$1",[id]);
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
  // Cleanup changes provider metadata, never bulk-ends historical app records.
  expect((await db.query<{status:string}>("select status from meetings where id=$1",[id])).rows[0]!.status).toBe("active");
});

test("an admitted client heartbeat preserves an overrun without a connected host, then expires after activity stops",async()=>{
  const id=await seed("client");
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  await db.query("update meetings set status='in_progress',ends_at=now()-interval '3 minutes',last_activity_at=now()-interval '30 seconds' where id=$1",[id]);
  // Represent elapsed time on the original schedule, not a source-changing reschedule.
  await db.exec("update daily_meeting_rooms r set source_hash=public.daily_meeting_source_hash(m) from meetings m where m.id=r.meeting_id");
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:0,retired:0,pending:0});
  expect((await room(id)).status).toBe("ready");expect(provider.rooms.size).toBe(1);
  await db.query("update meetings set last_activity_at=now()-interval '120 seconds' where id=$1",[id]);
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:1,pending:0});
  expect((await db.query<{status:string}>("select status from meetings where id=$1",[id])).rows[0]!.status).toBe("in_progress");
});
test("late heartbeat between discovery and claim keeps a legitimate overrun alive", async () => {
  const id=await seed();
  await db.query("update meetings set ends_at=now()-interval '3 minutes',last_activity_at=null where id=$1",[id]);
  await db.exec("update daily_meeting_rooms r set source_hash=public.daily_meeting_source_hash(m) from meetings m where m.id=r.meeting_id");
  const scan=await transport().rpc("list_daily_lifecycle_work",{p_org_id:org,p_meeting_ids:[id]}); expect(scan.data).toEqual([id]);
  await db.query("update meetings set last_activity_at=now() where id=$1",[id]);
  expect(await retireDailyRoom(transport(),org,id,{onlyUnavailable:true})).toBe(false);
  expect((await room(id)).status).toBe("ready"); expect(provider.rooms.size).toBe(1);
});
test("provider outage leaves a durable retiring row, backoff and eventual retry", async () => {
  const id=await seed(); await end(id);
  vi.stubGlobal("fetch", vi.fn(async()=>Response.json({}, {status:503})));
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:0,pending:1});
  expect((await room(id)).status).toBe("retiring");
  expect((await runDailyLifecycleWorker(transport())).checked).toBe(0);
  await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second'");
  vi.stubGlobal("fetch",provider.fetcher);
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
});
test("lost completion after deletion retries the same absent name without recreation", async () => {
  const id=await seed(); await end(id);
  const faulty=calcomSqlTransport(db,name=>name==="finish_daily_meeting_room_retirement"?{code:"fault"}:null);
  expect((await runDailyLifecycleWorker(faulty)).pending).toBe(1); expect(provider.rooms.size).toBe(0);
  await db.exec("update daily_meeting_rooms set lease_until=now()-interval '1 second',retry_at=null");
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
});
test("in-flight provisioning drains before retirement and an expired lease is recoverable", async () => {
  const id=await seed(); await end(id);
  await db.exec("update daily_meeting_rooms set status='provisioning',lease_id=gen_random_uuid(),lease_until=now()+interval '45 seconds'");
  await expect(retireDailyRoom(transport(),org,id)).rejects.toHaveProperty("code","busy");
  expect((await room(id)).status).toBe("retiring");
  expect((await runDailyLifecycleWorker(transport())).checked).toBe(0);
  await db.exec("update daily_meeting_rooms set lease_until=now()-interval '1 second',retry_at=now()-interval '1 second'");
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
});
test("worker touches only allowlisted org/meetings and caps each batch at three", async () => {
  const ids=[]; for(let i=0;i<5;i++){const id=await seed(); await end(id); ids.push(id);}
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS",ids.slice(0,4).join(","));
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:3,retired:3,pending:0});
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
  expect((await room(ids[4]!)).status).toBe("ready");
  const scan=await transport().rpc("list_daily_lifecycle_work",{p_org_id:foreign,p_meeting_ids:[ids[4]]});expect(scan.data).toEqual([]);
});
test.each(["anon","authenticated"])("%s cannot enumerate or claim cleanup",async role=>{
  const id=await seed();await end(id);await db.exec(`set role ${role}`);
  try {
    for(const name of ["list_daily_lifecycle_work","retire_unavailable_daily_meeting_room"]){
      const args=name==="list_daily_lifecycle_work"?{p_org_id:org,p_meeting_ids:[id]}:{p_org_id:org,p_meeting_id:id};
      expect((await transport().rpc(name,args)).error).toHaveProperty("code","42501");
    }
  }finally{await db.exec("reset role");}
});
test("migration reapplication preserves data and off selectors perform no work",async()=>{
  const id=await seed();await end(id);await db.exec(migration);expect((await room(id)).status).toBe("ready");
  vi.stubEnv("DAILY_BACKEND_ORG_ID","");expect(await runDailyLifecycleWorker(transport())).toEqual({checked:0,retired:0,pending:0});
});
test("authorized End closure reports a provider failure honestly and retries without creating another room",async()=>{
  const id=await seed();await end(id);
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({},{status:503})));
  expect(await closeSelectedDailyMeeting(org,id)).toMatchObject({ok:false,error:expect.stringContaining("closure is still pending")});
  expect((await room(id)).status).toBe("retiring");
  await db.exec("update daily_meeting_rooms set retry_at=null");vi.stubGlobal("fetch",provider.fetcher);
  expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});expect(provider.rooms.size).toBe(0);
  expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});
});
test("unselected End does not call Daily; invalid selectors return a safe failure",async()=>{
  const id=await seed();await end(id);const network=vi.fn(provider.fetcher);vi.stubGlobal("fetch",network);
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});expect(network).not.toHaveBeenCalled();
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","bad-selector");expect(await closeSelectedDailyMeeting(org,id)).toMatchObject({ok:false});
});
test("DELETE success without GET 404 never claims provider closure",async()=>{
  const id=await seed();await end(id);
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({deleted:true})));
  expect(await closeSelectedDailyMeeting(org,id)).toMatchObject({ok:false});expect((await room(id)).status).toBe("retiring");
});
test.each(["cancelled","declined","missed"])("%s state is reconciled without changing call signaling",async status=>{
  const id=await seed("call");await db.query("update meetings set status=$1 where id=$2",[status,id]);
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
});
test("unanswered ringing follows the existing 45-second expiry",async()=>{
  const id=await seed("call");await db.query("update meetings set status='ringing',created_at=now()-interval '44 seconds' where id=$1",[id]);
  expect((await runDailyLifecycleWorker(transport())).checked).toBe(0);
  await db.query("update meetings set created_at=now()-interval '45 seconds' where id=$1",[id]);
  expect((await runDailyLifecycleWorker(transport())).retired).toBe(1);
});
test("two workers share retirement leases and converge on one retired identity",async()=>{
  const id=await seed();await end(id);
  await Promise.all([runDailyLifecycleWorker(transport()),runDailyLifecycleWorker(transport())]);
  expect((await room(id)).status).toBe("retired");expect(provider.rooms.size).toBe(0);
});
test("normal rollout discovers internal cleanup with no meeting allowlist and excludes clients",async()=>{
  const internalIds=[];
  for(const type of ["call","instant","team_meeting"]){const id=await seed(type);await end(id);internalIds.push(id);}
  const client=await seed("client");await end(client);
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:3,retired:3,pending:0});
  expect((await transport().rpc("list_daily_internal_lifecycle_work",{p_org_id:org})).data).not.toContain(client);
  expect(await runDailyLifecycleWorker(transport())).toEqual({checked:1,retired:1,pending:0});
  for(const id of internalIds)expect((await room(id)).status).toBe("retired");
  expect((await room(client)).status).toBe("retired");
  expect((await transport().rpc("list_daily_internal_lifecycle_work",{p_org_id:foreign})).data).toEqual([]);
});
test.each(["anon","authenticated"])("%s cannot discover organization-wide internal lifecycle work",async role=>{
  await db.exec(`set role ${role}`);
  try{expect((await transport().rpc("list_daily_internal_lifecycle_work",{p_org_id:org})).error).toHaveProperty("code","42501");}
  finally{await db.exec("reset role");}
});
