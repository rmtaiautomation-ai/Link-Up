import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createCalcomTestDb } from "./calcom-sql-fixture";

const migration = readFileSync("supabase/migrations/20261029000200_baserow_crm_foundation.sql", "utf8");
const org = "a0000000-0000-4000-8000-000000000001", foreign = "a0000000-0000-4000-8000-000000000002";
const admin = "b0000000-0000-4000-8000-000000000001", member = "b0000000-0000-4000-8000-000000000002";
const suspended = "b0000000-0000-4000-8000-000000000003", outsider = "b0000000-0000-4000-8000-000000000004";
const team = "c0000000-0000-4000-8000-000000000001";
const client = "d0000000-0000-4000-8000-000000000001", client2 = "d0000000-0000-4000-8000-000000000002";
const otherClient = "d0000000-0000-4000-8000-000000000003";
const source = "e0000000-0000-4000-8000-000000000001", source2 = "e0000000-0000-4000-8000-000000000002";
const company = "f0000000-0000-4000-8000-000000000001", company2 = "f0000000-0000-4000-8000-000000000002";
let db: PGlite;
beforeAll(async () => {
  db = await createCalcomTestDb();
  await db.exec(`alter table clients add column is_archived boolean not null default false,add column responsible_team_id uuid,add column phone text;
    create table profiles(id uuid primary key);
    create table permission_fixture(user_id uuid,key text);
    create function has_permission(p_org uuid,p_key text) returns boolean language sql stable security definer as $$
      select is_org_member(p_org) and exists(select 1 from permission_fixture where user_id=auth.uid() and key=p_key) $$;
    create table client_activities(id uuid primary key default gen_random_uuid(),client_id uuid,author_id uuid,type text,details jsonb);
    alter table clients enable row level security;
    create policy clients_select_org on clients for select to authenticated using(is_org_member(org_id));`);
  const core = readFileSync("supabase/migrations/20260825000100_enums_and_core_tables.sql", "utf8");
  await db.exec(core.match(/create table public.audit_log \([\s\S]*?\n\);/)![0]);
  await db.exec(readFileSync("supabase/migrations/20261014000100_module12_manual_client_pipeline.sql", "utf8"));
  await db.exec(migration);
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`reset role;select set_config('request.jwt.claim.sub','',false);
    truncate organizations,profiles,permission_fixture,client_activities,teams,team_members,clients,meetings,org_members,notifications cascade;`);
  await db.query("insert into organizations(id) values($1),($2)", [org, foreign]);
  for (const user of [admin, member, suspended, outsider]) await db.query("insert into profiles values($1)", [user]);
  for (const [user, role, status, tenant] of [[admin, "administrator", "active", org], [member, "team_member", "active", org],
    [suspended, "administrator", "suspended", org], [outsider, "administrator", "active", foreign]]) {
    await db.query("insert into org_members(org_id,user_id,role,status) values($1,$2,$3,$4)", [tenant, user, role, status]);
    await db.query("insert into permission_fixture values($1,'teams.manage_clients')", [user]);
  }
  await db.query("insert into teams values($1,$2,null)", [team, org]);
  await db.query("insert into team_members(team_id,user_id) values($1,$2)", [team, member]);
  for (const [id, tenant, email] of [[client, org, "one@example.com"], [client2, org, "two@example.com"], [otherClient, foreign, "foreign@example.com"]]) {
    await db.query("insert into clients(id,org_id,name,email,company_name,responsible_team_id) values($1,$2,'Booker',$3,'Local company',$4)", [id, tenant, email, team]);
  }
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,starts_at) values($1,$2,'https://source.example',263,847,true,'2026-10-01'),($3,$4,'https://source.example',263,847,true,'2026-10-01')", [source, org, source2, foreign]);
  await db.query("insert into crm_company_profiles(id,org_id,source_id,source_row_id,imported_company_name,imported_research_email) values($1,$2,$3,54,'Source company','mixed@example.com'),($4,$2,$3,55,'Second company',null)", [company, org, source, company2]);
});
async function link(id = client, profile = company) {
  return db.query("insert into crm_client_company_links(client_id,org_id,source_id,company_id,match_status,match_method) values($1,$2,$3,$4,'linked','unique_name')", [id, org, source, profile]);
}
async function asUser<T>(uid: string, run: () => Promise<T>) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]); await db.exec("set role authenticated");
  try { return await run(); } finally { await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)"); }
}
async function override(field: string, value: string | null, clear = false, revision = 1) {
  return (await db.query<{ revision: number }>("select set_crm_company_override($1,$2,$3,$4,$5)::int revision", [client, field, value, clear, revision])).rows[0]!.revision;
}
async function snapshot() { return JSON.stringify((await db.query("select (select jsonb_agg(c order by id) from clients c) clients,(select jsonb_agg(m order by id) from meetings m) meetings,(select jsonb_agg(a order by id) from client_activities a) activities")).rows); }
async function job(meetingId: string | null = null, hash = "a".repeat(64), kind = "match", profile: string | null = null) {
  return db.query<{ id: string }>("insert into crm_baserow_jobs(org_id,source_id,client_id,company_id,meeting_id,kind,input_hash,expected_source_revision,expected_link_revision,expected_company_revision) values($1,$2,$3,$4,$5,$6,$7,1,1,$8) returning id", [org, source, client, profile, meetingId, kind, hash, profile ? 1 : null]);
}

