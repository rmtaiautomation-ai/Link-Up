import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { createDailyTestDb } from "./daily-shared-fixture";

const org = "a0000000-0000-4000-8000-000000000001";
const foreign = "a0000000-0000-4000-8000-000000000002";
const uid = "daily-poc-booking";
const domain = "qa-daily.daily.co";
let db: PGlite;
const faults = { complete: false, prepare: false };
const rooms = new Map<string, Record<string, any>>();
const fetchMock = vi.fn<typeof fetch>();
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: "daily-poc-signature", CALCOM_ORG_ID: org }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => calcomSqlTransport(db, name =>
  (faults.complete && name === "finish_daily_meeting_room") || (faults.prepare && name === "claim_daily_meeting_room") ? { code: "XX000" } : null) }));
import { POST } from "@/app/api/webhooks/calcom/route";
import { DailyBookingError, provisionDailyBookingPoc } from "@/lib/daily/booking-poc";

async function deliver(bookingUid = uid, signed = true) {
  const start = new Date(Date.now() + 3_600_000).toISOString();
  const end = new Date(Date.now() + 7_200_000).toISOString();
  const body = JSON.stringify({ triggerEvent: "BOOKING_CREATED", createdAt: "2026-10-22T00:00:00Z",
    payload: { uid: bookingUid, title: "Daily POC", startTime: start, endTime: end,
      attendees: [{ name: "Daily QA", email: "daily-poc@example.com", timeZone: "Asia/Manila" }],
      responses: { company: "Daily QA" } } });
  return POST(new Request("https://localhost/api/webhooks/calcom", { method: "POST", body,
    headers: signed ? { "x-cal-signature-256": createHmac("sha256", "daily-poc-signature").update(body).digest("hex") } : {} }));
}

async function rows() {
  return (await db.query<Record<string, any>>("select * from daily_meeting_rooms")).rows;
}
async function counts() {
  return (await db.query("select (select count(*)::int from clients) clients,(select count(*)::int from meetings) meetings")).rows[0];
}
const migration = () => readFileSync("supabase/migrations/20261022000200_daily_shared_backend.sql", "utf8");

beforeAll(async () => { db = await createDailyTestDb();
  await db.exec(readFileSync("supabase/migrations/20261023000200_daily_booking_lifecycle.sql","utf8")); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)", [org, foreign]);
  vi.stubEnv("DAILY_API_KEY", "qa-secret-must-never-leak");
  vi.stubEnv("DAILY_DOMAIN", domain);
  vi.stubEnv("DAILY_BOOKING_POC_UID", uid);
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID", org);
  faults.complete = false; faults.prepare = false;
  rooms.clear(); fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (init?.method === "POST") {
      const payload = JSON.parse(String(init.body));
      if (rooms.has(payload.name)) return Response.json({ error: "invalid-request-error" }, { status: 400 });
      const room = { id: crypto.randomUUID(), name: payload.name, url: `https://${domain}/${payload.name}`, privacy: payload.privacy, config: payload.properties };
      rooms.set(payload.name, room);
      return Response.json(room);
    }
    const room = rooms.get(url.pathname.split("/").at(-1)!);
    return room ? Response.json(room) : Response.json({ error: "not-found" }, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});

test("signed creation saves one Daily URL against the booking without changing Jitsi identity", async () => {
  const response = await deliver();
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.dailyRoom.status).toBe("ready");
  const saved = (await rows())[0]!;
  expect(saved).toMatchObject({ meeting_id: result.meetingId, org_id: org, status: "ready",
    room_url: `https://${domain}/${result.dailyRoom.roomName}`, error_code: null });
  const meeting = (await db.query<Record<string, any>>("select * from meetings")).rows[0]!;
  expect(meeting.booking_uid).toBe(uid);
  expect(meeting.room_id).toMatch(/^rh-[a-f0-9]{32}$/);
  expect(meeting.room_id).not.toBe(saved.room_name);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
  const payload = JSON.parse(String(post[1]?.body));
  expect(payload).toMatchObject({ privacy: "private", properties: { start_video_off: true, enable_screenshare: false, eject_at_room_exp: false } });
  expect(payload.properties.exp).toBe(Math.floor(Date.parse(meeting.ends_at) / 1000) + 7200);
  expect(String(post[1]?.body)).not.toContain("daily-poc@example.com");
  expect(String(post[1]?.body)).not.toContain("Daily QA");
  expect(JSON.stringify(result)).not.toContain("qa-secret-must-never-leak");
});

