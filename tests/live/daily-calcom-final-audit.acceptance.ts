import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, onTestFailed, test } from "vitest";
import { admin } from "../policy/fixtures";

// Read-only verification of the completed single QA run, including actual hosted
// records and provider absence. Never creates a booking, room, token or media join.
const dir = process.env.DAILY_VENDOR_STATE_DIR ?? "";
if (!/^test-results\/daily-calcom-vendor-[a-f0-9]{8}$/.test(dir) || process.env.DAILY_VENDOR_AUDIT !== "1") {
  throw new Error("An exact completed QA session and DAILY_VENDOR_AUDIT=1 are required.");
}
const read = (name: string) => JSON.parse(readFileSync(`${dir}/${name}.json`, "utf8"));
const config = read("config"), identity = read("verified-identity"), vendor = read("booking-created-api");
const evidencePath = `output/daily-migration/phase4/vendor-${config.runId}-results.json`;
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
let failed = 0, completed = 0;
beforeEach(() => { onTestFailed(() => { failed++; }); });
beforeAll(() => {
  if (config.orgId !== process.env.CALCOM_ORG_ID || !config.useLiveQaBooking ||
    !config.email.includes(`+daily-phase4-${config.runId}@`) || vendor.response.data.uid !== config.selectedUid ||
    vendor.response.data.metadata.qaRun !== config.runId || vendor.response.data.eventTypeId !== 7287892) {
    throw new Error("Exact owner-authorized QA session mismatch.");
  }
});
async function cal(path: string, version = "2026-02-25") {
  const r = await fetch(`https://api.cal.com/v2${path}`, { headers: { Authorization: `Bearer ${process.env.CALCOM_API_KEY?.trim()}`,
    "cal-api-version": version }, redirect: "error", signal: AbortSignal.timeout(15_000) });
  expect(r.status).toBe(200); return r.json();
}
afterAll(() => {
  writeFileSync(`output/daily-migration/phase4/final-${config.runId}-audit.json`, JSON.stringify({
    status: completed === 5 && failed === 0 ? "PASS IN RECORDED SCOPE" : "FAILED — AUDIT INCOMPLETE",
    checks: { total: 5, passed: completed, failed, skipped: 0 }, scope: "recorded_actual_vendor_delivery_plus_fresh_read_only_hosted_provider_cleanup_checks",
    automaticCreatePassed: evidence.deliveries.some((d: Record<string, unknown>) => d.trigger === "BOOKING_CREATED" && d.origin === "external" && d.status === 200 && d.dailyRoomStatus === "ready"),
    mediaJoins: 0, priorResidentRunnerFailureRetained: "counted legitimate cancellation notifications as duplicate creation notifications",
    finishedAt: new Date().toISOString(),
  }, null, 2) + "\n");
});

test("actual Cal.com signed creation automatically completed the candidate Daily provisioning", () => {
  expect(vendor.http).toBe(201); expect(vendor.response.data.status).toBe("accepted");
  const captured = read("booking-created"), event = JSON.parse(captured.raw);
  expect(event.payload.uid).toBe(config.selectedUid); expect(event.payload.type).toBe(config.eventSlug);
  expect(event.payload.attendees).toHaveLength(1); expect(event.payload.attendees[0].email).toBe(config.email);
  expect(timingSafeEqual(createHmac("sha256", config.secret).update(captured.raw).digest(), Buffer.from(captured.signature, "hex"))).toBe(true);
  const hash = createHash("sha256").update(captured.raw).digest("hex");
  expect(evidence.deliveries.some((d: Record<string, unknown>) => d.trigger === "BOOKING_CREATED" && d.origin === "external" &&
    d.status === 200 && d.dailyRoomStatus === "ready" && d.rawSha256 === hash)).toBe(true);
  expect(evidence.verification.privateAudioOnly).toBe(true); completed++;
});

