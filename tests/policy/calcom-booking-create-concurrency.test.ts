import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calcomSqlTransport, createCalcomTestDb } from "./calcom-sql-fixture";
let db: PGlite;
const org = "a0000000-0000-4000-8000-000000000001";
const foreign = "a0000000-0000-4000-8000-000000000002";
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: "local-create-concurrency", CALCOM_ORG_ID: org }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => calcomSqlTransport(db) }));
import { POST } from "@/app/api/webhooks/calcom/route";
const start = "2026-12-01T01:00:00Z", end = "2026-12-01T02:00:00Z";
async function deliver(uid: string, email = "fresh-create@example.com", company: string | null = "QA Concurrent Company") {
  const body = JSON.stringify({ triggerEvent: "BOOKING_CREATED", createdAt: "2026-10-20T00:00:00Z",
    payload: { uid, title: "QA create race", startTime: start, endTime: end,
      attendees: [{ name: "QA", email, timeZone: "Asia/Manila" }], responses: { Company: company } } });
  return POST(new Request("http://localhost/api/webhooks/calcom", { method: "POST", body,
    headers: { "x-cal-signature-256": createHmac("sha256", "local-create-concurrency").update(body).digest("hex") } }));
}
const counts = async () => (await db.query<{ clients: number; meetings: number }>(
  "select (select count(*)::int from clients where org_id=$1) clients,(select count(*)::int from meetings where org_id=$1) meetings", [org])).rows[0];
beforeAll(async () => { db = await createCalcomTestDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("drop trigger if exists qa_atomic_company_failure on clients");
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)", [org, foreign]);
});

test("overlapping identical BOOKING_CREATED deliveries leave one client and one meeting", async () => {
  const results = await Promise.all([deliver("same-booking"), deliver("same-booking")]);
  expect(results.map(result => result.status)).toEqual([200, 200]);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  const linked = await db.query<{ company_name: string }>("select c.company_name from meetings m join clients c on c.id=m.client_id where m.booking_uid='same-booking'");
  expect(linked.rows[0]?.company_name).toBe("QA Concurrent Company");
  expect((await db.query<{ n: number }>("select count(*)::int n from calcom_booking_aliases where booking_uid='same-booking'")).rows[0]?.n).toBe(1);
});

test("simultaneous different bookings for the same normalized email reuse one client", async () => {
  const results = await Promise.all([deliver("booking-one", " Fresh-Create@Example.com "), deliver("booking-two")]);
  expect(results.map(result => result.status)).toEqual([200, 200]);
  expect(await counts()).toEqual({ clients: 1, meetings: 2 });
});

test("the same email in another organization is never linked or renamed", async () => {
  await db.query("insert into clients(org_id,name,email,company_name) values($1,'Foreign','fresh-create@example.com','Foreign unchanged')", [foreign]);
  expect((await deliver("isolated-booking")).status).toBe(200);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  expect((await db.query<{ company_name: string }>("select company_name from clients where org_id=$1", [foreign])).rows[0]?.company_name).toBe("Foreign unchanged");
});

test("company-write failure rolls back the client, meeting and booking email jobs together", async () => {
  await db.exec(`create or replace function qa_atomic_company_failure() returns trigger language plpgsql as $$
    begin raise exception 'QA company write failure'; end $$;
    create trigger qa_atomic_company_failure before update of company_name on clients
    for each row execute function qa_atomic_company_failure()`);
  expect((await deliver("rollback-booking")).status).toBe(500);
  expect(await counts()).toEqual({ clients: 0, meetings: 0 });
  expect((await db.query<{ n: number }>("select count(*)::int n from booking_email_jobs")).rows[0]?.n).toBe(0);
  await db.exec("drop trigger qa_atomic_company_failure on clients");
  expect((await deliver("rollback-booking")).status).toBe(200);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});

test("ambiguous old CRM duplicates fail without silently merging or adding another client", async () => {
  await db.query("insert into clients(org_id,email,name) values($1,'fresh-create@example.com','First'),($1,'FRESH-CREATE@example.com','Second')", [org]);
  expect((await deliver("ambiguous-booking")).status).toBe(409);
  expect(await counts()).toEqual({ clients: 2, meetings: 0 });
});

test("a pending-company replay maps the new nonretryable conflict to HTTP 409 without duplicating history", async () => {
  expect((await deliver("pending-company" )).status).toBe(200);
  await db.exec("update meetings set company_sync_pending=true where booking_uid='pending-company'");
  const before = JSON.stringify((await db.query("select * from meetings")).rows);
  expect((await deliver("pending-company", "fresh-create@example.com", null)).status).toBe(409);
  expect(JSON.stringify((await db.query("select * from meetings")).rows)).toBe(before);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});

const createArgs = [org, "rpc-booking", "rpc@example.com", "RPC QA", "RPC Company", "2026-10-20T00:00:00Z", "RPC QA", start, end, "UTC", "", null, "rh-rpc-qa"];
const createSql = "select create_calcom_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)";
test.each(["anon", "authenticated"])("%s cannot execute the service-only create operation", async role => {
  await db.exec(`set role ${role}`);
  try { await expect(db.query(createSql, createArgs)).rejects.toHaveProperty("code", "42501"); }
  finally { await db.exec("reset role"); }
  expect(await counts()).toEqual({ clients: 0, meetings: 0 });
});

test("a foreign-organization team cannot be attached by the create operation", async () => {
  const team = "b0000000-0000-4000-8000-000000000001";
  await db.query("insert into teams(id,org_id) values($1,$2)", [team, foreign]);
  const args = [...createArgs]; args[11] = team;
  await expect(db.query(createSql, args)).rejects.toHaveProperty("code", "42501");
  expect(await counts()).toEqual({ clients: 0, meetings: 0 });
});

test("reapplying the additive migration preserves the existing linked company and booking", async () => {
  expect((await deliver("rerun-booking")).status).toBe(200);
  await db.exec(readFileSync("supabase/migrations/20261020000100_calcom_atomic_booking_create.sql", "utf8"));
  expect((await deliver("rerun-booking")).status).toBe(200);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});