test("a duplicate delivery reuses the ready reservation without calling Daily again", async () => {
  await deliver();
  const calls = fetchMock.mock.calls.length;
  expect((await deliver()).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(calls);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  expect(await rows()).toHaveLength(1);
});

test("concurrent delivery converges on one room and requests retries for occupied leases", async () => {
  const responses = await Promise.all([deliver(), deliver(), deliver()]);
  expect(responses.some(r => r.status === 200)).toBe(true);
  expect(responses.every(r => r.status === 200 || r.status === 503)).toBe(true);
  expect(rooms.size).toBe(1);
  expect(await rows()).toHaveLength(1);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});

test("simultaneous different bookings retain separate rooms while reusing one client", async () => {
  await deliver();
  vi.stubEnv("DAILY_BOOKING_POC_UID", "second-booking");
  expect((await deliver("second-booking")).status).toBe(200);
  expect(new Set((await rows()).map(row => row.room_url)).size).toBe(2);
  expect(await counts()).toEqual({ clients: 1, meetings: 2 });
});

test.each(["DAILY_BOOKING_POC_UID", "DAILY_BOOKING_POC_ORG_ID"])("empty %s keeps the legacy workflow and makes no provider calls", async name => {
  vi.stubEnv(name, "");
  expect((await deliver()).status).toBe(200);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(await rows()).toHaveLength(0);
});

test("non-target bookings and a wrong organization make no Daily calls", async () => {
  expect((await deliver("ordinary-booking")).status).toBe(200);
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID", foreign);
  expect((await deliver()).status).toBe(200);
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each(["DAILY_API_KEY", "DAILY_DOMAIN"])("missing %s preserves the appointment and requests retry", async name => {
  vi.stubEnv(name, "");
  const response = await deliver();
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: "configuration", bookingSaved: true });
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each(["https://qa.daily.co", "qa.daily.co/room", "qa.daily.co.evil.example", "qa.daily.co@evil.example"])("invalid domain %s fails before provider requests", async value => {
  vi.stubEnv("DAILY_DOMAIN", value);
  expect((await deliver()).status).toBe(503);
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each([401, 403, 429, 500])("provider status %s is retryable, recorded safely, and doesn't lose the booking", async status => {
  fetchMock.mockResolvedValue(Response.json({ error: "sensitive-provider-body" }, { status }));
  const response = await deliver();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("sensitive-provider-body");
  expect((await rows())[0]?.status).toBe("failed");
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});

test("retry after provider failure finishes the original appointment and sends no duplicate notifications", async () => {
  const admin = "a1000000-0000-4000-8000-000000000001";
  await db.query("insert into org_members(org_id,user_id,role,status) values($1,$2,'primary_admin','active')", [org, admin]);
  const normalFetch = fetchMock.getMockImplementation()!;
  fetchMock.mockResolvedValue(Response.json({}, { status: 500 }));
  expect((await deliver()).status).toBe(503);
  fetchMock.mockImplementation(normalFetch);
  await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second'");
  expect((await deliver()).status).toBe(200);
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
  expect((await rows())[0]?.status).toBe("ready");
  expect((await db.query<{ n: number }>("select count(*)::int n from notifications where kind='client_booking'")).rows[0]?.n).toBe(1);
});

test("lost POST response recovers the same room by name", async () => {
  const normalFetch = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    const response = await normalFetch(input, init);
    if (init?.method === "POST") throw new Error("lost response with secret detail");
    return response;
  });
  expect((await deliver()).status).toBe(200);
  expect(rooms.size).toBe(1);
  expect((await rows())[0]?.status).toBe("ready");
});

test("a timeout before provider creation leaves a recoverable failed reservation", async () => {
  fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
  expect((await deliver()).status).toBe(503);
  expect((await rows())[0]?.error_code).toBe("provider_unavailable");
});

test("save failure after successful Daily creation retries without creating another room", async () => {
  faults.complete = true;
  expect((await deliver()).status).toBe(503);
  expect(rooms.size).toBe(1);
  faults.complete = false;
  await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second'");
  expect((await deliver()).status).toBe(200);
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  expect((await rows())[0]?.status).toBe("ready");
});

test("reservation database failure does not contact Daily or lose the appointment", async () => {
  faults.prepare = true;
  expect((await deliver()).status).toBe(503);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(await counts()).toEqual({ clients: 1, meetings: 1 });
});

test.each(["url", "name", "privacy", "exp"])("invalid provider %s is never saved as a successful room", async field => {
  const normalFetch = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    const response = await normalFetch(input, init);
    if (!response.ok) return response;
    const room = await response.json();
    if (field === "exp") room.config.exp = 1;
    else room[field] = "wrong";
    return Response.json(room);
  });
  const response = await deliver();
  expect(response.status).toBe(503);
  expect((await rows())[0]).toMatchObject({ status: "failed", room_url: null, error_code: "provider_invalid_response" });
});

test("unsigned requests never create appointments or invoke Daily", async () => {
  expect((await deliver(uid, false)).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(await counts()).toEqual({ clients: 0, meetings: 0 });
});

test.each(["cancelled", "ended"])("late BOOKING_CREATED for a %s appointment doesn't create a room", async status => {
  vi.stubEnv("DAILY_BOOKING_POC_UID", "");
  await deliver();
  await db.query("update meetings set status=$1", [status]);
  vi.stubEnv("DAILY_BOOKING_POC_UID", uid);
  const response = await deliver();
  expect(await response.json()).toMatchObject({ success: true, dailyRoom: { status: "retired" } });
  expect(fetchMock).not.toHaveBeenCalled();
});

test("an elapsed appointment doesn't provision a room", async () => {
  vi.stubEnv("DAILY_BOOKING_POC_UID", ""); await deliver();
  await db.exec("update meetings set starts_at=now()-interval '5 hours',ends_at=now()-interval '4 hours'");
  vi.stubEnv("DAILY_BOOKING_POC_UID", uid);
  expect((await deliver()).status).toBe(200);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("foreign organization cannot reserve or complete a room for another org's meeting", async () => {
  await deliver(); const row = (await rows())[0]!;
  const result = await calcomSqlTransport(db).rpc("claim_daily_meeting_room", {
    p_org_id: foreign, p_meeting_id: row.meeting_id, p_domain: domain,
  });
  expect(result.error).toHaveProperty("code", "P0002");
  const saved = await calcomSqlTransport(db).rpc("finish_daily_meeting_room", {
    p_org_id: foreign, p_meeting_id: row.meeting_id, p_generation: 1,
    p_lease_id: crypto.randomUUID(), p_provider_room_id: row.provider_room_id, p_room_url: row.room_url,
  });
  expect(saved.error).toHaveProperty("code", "P0002");
});

test.each(["anon", "authenticated"])("%s cannot read internal leases, write reservations, or execute the service RPCs", async role => {
  await deliver(); const row = (await rows())[0]!;
  await db.exec(`set role ${role}`);
  try {
    await expect(db.query("select * from daily_meeting_rooms")).rejects.toHaveProperty("code", "42501");
    await expect(db.query("update daily_meeting_rooms set status='failed'")).rejects.toHaveProperty("code", "42501");
    const lease = crypto.randomUUID();
    const calls: [string, unknown[]][] = [
      ["claim_daily_meeting_room($1,$2,$3)", [org, row.meeting_id, domain]],
      ["daily_meeting_room_lease_valid($1,$2,$3,$4)", [org, row.meeting_id, 1, lease]],
      ["finish_daily_meeting_room($1,$2,$3,$4,$5,$6)", [org, row.meeting_id, 1, lease, row.provider_room_id, row.room_url]],
      ["fail_daily_meeting_room($1,$2,$3,$4,$5)", [org, row.meeting_id, 1, lease, "database"]],
      ["begin_daily_meeting_room_retirement($1,$2)", [org, row.meeting_id]],
      ["finish_daily_meeting_room_retirement($1,$2,$3,$4,$5)", [org, row.meeting_id, 1, lease, true]],
    ];
    for (const [call, args] of calls) {
      await expect(db.query(`select ${call}`, args)).rejects.toHaveProperty("code", "42501");
    }
  } finally { await db.exec("reset role"); }
});

test("a delayed failure cannot overwrite a successful completion", async () => {
  await deliver(); const row = (await rows())[0]!;
  const response = await calcomSqlTransport(db).rpc("fail_daily_meeting_room", {
    p_org_id: org, p_meeting_id: row.meeting_id, p_generation: 1,
    p_lease_id: crypto.randomUUID(), p_error_code: "provider_unavailable",
  });
  expect(response.data).toBe(false);
  expect((await rows())[0]?.status).toBe("ready");
});

test("cancellation racing provider creation cannot be acknowledged as ready", async () => {
  const normalFetch = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    const response = await normalFetch(input, init);
    if (init?.method === "POST") await db.exec("update meetings set status='cancelled'");
    return response;
  });
  expect((await deliver()).status).toBe(503);
  expect((await rows())[0]?.status).toBe("failed");
  // Provider room identity remains tracked for later cleanup; no link was delivered.
  expect(rooms.size).toBe(1);
});

test("reapplying the migration preserves a ready room", async () => {
  await deliver(); const before = await rows();
  await db.exec(migration());
  expect(await rows()).toEqual(before);
});

test("reconfiguring the domain doesn't silently migrate an existing reservation", async () => {
  await deliver(); vi.stubEnv("DAILY_DOMAIN", "other.daily.co");
  const response = await deliver();
  expect(response.status).toBe(503);
  expect((await rows())[0]?.domain).toBe(domain);
});

test("an incomplete configuration produces a sanitized error type", async () => {
  vi.stubEnv("DAILY_API_KEY", "");
  await expect(provisionDailyBookingPoc(calcomSqlTransport(db), org, crypto.randomUUID(), uid)).rejects.toBeInstanceOf(DailyBookingError);
});
