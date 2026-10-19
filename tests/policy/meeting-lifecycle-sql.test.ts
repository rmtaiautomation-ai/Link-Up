import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

// Actual PostgreSQL engine and candidate SQL; minimal prerequisite schema/roles.
// This is not a claim that the migration has been deployed to hosted Supabase.
let db: PGlite;
const org = "10000000-0000-4000-8000-000000000001";
const otherOrg = "10000000-0000-4000-8000-000000000002";
const host = "20000000-0000-4000-8000-000000000001";
const member = "20000000-0000-4000-8000-000000000002";
const outsider = "20000000-0000-4000-8000-000000000003";
const foreign = "20000000-0000-4000-8000-000000000004";
const team = "30000000-0000-4000-8000-000000000001";
async function rows(sql: string, args: unknown[] = []) { return (await db.query<Record<string, any>>(sql, args)).rows; }
async function asUser(user: string, sql: string, args: unknown[] = [], role = "authenticated") {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
    const result = await rows(sql, args);
    await db.exec("commit");
    return result;
  } catch (error) { await db.exec("rollback"); throw error; }
}
async function meeting(type = "team_meeting", options: { past?: boolean; fresh?: boolean; status?: string; host?: string } = {}) {
  return (await rows(`insert into meetings(org_id,title,meeting_type,team_id,host_id,status,starts_at,ends_at,last_activity_at,booking_uid)
    values($1,'Disposable lifecycle test',$2,$3,$4,$5,now()-interval '2 hours',
      now()+($6::text || ' minutes')::interval,case when $7 then now()-interval '30 seconds' else null end,gen_random_uuid()::text) returning *`,
  [org, type, type === "team_meeting" ? team : null, options.host ?? host,
    options.status ?? (type === "client" ? "in_progress" : "active"), options.past ? -60 : 60, !!options.fresh]))[0]!;
}
async function signal(id: string, caller = host, callee = member, status = "answered") {
  return rows("insert into call_signals(meeting_id,caller_id,callee_id,status) values($1,$2,$3,$4) returning *", [id,caller,callee,status]);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
    create table org_members(org_id uuid,user_id uuid,role text,status text,removed_at timestamptz);
    create table team_members(team_id uuid,user_id uuid,removed_at timestamptz);
    create table teams(id uuid,org_id uuid,archived_at timestamptz);
    create table meetings(id uuid primary key default gen_random_uuid(),org_id uuid,title text,
      meeting_type text,team_id uuid,host_id uuid,status text,starts_at timestamptz,ends_at timestamptz,
      started_at timestamptz,ended_at timestamptz,created_at timestamptz default now(),room_id text,booking_uid text unique);
    create table call_signals(id uuid primary key default gen_random_uuid(),meeting_id uuid references meetings(id) on delete cascade,
      caller_id uuid,callee_id uuid,status text,responded_at timestamptz);
    create function is_org_member(p_org uuid) returns boolean language sql stable security definer as $$
      select exists(select 1 from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null) $$;
    create function current_org_role(p_org uuid) returns text language sql stable security definer as $$
      select role from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null limit 1 $$;
    grant select,insert,update on meetings to authenticated;
  `);
  // Keep the existing identity/terminal-state guard in the local prerequisite.
  const hardening = readFileSync("supabase/migrations/20261012000100_module12_security_hardening.sql", "utf8");
  await db.exec(hardening.slice(hardening.indexOf("create or replace function public.guard_meeting_identity()"),
    hardening.indexOf("-- These are implementation helpers")));
  await db.exec(readFileSync("supabase/migrations/20261019000100_meeting_activity_lifecycle.sql", "utf8"));
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("truncate call_signals, meetings, org_members, team_members, teams cascade");
  await db.query("insert into org_members values($1,$2,'team_leader','active',null),($1,$3,'team_member','active',null),($1,$4,'team_member','active',null),($5,$6,'team_member','active',null)",
    [org,host,member,outsider,otherOrg,foreign]);
  await db.query("insert into teams values($1,$2,null);",[team,org]);
  await db.query("insert into team_members values($1,$2,null),($1,$3,null)",[team,host,member]);
});

test("joined authorized member renews with database time, not a supplied timestamp", async () => {
  const m = await meeting();
  expect((await asUser(member,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(true);
  expect((await rows("select last_activity_at is not null renewed from meetings where id=$1",[m.id]))[0]!.renewed).toBe(true);
});
test.each([outsider,foreign])( "unauthorized user %s cannot renew a private team room", async user => {
  const m = await meeting();
  expect((await asUser(user,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
  expect((await rows("select last_activity_at from meetings where id=$1",[m.id]))[0]!.last_activity_at).toBeNull();
});
test("suspended and removed members cannot renew", async () => {
  const m = await meeting();
  await rows("update org_members set status='suspended' where user_id=$1",[member]);
  expect((await asUser(member,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
  await rows("update org_members set status='active',removed_at=now() where user_id=$1",[member]);
  expect((await asUser(member,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
});
test("a null host does not grant an unrelated member access through SQL null semantics", async () => {
  const m = await meeting("client");
  await rows("update meetings set host_id=null,team_id=null where id=$1",[m.id]);
  expect((await asUser(outsider,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
});
test("expired abandoned room cannot be resurrected by a late heartbeat", async () => {
  const m = await meeting("team_meeting",{past:true});
  expect((await asUser(host,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
});
test("a legitimately overrunning room retains its lease", async () => {
  const m = await meeting("team_meeting",{past:true,fresh:true});
  expect((await asUser(member,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(true);
});
test.each(["ended","cancelled","declined","missed"])("%s cannot renew or resurrect", async status => {
  const m = await meeting("client",{status});
  expect((await asUser(host,"select record_meeting_activity($1) ok",[m.id]))[0]!.ok).toBe(false);
});
test("authenticated direct timestamp writes and inserts are denied", async () => {
  const m = await meeting();
  await expect(asUser(host,"update meetings set last_activity_at=now()+interval '1 year' where id=$1",[m.id])).rejects.toThrow(/authorized RPC/);
  await expect(asUser(host,"insert into meetings(last_activity_at) values(now())")).rejects.toThrow(/authorized RPC/);
});
test("guest renewal requires service role plus an admitted, unexpired booking", async () => {
  const m = await meeting("client");
  await expect(asUser(host,"select record_guest_meeting_activity($1)",[m.booking_uid])).rejects.toThrow(/permission denied/);
  expect((await asUser("","select record_guest_meeting_activity($1) ok",[m.booking_uid],"service_role"))[0]!.ok).toBe(true);
  await rows("update meetings set status='waiting',last_activity_at=null where id=$1",[m.id]);
  expect((await asUser("","select record_guest_meeting_activity($1) ok",[m.booking_uid],"service_role"))[0]!.ok).toBe(false);
});
test("duplicate active team start is rejected", async () => {
  await meeting();
  await expect(meeting()).rejects.toThrow(/already active/);
  expect((await rows("select count(*)::int n from meetings where status='active'"))[0]!.n).toBe(1);
});
test("stale team room is reconciled only when starting its replacement", async () => {
  const old = await meeting("team_meeting",{past:true});
  const next = await meeting();
  expect(next.id).not.toBe(old.id);
  expect((await rows("select status,ended_at from meetings where id=$1",[old.id]))[0]).toMatchObject({status:"ended"});
  expect((await rows("select ended_at is not null ended from meetings where id=$1",[old.id]))[0]!.ended).toBe(true);
});
test("fresh overrun prevents a second team room", async () => {
  await meeting("team_meeting",{past:true,fresh:true});
  await expect(meeting()).rejects.toThrow(/already active/);
});
test("instant meeting duplicate protection is per host, not per organization", async () => {
  await meeting("instant");
  await expect(meeting("instant")).rejects.toThrow(/already active/);
  expect(await meeting("instant",{host:member})).toBeTruthy();
});
test("answered direct call blocks duplicate calls in both directions", async () => {
  const first = await meeting("call"); await signal(first.id);
  const second = await meeting("call");
  await expect(signal(second.id)).rejects.toThrow(/already active/);
  await expect(signal(second.id,member,host)).rejects.toThrow(/already active/);
});
test("expired direct call is released, but a fresh overrun blocks duplicates", async () => {
  const old = await meeting("call",{past:true}); await signal(old.id);
  const next = await meeting("call",{past:true,fresh:true}); await signal(next.id);
  expect((await rows("select status from meetings where id=$1",[old.id]))[0]!.status).toBe("ended");
  const duplicate = await meeting("call");
  await expect(signal(duplicate.id)).rejects.toThrow(/already active/);
});
test("anonymous callers cannot invoke either activity API", async () => {
  const m = await meeting();
  await expect(asUser("","select record_meeting_activity($1)",[m.id],"anon")).rejects.toThrow(/permission denied/);
  await expect(asUser("","select record_guest_meeting_activity($1)",[m.booking_uid],"anon")).rejects.toThrow(/permission denied/);
});

test("late answered signals cannot reopen an ended direct call", async () => {
  const m = await meeting("call",{status:"ended"});
  await expect(signal(m.id)).rejects.toThrow(/already ended/);
});

test("repeat migration application preserves data and does not bulk-end rooms", async () => {
  const m = await meeting("team_meeting",{past:true});
  await db.exec(readFileSync("supabase/migrations/20261019000100_meeting_activity_lifecycle.sql", "utf8"));
  expect((await rows("select status,ended_at from meetings where id=$1",[m.id]))[0]).toMatchObject({status:"active",ended_at:null});
});