test("three concurrent captured-event replays preserved one client, meeting, room and original identities", async () => {
  const replays = evidence.deliveries.filter((d: Record<string, unknown>) => d.origin === "local_replay" && d.trigger === "BOOKING_CREATED");
  expect(replays).toHaveLength(3); expect(replays.every((d: Record<string, unknown>) => d.status === 200 && d.dailyRoomStatus === "ready")).toBe(true);
  expect(evidence.replayChecksPassed).toBe(true); expect(evidence.verification).toMatchObject({ clients: 1, meetings: 1, currentRooms: 1 });
  const m = await admin.from("meetings").select("id,client_id,room_id,starts_at,ends_at,timezone").eq("org_id", config.orgId).eq("booking_uid", config.selectedUid);
  expect(m.error).toBeNull(); expect(m.data).toHaveLength(1);
  expect(m.data![0]).toMatchObject({ id: identity.meetingId, client_id: identity.clientId, room_id: identity.legacyRoomId, timezone: "Asia/Manila" });
  expect(Date.parse(m.data![0]!.starts_at)).toBe(Date.parse(vendor.response.data.start));
  expect(Date.parse(m.data![0]!.ends_at)).toBe(Date.parse(vendor.response.data.end));
  const clients = await admin.from("clients").select("id,company_name").eq("org_id", config.orgId).eq("email", config.email);
  expect(clients.error).toBeNull(); expect(clients.data).toHaveLength(1);
  expect(clients.data![0]).toEqual({ id: identity.clientId, company_name: `Robots Helper Daily Phase 4 QA ${config.runId}` }); completed++;
});

test("automatic vendor cancellation updates the app and adds legitimate cancellation notifications", async () => {
  expect(read("booking-cancelled-api").response.data.status).toBe("cancelled");
  expect((await cal(`/bookings/${encodeURIComponent(config.selectedUid)}`)).data.status).toBe("cancelled");
  expect(evidence.deliveries.some((d: Record<string, unknown>) => d.trigger === "BOOKING_CANCELLED" && d.origin === "external" && d.status === 200)).toBe(true);
  const m = await admin.from("meetings").select("status").eq("org_id", config.orgId).eq("id", identity.meetingId).single();
  expect(m.error).toBeNull(); expect(m.data?.status).toBe("cancelled");
  const notifications = await admin.from("notifications").select("title").eq("org_id", config.orgId).eq("related_id", identity.meetingId).eq("kind", "client_booking");
  expect(notifications.error).toBeNull();
  expect(notifications.data!.filter(n => n.title === "New client booking")).toHaveLength(identity.bookingNotifications);
  expect(notifications.data!.filter(n => n.title === "Client meeting cancelled")).toHaveLength(identity.bookingNotifications);
  expect(notifications.data).toHaveLength(identity.bookingNotifications * 2); completed++;
});

test("exact Daily QA resource is absent and the retained canceled appointment has no reminder sends", async () => {
  expect(evidence.qaProviderCleanupConfirmed).toBe(true); expect(evidence.liveQaHistoryRetained).toBe(true);
  expect(identity.roomName).toBe(`rh-daily-${identity.meetingId.replaceAll("-", "")}-1`);
  const r = await fetch(`https://api.daily.co/v1/rooms/${identity.roomName}`, { headers: { Authorization: `Bearer ${process.env.DAILY_API_KEY?.trim()}` },
    redirect: "error", signal: AbortSignal.timeout(10_000) }); expect(r.status).toBe(404);
  const rooms = await admin.from("daily_meeting_rooms").select("meeting_id").eq("org_id", config.orgId).eq("meeting_id", identity.meetingId);
  expect(rooms.error).toBeNull(); expect(rooms.data).toHaveLength(0);
  const jobs = await admin.from("booking_email_jobs").select("status,attempts,provider_id").eq("org_id", config.orgId).eq("meeting_id", identity.meetingId);
  expect(jobs.error).toBeNull(); expect(jobs.data!.length).toBeGreaterThan(0);
  expect(jobs.data!.every(j => j.status === "skipped" && j.attempts === 0 && j.provider_id === null)).toBe(true); completed++;
});

test("temporary webhook is removed, original subscription and event settings are unchanged, receiver is stopped", async () => {
  const account = await cal("/webhooks", "2024-06-14"); expect(account.data).toEqual(read("webhooks-before").data);
  const eventHooks = await cal("/event-types/7287892/webhooks", "2024-06-14"); expect(eventHooks.data).toEqual(read("event-webhooks-before").data);
  const event = await cal("/event-types/7287892", "2024-06-14"); expect(event.data).toEqual(read("event-before").data);
  expect(read("external-cleanup").temporaryWebhookRemoved).toBe(true);
  let reachable = false;
  try { await fetch("http://127.0.0.1:4318/health", { signal: AbortSignal.timeout(2000) }); reachable = true; } catch { /* Closed receiver is required. */ }
  expect(reachable).toBe(false); completed++;
});
