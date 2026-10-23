import { createHash, createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import { afterAll, beforeEach, expect, onTestFailed, test } from "vitest";
import { POST } from "@/app/api/webhooks/calcom/route";
import { DailyApi } from "@/lib/daily/api";
import { retireDailyRoom } from "@/lib/daily/rooms";
import { admin } from "../policy/fixtures";
import { createDailyVendorGate } from "../support/daily-vendor-gate";

// Not a deployment: actual candidate handler, real hosted SQL and Daily HTTP,
// behind a QA-only single-booking gate. No browser UI or media joins are exposed.
const dir = process.env.DAILY_VENDOR_STATE_DIR ?? "test-results/daily-calcom-vendor";
if (!/^test-results\/daily-calcom-vendor(?:-[a-f0-9]{8})?$/.test(dir)) throw new Error("QA state must remain in its ignored session directory.");
const configSchema = z.object({
  orgId: z.uuid(), runId: z.string().regex(/^[a-f0-9]{8}$/), secret: z.string().regex(/^[a-f0-9]{64}$/),
  email: z.email(), eventSlug: z.enum(["daily-phase4-qa", "the-contractor-booking-engine"]), selectedUid: z.string().optional(),
  useExistingQaBooking: z.boolean().optional(),
  useLiveQaBooking: z.boolean().optional(),
});
let config: z.infer<typeof configSchema>;
let server: Server | undefined;
let orgCreated = false;
let existingQaMeetingId: string | undefined;
const smoke = process.env.DAILY_VENDOR_RECEIVER_SMOKE === "1";
const evidence: Record<string, unknown> = { scope: "isolated_candidate_http_hosted_supabase_real_daily_no_media", status: "IN PROGRESS", mediaJoins: 0 };
const deliveries: { trigger: string; status: number; rawSha256: string; origin: "external" | "local_replay"; at: string; dailyRoomStatus?: string }[] = [];
const deliveryOrigin = new AsyncLocalStorage<"external" | "local_replay">();
const inFlight = new Set<Promise<void>>();
beforeEach(() => { onTestFailed(() => {
  evidence.status = "FAILED — RESIDENT ACCEPTANCE ASSERTION";
  if (config) saveEvidence();
}); });
let gate: ReturnType<typeof createDailyVendorGate>;
function saveConfig() {
  writeFileSync(`${dir}/config.next.json`, JSON.stringify(config)); renameSync(`${dir}/config.next.json`, `${dir}/config.json`);
}
function saveEvidence() {
  mkdirSync("output/daily-migration/phase4", { recursive: true });
  const name = dir === "test-results/daily-calcom-vendor" ? "vendor-results" : `vendor-${config.runId}-results`;
  writeFileSync(`output/daily-migration/phase4/${name}.json`, JSON.stringify({ ...evidence, deliveries }, null, 2) + "\n");
}
function checked(error: { code?: string } | null, label: string) {
  if (error) throw new Error(`QA ${label} failed (${error.code ?? "unknown"}).`);
}
async function verify() {
  if (!config.selectedUid) throw new Error("Vendor booking has not been selected.");
  const m = await admin.from("meetings").select("id,client_id,status,room_id,booking_uid,starts_at,ends_at,timezone").eq("org_id", config.orgId).eq("booking_uid", config.selectedUid);
  checked(m.error, "meeting read"); expect(m.data).toHaveLength(1);
  const meeting = m.data![0]!; expect(meeting.booking_uid).toBe(config.selectedUid);
  const c = await admin.from("clients").select("id,email,company_name").eq("org_id", config.orgId).eq("email", config.email);
  checked(c.error, "client read"); expect(c.data).toHaveLength(1); expect(c.data![0]!.id).toBe(meeting.client_id);
  expect(c.data![0]!.email).toBe(config.email);
  const r = await admin.from("daily_meeting_rooms").select("*").eq("org_id", config.orgId).eq("meeting_id", meeting.id);
  checked(r.error, "room read"); expect(r.data).toHaveLength(1);
  const room = r.data![0]!; expect(room.meeting_id).toBe(meeting.id); expect(room.status).toBe("ready");
  expect(room.room_name).not.toBe(meeting.room_id);
  const vendor = JSON.parse(readFileSync(`${dir}/booking-created-api.json`, "utf8")).response.data;
  expect(vendor.uid).toBe(config.selectedUid); expect(vendor.metadata?.qaRun).toBe(config.runId);
  expect(Date.parse(meeting.starts_at)).toBe(Date.parse(vendor.start)); expect(Date.parse(meeting.ends_at)).toBe(Date.parse(vendor.end));
  expect(meeting.timezone).toBe("Asia/Manila"); expect(c.data![0]!.company_name).toBe(`Robots Helper Daily Phase 4 QA ${config.runId}`);
  // Cancellation legitimately adds its own client_booking notifications. Only
  // creation notifications must stay unchanged during booking delivery retries.
  const notifications = await admin.from("notifications").select("id").eq("org_id", config.orgId).eq("related_id", meeting.id)
    .eq("kind", "client_booking").eq("title", "New client booking");
  checked(notifications.error, "QA notification read");
  const snapshot = { meetingId: meeting.id, clientId: meeting.client_id, legacyRoomId: meeting.room_id,
    providerId: room.provider_room_id, roomName: room.room_name, bookingNotifications: notifications.data!.length };
  if (existsSync(`${dir}/verified-identity.json`)) expect(snapshot).toEqual(JSON.parse(readFileSync(`${dir}/verified-identity.json`, "utf8")));
  else writeFileSync(`${dir}/verified-identity.json`, JSON.stringify(snapshot), { flag: "wx" });
  const provider = await new DailyApi().get(room);
  expect(provider?.id).toBe(room.provider_room_id); expect(provider?.privacy).toBe("private");
  expect(provider?.config.permissions.canSend).toEqual(["audio"]); expect(provider?.config.permissions.canAdmin).toBe(false);
  const jobs = await admin.from("booking_email_jobs").select("attempts,provider_id").eq("org_id", config.orgId).eq("meeting_id", meeting.id);
  checked(jobs.error, "email scope read"); expect(jobs.data?.every(j => j.attempts === 0 && !j.provider_id)).toBe(true);
  evidence.verification = { clients: 1, meetings: 1, currentRooms: 1, privateAudioOnly: true, unchangedLegacyRoomIdentity: true,
    providerIdentitySha256: createHash("sha256").update(room.provider_room_id).digest("hex"),
    meetingState: meeting.status, qaEmailAttempts: 0, companyAndTimezoneMatchVendor: true,
    identityAndBookingNotificationCountsStable: true, checkedAt: new Date().toISOString() };
  saveEvidence();
  return meeting;
}

afterAll(async () => {
  if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
  await Promise.allSettled([...inFlight]);
  if (config?.useLiveQaBooking && config.selectedUid && !existingQaMeetingId) {
    const row = await admin.from("meetings").select("id,client_id,title").eq("org_id", config.orgId).eq("booking_uid", config.selectedUid).maybeSingle();
    checked(row.error, "exact live QA cleanup inventory");
    if (row.data) {
      const client = await admin.from("clients").select("email").eq("org_id", config.orgId).eq("id", row.data.client_id).single();
      checked(client.error, "exact live QA cleanup attendee");
      if (client.data?.email !== config.email || !row.data.title?.includes(`Daily Phase 4 QA ${config.runId}`)) throw new Error("Cleanup identity differs from the QA manifest.");
      existingQaMeetingId = row.data.id;
    }
  }
  if (!orgCreated && !existingQaMeetingId) return;
  try {
    if (existingQaMeetingId) {
      // Same-project booking_uid is globally unique. The owner authorized this
      // exact live QA booking; keep its client/history and the whole live org.
      await retireDailyRoom(admin, config.orgId, existingQaMeetingId);
      checked((await admin.from("daily_meeting_rooms").delete().eq("org_id", config.orgId).eq("meeting_id", existingQaMeetingId)).error, "exact provider metadata cleanup");
      const remaining = await admin.from("daily_meeting_rooms").select("meeting_id").eq("org_id", config.orgId).eq("meeting_id", existingQaMeetingId);
      checked(remaining.error, "exact provider cleanup confirmation"); expect(remaining.data).toHaveLength(0);
      evidence.qaProviderCleanupConfirmed = true; evidence.liveQaHistoryRetained = true;
      if (evidence.vendorChecksPassed) evidence.status = "PASS IN RECORDED SCOPE";
      return;
    }
    // Recover exact reservations even if a provider response or later assertion failed.
    const rows = await admin.from("daily_meeting_rooms").select("meeting_id").eq("org_id", config.orgId);
    checked(rows.error, "cleanup inventory");
    for (const row of rows.data ?? []) await retireDailyRoom(admin, config.orgId, row.meeting_id);
    for (const table of ["daily_meeting_rooms", "meetings", "clients", "notifications", "audit_log"]) {
      checked((await admin.from(table).delete().eq("org_id", config.orgId)).error, `${table} cleanup`);
    }
    checked((await admin.from("organizations").delete().eq("id", config.orgId).eq("slug", `rh-test-daily-vendor-${config.runId}`)).error, "org cleanup");
    const remaining = await admin.from("organizations").select("id").eq("id", config.orgId);
    checked(remaining.error, "cleanup confirmation"); expect(remaining.data).toHaveLength(0);
    evidence.qaCleanupConfirmed = true;
    if (evidence.vendorChecksPassed) evidence.status = "PASS IN RECORDED SCOPE";
  } catch (error) { evidence.status = "FAILED — QA CLEANUP INCOMPLETE"; throw error; }
  finally { evidence.receiverStoppedAt = new Date().toISOString(); saveEvidence(); }
});

test("one controlled Cal.com vendor booking persists one hosted private Daily room and replays reuse it", async () => {
  if (process.env.DAILY_VENDOR_ACCEPTANCE !== "1" && !smoke) throw new Error("Explicit DAILY_VENDOR_ACCEPTANCE=1 required.");
  mkdirSync(dir, { recursive: true });
  config = configSchema.parse(JSON.parse(readFileSync(`${dir}/config.json`, "utf8")));
  const originalOrgId = process.env.CALCOM_ORG_ID;
  if (config.useLiveQaBooking) {
    if (config.useExistingQaBooking || config.orgId !== originalOrgId || config.selectedUid ||
      !config.email.includes(`+daily-phase4-${config.runId}@`) || existsSync(`${dir}/booking-created.json`)) throw new Error("A fresh exact live QA selection is required.");
    const clients = await admin.from("clients").select("id").eq("org_id", config.orgId).eq("email", config.email);
    checked(clients.error, "fresh QA attendee check"); expect(clients.data).toHaveLength(0);
    evidence.fixtureScope = "one_owner_authorized_fresh_live_qa_booking";
    evidence.createPathScope = "actual vendor delivery and existing atomic create/duplicate arbitration in the same organization";
  }
  if (config.useExistingQaBooking) {
    if (config.orgId !== originalOrgId || !config.selectedUid || !config.email.includes(`+daily-phase4-${config.runId}@`)) {
      throw new Error("Existing live QA booking selection is not exact.");
    }
    const vendor = JSON.parse(readFileSync(`${dir}/booking-created-api.json`, "utf8")).response.data;
    if (vendor.uid !== config.selectedUid || vendor.eventTypeId !== 7287892 || vendor.metadata?.qaRun !== config.runId ||
      vendor.attendees?.length !== 1 || vendor.attendees[0]?.email !== config.email) throw new Error("Cal.com QA identity verification failed.");
    const meeting = await admin.from("meetings").select("id,client_id,room_id,title,status").eq("org_id", config.orgId).eq("booking_uid", config.selectedUid).single();
    checked(meeting.error, "live QA identity read");
    if (!meeting.data?.title?.includes(`Daily Phase 4 QA ${config.runId}`) || meeting.data.status !== "scheduled") throw new Error("Live QA booking does not match the manifest.");
    const client = await admin.from("clients").select("email").eq("org_id", config.orgId).eq("id", meeting.data.client_id).single();
    checked(client.error, "live QA attendee read"); if (client.data?.email !== config.email) throw new Error("Live QA attendee mismatch.");
    existingQaMeetingId = meeting.data.id;
    writeFileSync(`${dir}/existing-qa-fixture.json`, JSON.stringify({ meetingId: existingQaMeetingId, clientId: meeting.data.client_id, legacyRoomId: meeting.data.room_id }));
    evidence.fixtureScope = "one_owner_authorized_existing_live_qa_booking";
    evidence.createPathScope = "actual vendor redelivery uses the existing atomic duplicate path; provider provisioning is new";
  }
  // A fresh isolated process only; .env.local and the public app are not changed.
  process.env.CALCOM_WEBHOOK_SECRET = config.secret; process.env.CALCOM_ORG_ID = config.orgId;
  process.env.DAILY_BOOKING_POC_ORG_ID = config.orgId; process.env.DAILY_BOOKING_POC_UID = config.selectedUid ?? "";
  process.env.BOOKING_EMAIL_MODE = "off";
  if (!smoke && !config.useExistingQaBooking && !config.useLiveQaBooking) {
    // Fresh-only startup: never adopt, purge or overwrite an existing org.
    const result = await admin.from("organizations").insert({ id: config.orgId, name: `RH_TEST_DAILY_VENDOR_${config.runId}`, slug: `rh-test-daily-vendor-${config.runId}` });
    checked(result.error, "organization creation"); orgCreated = true;
  }
  gate = createDailyVendorGate({ ...config,
    select(uid) { config.selectedUid = uid; saveConfig(); process.env.DAILY_BOOKING_POC_UID = uid; },
    capture(raw, signature, trigger) {
      if (!existsSync(`${dir}/booking-created.json`) && trigger === "BOOKING_CREATED") {
        writeFileSync(`${dir}/booking-created.json`, JSON.stringify({ raw, signature }), { flag: "wx" });
      }
    },
    async dispatch(request) {
      const raw = await request.clone().text(); const result = await POST(request);
      if (JSON.parse(raw).triggerEvent !== "PING") {
        const resultBody = await result.clone().json();
        deliveries.push({ trigger: JSON.parse(raw).triggerEvent, status: result.status,
          rawSha256: createHash("sha256").update(raw).digest("hex"), origin: deliveryOrigin.getStore() ?? "external",
          at: new Date().toISOString(), ...(resultBody.dailyRoom?.status ? { dailyRoomStatus: resultBody.dailyRoom.status } : {}) });
        saveEvidence();
      }
      return result;
    },
  });
  server = createServer((incoming, outgoing) => {
    const task = (async () => {
    try {
      const chunks: Buffer[] = []; let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > 262_144) { outgoing.writeHead(413, { Connection: "close" }).end(); return; }
        chunks.push(Buffer.from(chunk));
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) if (typeof value === "string") headers.set(name, value);
      const method = incoming.method ?? "GET";
      const response = await gate(new Request(`http://127.0.0.1:4318${incoming.url ?? "/"}`, {
        method, headers, ...(method === "GET" || method === "HEAD" ? {} : { body: Buffer.concat(chunks) }),
      }));
      // Return status only; Cal.com doesn't need private room/client identity.
      outgoing.writeHead(response.status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      outgoing.end(JSON.stringify({ received: response.ok }));
    } catch { outgoing.writeHead(503, { "Content-Type": "application/json" }).end('{"received":false}'); }
    })();
    inFlight.add(task); void task.finally(() => inFlight.delete(task));
  });
  server.requestTimeout = 15_000; server.headersTimeout = 10_000; server.maxConnections = 12;
  await new Promise<void>((resolve, reject) => { server!.once("error", reject); server!.listen(4318, "127.0.0.1", resolve); });
  const ping = JSON.stringify({ triggerEvent: "PING" });
  const result = await fetch("http://127.0.0.1:4318/api/webhooks/calcom", { method: "POST", body: ping,
    headers: { "x-cal-signature-256": createHmac("sha256", config.secret).update(ping).digest("hex") } });
  expect(result.status).toBe(200);
  expect((await fetch("http://127.0.0.1:4318/.env.local")).status).toBe(404);
  expect((await fetch("http://127.0.0.1:4318/api/webhooks/calcom", { method: "POST", body: ping })).status).toBe(401);
  if (smoke) return;
  writeFileSync(`${dir}/ready.json`, JSON.stringify({ port: 4318, startedAt: new Date().toISOString(), pid: process.pid }));
  const deadline = Date.now() + 3_600_000;
  while (Date.now() < deadline) {
    if (existsSync(`${dir}/command.json`)) {
      const { action } = JSON.parse(readFileSync(`${dir}/command.json`, "utf8"));
      renameSync(`${dir}/command.json`, `${dir}/command-${randomUUID()}.json`);
      if (action === "verify") await verify();
      else if (action === "replay") {
        const original = JSON.parse(readFileSync(`${dir}/booking-created.json`, "utf8"));
        await deliveryOrigin.run("local_replay", async () => {
          const deliver = () => gate(new Request("http://127.0.0.1/api/webhooks/calcom", { method: "POST", body: original.raw,
            headers: { "x-cal-signature-256": original.signature } }));
          const responses = await Promise.all([deliver(), deliver(), deliver()]);
          expect(responses.every(r => r.status === 200)).toBe(true);
          await verify(); evidence.replayChecksPassed = true; saveEvidence();
        });
      } else if (action === "finish") {
        const meeting = await verify(); expect(meeting.status).toBe("cancelled");
        expect(deliveries.some(d => d.origin === "external" && d.trigger === "BOOKING_CREATED" && d.status === 200 && d.dailyRoomStatus === "ready")).toBe(true);
        expect(deliveries.some(d => d.origin === "external" && d.trigger === "BOOKING_CANCELLED" && d.status === 200)).toBe(true);
        expect(evidence.replayChecksPassed).toBe(true); evidence.vendorChecksPassed = true;
        evidence.status = "VENDOR CHECKS PASSED — CLEANUP PENDING"; saveEvidence(); return;
      } else if (action === "stop") { evidence.status = "STOPPED — VENDOR ACCEPTANCE INCOMPLETE"; saveEvidence(); throw new Error("QA session stopped before vendor acceptance completed."); }
      else throw new Error("Unknown private QA command.");
    }
    await delay(1000);
  }
  evidence.status = "INCOMPLETE — SESSION EXPIRED"; saveEvidence(); throw new Error("Vendor session expired; verify vendor cancellation separately.");
});
