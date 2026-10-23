import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { calcomSqlTransport } from "../policy/calcom-sql-fixture";
import { createDailyTestDb } from "../policy/daily-shared-fixture";
import { refreshDailyRoom, retireDailyRoom } from "@/lib/daily/rooms";

// Runs the real webhook handler + candidate SQL locally, with real Daily HTTP.
// Does NOT sign into conferences, consume call minutes, contact Cal.com, send
// emails, change the hosted Supabase schema, or deploy application code.
const org = "d0000000-0000-4000-8000-000000000001";
const bookingUid = `rh-test-daily-${randomUUID()}`;
const evidence: Record<string, unknown> = { scope: "local_signed_webhook_local_sql_real_daily_api", checksPassed: false };
let db: PGlite | undefined;
let roomName: string | undefined;
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: "local-daily-acceptance", CALCOM_ORG_ID: org }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => calcomSqlTransport(db!) }));
import { POST } from "@/app/api/webhooks/calcom/route";

beforeAll(async () => {
  if (process.env.DAILY_POC_LIVE_ACCEPTANCE !== "1") throw new Error("Set DAILY_POC_LIVE_ACCEPTANCE=1 to run this explicit provider check.");
  if (!process.env.DAILY_API_KEY?.trim() || !process.env.DAILY_DOMAIN?.trim()) throw new Error("Configure DAILY_API_KEY and DAILY_DOMAIN locally first.");
  vi.stubEnv("DAILY_BOOKING_POC_UID", bookingUid);
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID", org);
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    const response = await realFetch(...args);
    if (response.ok && args[1]?.method !== "DELETE") {
      const raw = await response.clone().json();
      if (raw.config) evidence.observedPolicy = { privacy: raw.privacy,
        expType: typeof raw.config.exp, start_video_off: raw.config.start_video_off,
        start_audio_off: raw.config.start_audio_off, enable_screenshare: raw.config.enable_screenshare,
        permissions: raw.config.permissions };
    }
    return response;
  });
  db = await createDailyTestDb();
  await db.query("insert into organizations(id) values($1)", [org]);
});

async function providerRequest(method: string) {
  return fetch(`https://api.daily.co/v1/rooms/${roomName}`, {
    method, headers: { Authorization: `Bearer ${process.env.DAILY_API_KEY?.trim()}` },
    redirect: "error", signal: AbortSignal.timeout(8_000),
  });
}

afterAll(async () => {
  try {
    // Recover the deterministic reservation even if creation/save assertions failed.
    if (db) {
      const rows = await db.query<{ room_name: string }>("select room_name from daily_meeting_rooms");
      roomName = rows.rows[0]?.room_name;
    }
    if (roomName) {
      if (!/^rh-daily-[a-f0-9]{32}-1$/.test(roomName)) throw new Error("Unexpected cleanup identity; stopped.");
      const deletion = await providerRequest("DELETE");
      evidence.cleanupDeleteStatus = deletion.status;
      if (!deletion.ok && deletion.status !== 404) throw new Error(`Daily QA cleanup failed (HTTP ${deletion.status}).`);
      const after = await providerRequest("GET");
      evidence.cleanupReadStatus = after.status;
      expect(after.status).toBe(404);
      evidence.cleanupConfirmed = true;
      evidence.roomNameSha256 = createHash("sha256").update(roomName).digest("hex");
    }
  } finally {
    await db?.close();
    evidence.finishedAt = new Date().toISOString();
    mkdirSync("output/daily-migration/phase2", { recursive: true });
    writeFileSync("output/daily-migration/phase2/live-provider-results.json", JSON.stringify(evidence, null, 2) + "\n");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

test("controlled booking creates a private audio-permission room; replay, update and retirement use that same identity", async () => {
  const start = new Date(Date.now() + 3_600_000).toISOString();
  const end = new Date(Date.now() + 7_200_000).toISOString();
  const body = JSON.stringify({ triggerEvent: "BOOKING_CREATED", createdAt: new Date().toISOString(),
    payload: { uid: bookingUid, title: "Daily local POC acceptance", startTime: start, endTime: end,
      attendees: [{ name: "Disposable QA", email: "rh-test-daily@example.com", timeZone: "Asia/Manila" }] } });
  const deliver = () => POST(new Request("http://localhost/api/webhooks/calcom", { method: "POST", body,
    headers: { "x-cal-signature-256": createHmac("sha256", "local-daily-acceptance").update(body).digest("hex") } }));
  const first = await deliver();
  const firstResult = await first.json();
  evidence.firstWebhookStatus = first.status;
  evidence.firstWebhookCode = firstResult.code ?? null;
  expect(first.status, `Daily check: ${firstResult.code ?? "unknown"}`).toBe(200);
  expect(firstResult.dailyRoom?.status).toBe("ready");
  const stored = (await db!.query<{ room_name: string; room_url: string; meeting_id: string; status: string }>("select * from daily_meeting_rooms")).rows;
  expect(stored).toHaveLength(1);
  roomName = stored[0]!.room_name;
  expect(stored[0]!.meeting_id).toBe(firstResult.meetingId);
  expect(stored[0]!.room_url).toBe(`https://${process.env.DAILY_DOMAIN}/${roomName}`);
  const actual = await providerRequest("GET");
  expect(actual.status).toBe(200);
  const provider = await actual.json();
  expect(provider.name).toBe(roomName);
  expect(provider.url).toBe(stored[0]!.room_url);
  expect(provider.privacy).toBe("private");
  expect(provider.config).toMatchObject({ enable_screenshare: false, start_video_off: true,
    permissions: { canSend: ["audio"], canAdmin: false } });
  const replay = await deliver();
  expect(replay.status).toBe(200);
  expect((await replay.json()).dailyRoom?.roomName).toBe(roomName);
  const counts = (await db!.query("select (select count(*)::int from clients) clients,(select count(*)::int from meetings) meetings,(select count(*)::int from daily_meeting_rooms) rooms")).rows[0];
  expect(counts).toEqual({ clients: 1, meetings: 1, rooms: 1 });
  evidence.counts = counts;
  evidence.realProviderReadStatus = actual.status;
  // Advance only the disposable local SQL retry gate, not provider or app time.
  await db!.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second'");
  const refreshed = await refreshDailyRoom(calcomSqlTransport(db!), org, firstResult.meetingId);
  expect(refreshed.room_name).toBe(roomName);
  expect(refreshed.provider_room_id).toBe(provider.id);
  evidence.fixedPolicyUpdateVerified = true;
  await retireDailyRoom(calcomSqlTransport(db!), org, firstResult.meetingId);
  expect((await db!.query<{ status: string }>("select status from daily_meeting_rooms")).rows[0]?.status).toBe("retired");
  evidence.retirementVerified = true;
  evidence.providerPolicy = { privacy: provider.privacy, cameraStartsOff: provider.config.start_video_off,
    screenSharing: provider.config.enable_screenshare, canSend: provider.config.permissions.canSend,
    canAdmin: provider.config.permissions.canAdmin };
  evidence.checksPassed = true;
});
