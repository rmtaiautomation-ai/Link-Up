import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createCalcomTestDb } from "./calcom-sql-fixture";

const migration = readFileSync("supabase/migrations/20261029000100_calcom_nonretryable_conflicts.sql", "utf8");
const org = "e0000000-0000-4000-8000-000000000001";
const client = "e0000000-0000-4000-8000-000000000002";
const meeting = "e0000000-0000-4000-8000-000000000003";
const eventAt = "2026-10-29T01:00:00Z";
let db: PGlite;
beforeAll(async () => { db = await createCalcomTestDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("truncate organizations,clients,meetings,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1)", [org]);
  await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'QA','qa@example.com','Original')", [client, org]);
  await db.query("insert into meetings(id,org_id,client_id,booking_uid,room_id,meeting_type,status,title,starts_at,ends_at,timezone) values($1,$2,$3,'qa-booking','qa-room','client','scheduled','QA','2026-11-01T01:00Z','2026-11-01T02:00Z','UTC')", [meeting, org, client]);
});
async function change(event = "BOOKING_CANCELLED", timestamp: string | null = eventAt) {
  return db.query("select public.apply_calcom_booking_change($1,$2,'qa-booking','qa-booking','2026-11-02T01:00Z','2026-11-02T02:00Z',null,$3,'UTC')", [org, event, timestamp]);
}
async function snapshot() {
  return JSON.stringify((await db.query("select (select jsonb_agg(m) from meetings m) meetings,(select jsonb_agg(c) from clients c) clients,(select count(*) from notifications) notices,(select count(*) from booking_email_jobs) jobs,(select count(*) from calcom_booking_aliases) aliases")).rows);
}

test("reproduces the original ended-cancellation SQLSTATE, then removes retry signaling without rewriting history", async () => {
  const old = await createCalcomTestDb({ applyConflictFix: false });
  try {
    await old.query("insert into organizations(id) values($1)", [org]);
    await old.query("insert into clients(id,org_id,name,email) values($1,$2,'QA','qa@example.com')", [client, org]);
    await old.query("insert into meetings(id,org_id,client_id,booking_uid,meeting_type,status,ended_at) values($1,$2,$3,'ended-qa','client','ended',now())", [meeting, org, client]);
    const sql = "select apply_calcom_booking_change($1,'BOOKING_CANCELLED','ended-qa','ended-qa',null,null,null,$2,null)";
    await expect(old.query(sql, [org, eventAt])).rejects.toMatchObject({ code: "40001", message: "Meeting has concluded." });
    const before = JSON.stringify((await old.query("select * from meetings")).rows);
    await old.exec(migration);
    await expect(old.query(sql, [org, eventAt])).rejects.toMatchObject({ code: "PT409", message: "Meeting has concluded." });
    expect(JSON.stringify((await old.query("select * from meetings")).rows)).toBe(before);
  } finally { await old.close(); }
});

test.each(["ended", "declined", "missed"])("%s cancellation and reschedule remain nonretryable conflicts, preserving all data", async status => {
  await db.query("update meetings set status=$1,ended_at=now() where id=$2", [status, meeting]);
  const before = await snapshot();
  for (const event of ["BOOKING_CANCELLED", "BOOKING_RESCHEDULED"]) {
    await expect(change(event)).rejects.toMatchObject({ code: "PT409" });
    expect(await snapshot()).toBe(before);
  }
});

test("same-timestamp conflicting booking events return nonretryable conflict without partial writes", async () => {
  await change("BOOKING_RESCHEDULED");
  const before = await snapshot();
  await expect(change("BOOKING_CANCELLED")).rejects.toMatchObject({ code: "PT409" });
  expect(await snapshot()).toBe(before);
});

test("ordered event missing a timestamp is a nonretryable conflict", async () => {
  await change("BOOKING_RESCHEDULED");
  const before = await snapshot();
  await expect(change("BOOKING_CANCELLED", null)).rejects.toMatchObject({ code: "PT409" });
  expect(await snapshot()).toBe(before);
});

test("company timestamp conflicts do not overwrite manually retained pipeline or company", async () => {
  await db.query("update clients set company_booking_event_at=$1 where id=$2", [eventAt, client]);
  const before = await snapshot();
  await expect(db.query("select sync_calcom_booking_company($1,'qa-booking','Conflicting',$2)", [org, eventAt])).rejects.toMatchObject({ code: "PT409" });
  expect(await snapshot()).toBe(before);
});

test("legacy pending creation without its company payload cannot enter a serialization retry", async () => {
  await db.query("update meetings set company_sync_pending=true where id=$1", [meeting]);
  const before = await snapshot();
  await expect(db.query("select create_calcom_booking($1,'qa-booking','qa@example.com','QA',null,null,'QA',null,null,null,null,null,null)", [org])).rejects.toMatchObject({ code: "PT409" });
  expect(await snapshot()).toBe(before);
});

test("reapplication preserves definitions, owner, service-only grants and security settings", async () => {
  const sql = "select oid,pg_get_functiondef(oid) definition,proowner,prosecdef,proconfig,proacl from pg_proc where pronamespace='public'::regnamespace and proname in ('apply_calcom_booking_change','sync_calcom_booking_company','create_calcom_booking') order by proname";
  const before = (await db.query<{ oid: number; definition: string }>(sql)).rows;
  expect(before).toHaveLength(3);
  for (const fn of before) {
    expect(fn.definition).not.toMatch(/errcode\s*=\s*'40001'/i);
    expect((await db.query("select has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') authenticated,has_function_privilege('service_role',$1,'execute') service", [fn.oid])).rows[0]).toEqual({ anon: false, authenticated: false, service: true });
  }
  await db.exec(migration);
  expect((await db.query(sql)).rows).toEqual(before);
});

test("unexpected conflict-code drift aborts the patch instead of overwriting it", async () => {
  const row = (await db.query<{ definition: string }>("select pg_get_functiondef('sync_calcom_booking_company(uuid,text,text,timestamptz)'::regprocedure) definition")).rows[0]!;
  try {
    await db.exec(row.definition.replace("errcode='PT409'", "errcode='P0001'"));
    await expect(db.exec(migration)).rejects.toMatchObject({ message: expect.stringContaining("Unexpected Cal.com conflict implementation") });
    await db.exec("rollback");
  } finally { await db.exec(row.definition); }
});