test("migration reapplication preserves original rows, guards and source disabled defaults", async () => {
  const before = await snapshot(); const guard = (await db.query("select prosrc from pg_proc where proname='guard_client_update'")).rows;
  await db.exec(migration);
  expect(await snapshot()).toBe(before);
  expect((await db.query("select prosrc from pg_proc where proname='guard_client_update'")).rows).toEqual(guard);
  const row = (await db.query<{ enabled: boolean }>("insert into crm_baserow_sources(org_id,instance_origin,database_id,company_table_id) values($1,'https://unused.example',1,1) returning enabled", [org])).rows[0]!;
  expect(row.enabled).toBe(false);
});
test("same source company is reused across contacts without rewriting contacts, pipeline or history", async () => {
  const before = await snapshot(); await link(); await link(client2);
  expect((await db.query("select distinct company_id from crm_client_company_links")).rows).toHaveLength(1);
  expect(await snapshot()).toBe(before);
  await expect(db.query("insert into crm_company_profiles(org_id,source_id,source_row_id,imported_company_name) values($1,$2,54,'Duplicate')", [org, source])).rejects.toHaveProperty("code", "23505");
});
test("company source row is scoped by tenant and source; foreign links and jobs are rejected", async () => {
  await expect(db.query("insert into crm_company_profiles(org_id,source_id,source_row_id,imported_company_name) values($1,$2,54,'Foreign')", [foreign, source])).rejects.toHaveProperty("code", "23503");
  await expect(link(otherClient)).rejects.toHaveProperty("code", "42501");
  await expect(db.query("update crm_company_profiles set source_row_id=999 where id=$1", [company])).rejects.toHaveProperty("code", "PT409");
});
test("protected, archived and duplicate-email clients cannot be linked even by a service writer", async () => {
  await db.query("update clients set is_archived=true where id=$1", [client]); await expect(link()).rejects.toHaveProperty("code", "PT409");
  await db.query("update clients set is_archived=false where id=$1", [client]);
  await db.query("update crm_baserow_sources set protected_client_ids=array[$1::uuid] where id=$2", [client, source]); await expect(link()).rejects.toHaveProperty("code", "PT409");
  await db.query("update crm_baserow_sources set protected_client_ids='{}' where id=$1", [source]);
  await db.query("update clients set email=' ONE@example.com ' where id=$1", [client2]); await expect(link()).rejects.toHaveProperty("code", "PT409");
  expect((await db.query("select * from crm_client_company_links")).rows).toHaveLength(0);
});
test("existing local company, intentional blank and explicit null overrides survive source refresh", async () => {
  await link();
  expect((await db.query<{ field_overrides: object }>("select field_overrides from crm_client_company_links")).rows[0]!.field_overrides).toEqual({ company_name: "Local company" });
  await asUser(admin, async () => { expect(await override("city", "")).toBe(2); expect(await override("profile_summary", null, false, 2)).toBe(3); });
  await db.query("update crm_company_profiles set imported_company_name='New source',imported_city='New city',profile_summary='New summary' where id=$1", [company]);
  expect((await db.query<{ field_overrides: object }>("select field_overrides from crm_client_company_links")).rows[0]!.field_overrides).toEqual({ company_name: "Local company", city: "", profile_summary: null });
});
test("narrow override is revision checked, atomically audited and does not change another contact", async () => {
  await link(); await link(client2); const before = await snapshot();
  await asUser(admin, async () => { expect(await override("city", "Corrected")).toBe(2); await expect(override("city", "Stale")).rejects.toHaveProperty("code", "PT409"); expect(await override("city", null, true, 2)).toBe(3); });
  expect(await snapshot()).toBe(before);
  expect((await db.query("select metadata from audit_log order by id")).rows).toEqual([{ metadata: { field: "city", cleared: false, linkRevision: 2 } }, { metadata: { field: "city", cleared: true, linkRevision: 3 } }]);
  expect((await db.query<{ field_overrides: object }>("select field_overrides from crm_client_company_links where client_id=$1", [client2])).rows[0]!.field_overrides).toEqual({ company_name: "Local company" });
});
test.each([suspended, outsider])("suspended or foreign member cannot read company data or override it (%s)", async uid => {
  await link(); await asUser(uid, async () => {
    expect((await db.query("select * from crm_company_profiles")).rows).toEqual([]);
    expect((await db.query("select * from crm_client_company_links")).rows).toEqual([]);
    await expect(override("city", "Denied")).rejects.toHaveProperty("code", "42501");
  });
});
test("team management permission remains scoped to assigned active team, and direct DML is denied", async () => {
  await link(); await asUser(member, async () => { expect(await override("city", "Team correction")).toBe(2);
    await expect(db.exec("update crm_company_profiles set imported_city='Forged'")).rejects.toHaveProperty("code", "42501");
    await expect(db.exec("update crm_client_company_links set field_overrides='{}'")).rejects.toHaveProperty("code", "42501");
    for (const table of ["crm_baserow_sources", "crm_baserow_jobs"]) await expect(db.query(`select * from ${table}`)).rejects.toHaveProperty("code", "42501");
  });
  await db.query("update team_members set removed_at=now() where user_id=$1", [member]);
  await asUser(member, async () => { await expect(override("city", "Denied", false, 2)).rejects.toHaveProperty("code", "42501"); });
});
test("anonymous callers cannot read new tables or invoke manual write RPC", async () => {
  await link(); await db.exec("set role anon"); try {
    for (const table of ["crm_baserow_sources", "crm_company_profiles", "crm_client_company_links", "crm_baserow_jobs"]) await expect(db.query(`select * from ${table}`)).rejects.toHaveProperty("code", "42501");
    await expect(override("city", "Denied")).rejects.toHaveProperty("code", "42501");
  } finally { await db.exec("reset role"); }
});
test("same-org unlinked companies remain hidden until linked to an existing client", async () => {
  await link(); await asUser(admin, async () => {
    expect((await db.query<{ id: string }>("select id from crm_company_profiles order by id")).rows.map(row => row.id)).toEqual([company]);
  });
});
test("unrelated fields, structured overrides and oversized strings are rejected without audit entries", async () => {
  await link(); await asUser(admin, async () => { for (const field of ["pipeline_stage", "email", "source_id"]) await expect(override(field, "forged")).rejects.toHaveProperty("code", "22023");
    await expect(override("city", "a".repeat(20001))).rejects.toHaveProperty("code", "22023"); });
  await expect(db.exec("update crm_client_company_links set field_overrides='{\"city\":{\"value\":\"forged\"}}'")).rejects.toHaveProperty("code", "23514");
  expect((await db.query("select * from audit_log")).rows).toEqual([]);
});
test("failed/source-missing refresh status preserves last good imported data and profile", async () => {
  await link(); await db.query("update crm_company_profiles set imported_city='Good city',profile_summary='Good profile',last_synced_at=now(),profile_retrieved_at=now() where id=$1", [company]);
  await db.query("update crm_company_profiles set sync_status='source_missing',sync_error_code='source_row_missing',profile_status='failed',profile_error_code='fetch_timeout' where id=$1", [company]);
  expect((await db.query("select imported_city,profile_summary,last_synced_at is not null last_good from crm_company_profiles where id=$1", [company])).rows[0]).toEqual({ imported_city: "Good city", profile_summary: "Good profile", last_good: true });
  await expect(db.query("update crm_company_profiles set imported_city=null,sync_status='failed' where id=$1", [company])).rejects.toHaveProperty("code", "PT409");
  await expect(db.query("update crm_company_profiles set profile_summary=null,profile_status='unavailable' where id=$1", [company])).rejects.toHaveProperty("code", "PT409");
});
test("job deduplication uses stable meeting ID through UID rotation, and versions produce distinct work", async () => {
  await link(); const meeting = "10000000-0000-4000-8000-000000000001";
  await db.query("insert into meetings(id,org_id,client_id,meeting_type,status,booking_uid,room_id,created_at) values($1,$2,$3,'client','scheduled','original','room',now())", [meeting, org, client]);
  await job(meeting); await db.query("update meetings set booking_uid='rotated' where id=$1", [meeting]);
  await expect(job(meeting)).rejects.toHaveProperty("code", "23505"); await job(meeting, "b".repeat(64));
  expect((await db.query("select * from crm_baserow_jobs")).rows).toHaveLength(2);
});
test("stale, mismatched company and wrong-meeting jobs cannot enter the queue", async () => {
  await link(); await expect(job(null, "a".repeat(64), "refresh", company2)).rejects.toHaveProperty("code", "PT409");
  await db.query("update crm_client_company_links set field_overrides='{}' where client_id=$1", [client]); await expect(job()).rejects.toHaveProperty("code", "PT409");
});
test("job lease shape and safe error-code storage are enforced", async () => {
  await link(); const id = (await job()).rows[0]!.id;
  await expect(db.query("update crm_baserow_jobs set status='processing' where id=$1", [id])).rejects.toHaveProperty("code", "23514");
  await db.query("update crm_baserow_jobs set status='processing',lease_id=gen_random_uuid(),lease_until=now()+interval '45 seconds' where id=$1", [id]);
  await expect(db.query("update crm_baserow_jobs set error_code='Bearer secret value' where id=$1", [id])).rejects.toHaveProperty("code", "23514");
  await expect(db.query("update crm_baserow_jobs set input_hash=$1 where id=$2", ["c".repeat(64), id])).rejects.toHaveProperty("code", "PT409");
});
test("source disable preserves reads and local overrides but refuses new links/jobs", async () => {
  await link(); await db.query("update crm_baserow_sources set enabled=false where id=$1", [source]);
  await expect(link(client2)).rejects.toHaveProperty("code", "PT409"); await expect(job()).rejects.toHaveProperty("code", "PT409");
  await asUser(admin, async () => { expect((await db.query("select * from crm_company_profiles")).rows).toHaveLength(1); expect(await override("city", "Local while off")).toBe(2); });
});
test("audit insertion failure rolls back the manual correction in the same transaction", async () => {
  await link();
  await db.exec(`create function qa_reject_company_audit() returns trigger language plpgsql as $$begin raise exception 'QA audit unavailable';end$$;
    create trigger qa_reject_company_audit before insert on audit_log for each row execute function qa_reject_company_audit()`);
  try { await asUser(admin, async () => { await expect(override("city", "Must roll back")).rejects.toThrow("QA audit unavailable"); }); }
  finally { await db.exec("drop trigger qa_reject_company_audit on audit_log;drop function qa_reject_company_audit()"); }
  expect((await db.query<{ revision: number; field_overrides: object }>("select revision::int,field_overrides from crm_client_company_links")).rows[0]).toEqual({ revision: 1, field_overrides: { company_name: "Local company" } });
});
test("source configuration identity, credentials-in-URL and schema changes without a mapping revision are refused", async () => {
  await expect(db.query("update crm_baserow_sources set instance_origin='https://other.example' where id=$1", [source])).rejects.toHaveProperty("code", "PT409");
  await expect(db.query("update crm_baserow_sources set schema_hash=$1 where id=$2", ["a".repeat(64), source])).rejects.toHaveProperty("code", "PT409");
  await expect(db.query("insert into crm_baserow_sources(org_id,instance_origin,database_id,company_table_id) values($1,'https://user:secret@source.example',1,1)", [org])).rejects.toHaveProperty("code", "23514");
  await db.query("update crm_baserow_sources set mapping_version=2,schema_hash=$1 where id=$2", ["a".repeat(64), source]);
});
test("rollout cutoff and exact meeting/client scope reject historical or unrelated booking work", async () => {
  await link(); const meeting = "10000000-0000-4000-8000-000000000002";
  await db.query("insert into meetings(id,org_id,client_id,meeting_type,status,room_id,created_at) values($1,$2,$3,'client','scheduled','old-room','2026-01-01')", [meeting, org, client]);
  await expect(job(meeting)).rejects.toHaveProperty("code", "PT409");
  await db.query("update meetings set client_id=$1 where id=$2", [client2, meeting]);
  await expect(job(meeting)).rejects.toHaveProperty("code", "42501");
});
test("service role can import separate source data but is still constrained by tenant/source keys", async () => {
  await db.exec("set role service_role"); try {
    await link();
    await db.query("update crm_company_profiles set imported_city='Source city' where id=$1", [company]);
    await expect(db.query("insert into crm_client_company_links(client_id,org_id,source_id) values($1,$2,$3)", [otherClient, org, source])).rejects.toHaveProperty("code", "42501");
    await expect(db.query("delete from crm_company_profiles where id=$1", [company])).rejects.toHaveProperty("code", "42501");
  } finally { await db.exec("reset role"); }
});
