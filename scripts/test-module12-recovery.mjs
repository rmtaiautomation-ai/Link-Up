// Local PostgreSQL rehearsal using captured table/routine metadata, not a hosted DB.
// Out-of-snapshot auth helpers are minimal substitutes; this is not an RLS audit.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { snapshot, snapshotHash, qi, changed, recoverySql, recoveryFile } from "./prepare-module12-recovery.mjs";

const migrations = ["20261019000100_meeting_activity_lifecycle.sql", "20261019000200_calcom_company_sync.sql"];
const org = "10000000-0000-4000-8000-000000000001";
const host = "20000000-0000-4000-8000-000000000001";
const team = "30000000-0000-4000-8000-000000000001";
const customer = "40000000-0000-4000-8000-000000000001";
const meeting = "50000000-0000-4000-8000-000000000001";
const results = [];
async function restoreAcl(db, type, target, acl) {
  await db.exec(`revoke all on ${type} ${target} from public,postgres,anon,authenticated,service_role`);
  if (!acl) throw new Error("Expected explicit captured ACL");
  const grants = (await db.query(`select pg_get_userbyid(grantee) role,grantee,privilege_type,is_grantable from aclexplode($1::aclitem[])`, [acl])).rows;
  for (const grant of grants) await db.exec(`grant ${grant.privilege_type} on ${type} ${target} to ${grant.grantee === 0 ? "public" : qi(grant.role)}${grant.is_grantable ? " with grant option" : ""}`);
}
async function baseline() {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
      create type member_status as enum('active','suspended','removed');
      create table organizations(id uuid primary key); create table profiles(id uuid primary key);
      create table teams(id uuid primary key,org_id uuid,archived_at timestamptz);
      create table org_members(org_id uuid,user_id uuid,status member_status,removed_at timestamptz,role text);
      create table team_members(team_id uuid,user_id uuid,removed_at timestamptz);
      create function is_org_member(uuid) returns boolean language sql as $$select false$$;
      create function current_org_role(uuid) returns text language sql as $$select null::text$$;
      create function can_manage_client_pipeline(uuid) returns boolean language sql as $$select false$$;
      create function can_access_meeting(uuid) returns boolean language sql as $$select false$$;
      create function can_manage_meeting(uuid) returns boolean language sql as $$select false$$;`);
    for (const t of snapshot.tables) await db.exec(`create table public.${qi(t.name)} (${t.columns.map(c => `${qi(c.name)} ${c.type}${c.default == null ? "" : " default " + c.default}${c.notNull ? " not null" : ""}`).join(",")})`);
    const constraints = snapshot.tables.flatMap(t => t.constraints.map(c => ({ ...c, table: t.name })));
    for (const c of [...constraints.filter(c => /^(PRIMARY KEY|UNIQUE)/.test(c.definition)), ...constraints.filter(c => !/^(PRIMARY KEY|UNIQUE)/.test(c.definition))]) {
      await db.exec(`alter table public.${qi(c.table)} add constraint ${qi(c.name)} ${c.definition}`);
    }
    for (const t of snapshot.tables) for (const index of t.indexes) {
      const name = index.match(/INDEX (\w+)/)?.[1];
      if (!(await db.query("select to_regclass($1) found", ["public." + name])).rows[0].found) await db.exec(index);
    }
    // Provides the existing jobs table and associated functions, then installs
    // the actually captured definitions/triggers instead of assuming repo parity.
    await db.exec(readFileSync("supabase/migrations/20261015000100_booking_alerts_and_email_jobs.sql", "utf8"));
    for (const f of snapshot.functions) {
      await db.exec(f.definition);
      await restoreAcl(db, "function", `public.${qi(f.name)}(${f.identityArguments})`, f.acl);
    }
    for (const t of snapshot.tables) {
      for (const g of t.triggers) {
        await db.exec(`drop trigger if exists ${qi(g.name)} on public.${qi(t.name)}; ${g.definition}`);
      }
      await db.exec(`alter table public.${qi(t.name)} ${t.rlsEnabled ? "enable" : "disable"} row level security`);
      await db.exec(`alter table public.${qi(t.name)} ${t.rlsForced ? "force" : "no force"} row level security`);
      for (const p of t.policies) await db.exec(`create policy ${qi(p.policyname)} on public.${qi(t.name)} as ${p.permissive} for ${p.cmd} to ${p.roles.map(qi).join(",")}${p.qual ? " using (" + p.qual + ")" : ""}${p.with_check ? " with check (" + p.with_check + ")" : ""}`);
      await restoreAcl(db, "table", `public.${qi(t.name)}`, t.acl);
    }
    await db.query("insert into organizations values($1)", [org]);
    await db.query("insert into profiles values($1)", [host]);
    await db.query("insert into teams values($1,$2,null)", [team, org]);
    await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'QA client','rh-test-recovery@example.com','Original company')", [customer, org]);
    await db.query(`insert into meetings(id,org_id,title,meeting_type,status,host_id,team_id,starts_at,ends_at)
      values($1,$2,'QA lifecycle recovery','team_meeting','active',$3,$4,now()-interval '2 hours',now()-interval '1 hour')`, [meeting, org, host, team]);
    return db;
  } catch (error) { await db.close(); throw error; }
}
async function apply(db, count) { for (const migration of migrations.slice(0, count)) await db.exec(readFileSync("supabase/migrations/" + migration, "utf8")); }
async function oldMetadata(db) {
  const tables = [];
  for (const t of snapshot.tables) tables.push({ name: t.name,
    triggers: (await db.query("select tgname,pg_get_triggerdef(oid) definition,tgenabled from pg_trigger where tgrelid=to_regclass($1) and not tgisinternal order by tgname", ["public." + t.name])).rows,
    policies: (await db.query("select * from pg_policies where schemaname='public' and tablename=$1 order by policyname", [t.name])).rows,
    indexes: (await db.query("select indexdef from pg_indexes where schemaname='public' and tablename=$1 order by indexname", [t.name])).rows,
    permissions: (await db.query("select relacl::text,relrowsecurity,relforcerowsecurity from pg_class where oid=to_regclass($1)", ["public." + t.name])).rows,
  });
  const functions = [];
  for (const f of snapshot.functions) functions.push((await db.query("select pg_get_functiondef(oid) definition,proacl::text,prosecdef,proconfig from pg_proc where oid=to_regprocedure($1)", [`public.${f.name}(${f.identityArguments})`])).rows[0]);
  return { tables, functions };
}
async function data(db) {
  const rows = {};
  for (const name of ["clients", "meetings", "call_signals", "booking_email_jobs", "calcom_booking_aliases"]) {
    if ((await db.query("select to_regclass($1) found", ["public." + name])).rows[0].found) rows[name] = (await db.query(`select to_jsonb(t) value from public.${qi(name)} t order by to_jsonb(t)::text`)).rows;
  }
  return rows;
}
async function permissions(db) {
  for (const [name, args] of changed.filter(([name]) => name !== "guard_one_active_team_meeting")) {
    const signature = `public.${name}(${args})`;
    if (!(await db.query("select to_regprocedure($1) found", [signature])).rows[0].found) continue;
    for (const role of ["anon", "authenticated", "service_role"]) assert.equal((await db.query("select has_function_privilege($1,$2,'EXECUTE') allowed", [role, signature])).rows[0].allowed, false);
  }
  if ((await db.query("select to_regclass('public.calcom_booking_aliases') found")).rows[0].found) {
    for (const role of ["anon", "authenticated", "service_role"]) assert.equal((await db.query("select has_table_privilege($1,'public.calcom_booking_aliases','SELECT') allowed", [role])).rows[0].allowed, false);
  }
}
async function scenario(name, fn) {
  const db = await baseline();
  try { await fn(db); results.push({ name, passed: true }); }
  catch (error) { results.push({ name, passed: false, errorCode: error?.code ?? error?.name ?? "ERROR" }); }
  finally { await db.close(); }
}
for (const count of [0, 1, 2]) await scenario(`recovery after ${count} committed candidate migrations preserves records/old metadata and is repeatable`, async db => {
  const original = await oldMetadata(db);
  await apply(db, count);
  if (count === 2) {
    await db.query("update clients set company_name='New committed company',company_booking_event_at=now() where id=$1", [customer]);
    await db.query("insert into calcom_booking_aliases values($1,'rh-test-recovery-retained',$2)", [org, meeting]);
    await db.query("update meetings set status='ended',ended_at=now(),last_activity_at=now() where id=$1", [meeting]);
  }
  const before = await data(db);
  await db.exec(recoverySql);
  assert.deepEqual(await data(db), before);
  assert.deepEqual(await oldMetadata(db), original);
  await permissions(db);
  await db.exec(recoverySql);
  assert.deepEqual(await data(db), before);
  assert.deepEqual(await oldMetadata(db), original);
});
await scenario("captured team guard behavior returns; recovery does not claim the old lifecycle bug is fixed", async db => {
  await apply(db, 2); await db.exec(recoverySql);
  await assert.rejects(db.query(`insert into meetings(org_id,title,meeting_type,status,host_id,team_id,starts_at,ends_at)
    values($1,'QA duplicate','team_meeting','active',$2,$3,now(),now()+interval '1 hour')`, [org, host, team]), { code: "23505" });
});
await scenario("forward reapply after recovery restores candidate RPC access and preserves retained history", async db => {
  await apply(db, 2);
  await db.query("insert into calcom_booking_aliases values($1,'rh-test-recovery-forward',$2)", [org, meeting]);
  await db.exec(recoverySql); await apply(db, 2);
  assert.equal((await db.query("select count(*)::int count from calcom_booking_aliases")).rows[0].count, 1);
  assert.equal((await db.query("select has_function_privilege('authenticated','record_meeting_activity(uuid)','EXECUTE') allowed")).rows[0].allowed, true);
  assert.equal((await db.query("select has_function_privilege('service_role','apply_calcom_booking_change(uuid,text,text,text,timestamptz,timestamptz,text,timestamptz,text)','EXECUTE') allowed")).rows[0].allowed, true);
});
await scenario("unrelated deployed routine drift stops recovery before mutations", async db => {
  await apply(db, 2); await db.exec("create or replace function guard_call_signal_identity() returns trigger language plpgsql as $$begin return new; end$$");
  const before = await oldMetadata(db);
  await assert.rejects(db.exec(recoverySql), /Recovery stopped/); await db.exec("rollback");
  assert.deepEqual(await oldMetadata(db), before);
});
await scenario("candidate helper drift stops recovery before mutations", async db => {
  await apply(db, 2); await db.exec("create or replace function record_meeting_activity(p_meeting_id uuid) returns boolean language sql as $$select false$$");
  const before = await oldMetadata(db);
  await assert.rejects(db.exec(recoverySql), /Recovery stopped/); await db.exec("rollback");
  assert.deepEqual(await oldMetadata(db), before);
});
await scenario("non-owner session cannot run recovery", async db => {
  await apply(db, 2); await db.exec("set role service_role");
  await assert.rejects(db.exec(recoverySql), /Recovery stopped/); await db.exec("rollback; reset role");
});
await scenario("helper search-path drift stops recovery before mutations", async db => {
  await apply(db, 2); await db.exec("alter function record_meeting_activity(uuid) set search_path=public");
  const before = await oldMetadata(db);
  await assert.rejects(db.exec(recoverySql), /Recovery stopped/); await db.exec("rollback");
  assert.deepEqual(await oldMetadata(db), before);
});
await scenario("unexpected UID-history table shape stops recovery without removing its data", async db => {
  await apply(db, 2); await db.exec("alter table calcom_booking_aliases add column unexpected_column text");
  await db.query("insert into calcom_booking_aliases(org_id,booking_uid,meeting_id) values($1,'rh-test-drift-history',$2)", [org, meeting]);
  const before = await data(db);
  await assert.rejects(db.exec(recoverySql), /Recovery stopped/); await db.exec("rollback");
  assert.deepEqual(await data(db), before);
});

const result = { recordedAt: new Date().toISOString(), scope: "Local PGlite recovery rehearsal from captured schema metadata; no hosted SQL, deployment, provider test or full regression", snapshotHash,
  recoveryFile, passed: results.filter(r => r.passed).length, failed: results.filter(r => !r.passed).length, skipped: 0, scenarios: results,
  limitations: ["Out-of-snapshot auth/access helpers are substitutes, not an authorization audit", "Schema metadata is not a data backup", "No provider/deployment recovery executed"] };
writeFileSync("output/module12/final-corrections/05-recovery-rehearsal.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
if (result.failed) process.exitCode = 1;
