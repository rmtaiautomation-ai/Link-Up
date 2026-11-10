import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, expect, test } from "vitest";
let db: PGlite;
const u = "11111111-1111-4111-8111-111111111111", v = "22222222-2222-4222-8222-222222222222";
const s = "33333333-3333-4333-8333-333333333333", t = "44444444-4444-4444-8444-444444444444";
const m = "55555555-5555-4555-8555-555555555555", c = "66666666-6666-4666-8666-666666666666";
const endpoint = "https://fcm.googleapis.com/fcm/send/qa-device";
beforeAll(async () => {
  db = new PGlite(); await db.waitReady;
  await db.exec(`create role authenticated; create role anon; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create function auth.uid() returns uuid language sql as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select current_setting('request.jwt.claims',true)::jsonb$$;
    create table org_members(org_id uuid,user_id uuid,status text,removed_at timestamptz);
    create table team_members(team_id uuid,user_id uuid,removed_at timestamptz);
    create table meetings(id uuid primary key,org_id uuid,host_id uuid,status text,ended_at timestamptz,team_id uuid);
    create table call_signals(id uuid primary key,meeting_id uuid,caller_id uuid,callee_id uuid,status text,created_at timestamptz);
    insert into auth.users values('${u}'),('${v}');
    insert into auth.sessions values('${s}','${u}',null),('${t}','${v}',null);
    insert into org_members values('${m}','${u}','active',null),('${m}','${v}','active',null);
    insert into meetings values('${m}','${m}','${u}','ringing',null,null);
    insert into call_signals values('${c}','${m}','${u}','${v}','ringing',now());`);
  await db.exec(readFileSync("supabase/migrations/20261110000100_call_push_notifications.sql", "utf8"));
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`delete from call_push_deliveries; delete from call_push_subscriptions;
    insert into auth.sessions values('${s}','${u}',null),('${t}','${v}',null) on conflict(id) do update set not_after=null;
    update org_members set status='active',removed_at=null;update meetings set status='ringing',ended_at=null,team_id=null;
    update call_signals set status='ringing',created_at=now();`);
});
async function asUser(sql: string, user = v, session = t) {
  await db.exec("begin;set local role authenticated;");
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: user, session_id: session })]);
  try { const rows = (await db.query(sql)).rows; await db.exec("commit"); return rows; }
  catch (e) { await db.exec("rollback"); throw e; }
}
const enroll = (ep = endpoint, user = v, session = t) => asUser(`select register_call_push('${ep}','B${"A".repeat(86)}','${"A".repeat(22)}')`, user, session);
const claim = async () => (await db.query(`select * from claim_call_push_targets('${m}','${u}')`)).rows;
test("active session can register and inspect its own subscription", async () => {
  await enroll(); expect(await asUser(`select call_push_registered('${endpoint}') as enabled`)).toEqual([{ enabled: true }]);
});
test("routing secrets cannot be read directly by an ordinary user", async () => {
  await enroll(); await expect(asUser("select * from call_push_subscriptions")).rejects.toThrow(/permission denied/);
});
test("ordinary users cannot enumerate service delivery targets", async () => {
  await expect(asUser(`select * from claim_call_push_targets('${m}','${u}')`)).rejects.toThrow(/permission denied/);
});
test("another account cannot take over an existing endpoint", async () => {
  await enroll(); await expect(enroll(endpoint,u,s)).rejects.toThrow(/Reset device/);
  expect(await asUser(`select call_push_registered('${endpoint}') as enabled`,u,s)).toEqual([{ enabled: false }]);
});
test("revoked session rejects even the same formerly valid JWT identity", async () => {
  await db.exec(`delete from auth.sessions where id='${t}'`); await expect(enroll()).rejects.toThrow(/Active session/);
});
test("removing a session automatically removes its subscriptions", async () => {
  await enroll(); await db.exec(`delete from auth.sessions where id='${t}'`);
  expect((await db.query("select * from call_push_subscriptions")).rows).toEqual([]);
});
test("suspended recipient and expired sessions receive no targets", async () => {
  await enroll(); await db.exec(`update org_members set status='suspended' where user_id='${v}'`); expect(await claim()).toEqual([]);
  await db.exec(`update org_members set status='active';update auth.sessions set not_after=now()-interval '1 second' where id='${t}'`);
  expect(await claim()).toEqual([]);
});
test.each(["status='cancelled'", "created_at=now()-interval '36 seconds'"])("no push for inactive call: %s", async change => {
  await enroll(); await db.exec(`update call_signals set ${change}`); expect(await claim()).toEqual([]);
});
test("ended meeting and removed team membership cannot receive notifications", async () => {
  await enroll(); await db.exec("update meetings set ended_at=now()"); expect(await claim()).toEqual([]);
  await db.exec(`update meetings set ended_at=null,team_id='${s}'`); expect(await claim()).toEqual([]);
});
test("delivery is claimed once per signal/device", async () => {
  await enroll(); expect(await claim()).toHaveLength(1); expect(await claim()).toEqual([]);
});
test("SQL independently rejects unsafe URLs", async () => {
  await expect(enroll("https://127.0.0.1/internal")).rejects.toThrow(/Invalid push/);
});
test("logout cleanup removes only the signed-in account's subscriptions", async () => {
  await enroll(); await enroll(`${endpoint}-other`,u,s); await asUser("select disable_call_push()");
  expect((await db.query("select user_id from call_push_subscriptions")).rows).toEqual([{ user_id: u }]);
});
