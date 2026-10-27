import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, beforeEach, afterEach, expect, test, vi } from "vitest";
import { createDailyTestDb } from "./daily-shared-fixture";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { DailyApi, DailyError, dailyRoomProperties } from "@/lib/daily/api";
import { dailyBackendSelected, ensureDailyRoom, refreshDailyRoom, retireDailyRoom } from "@/lib/daily/rooms";

const org = "a0000000-0000-4000-8000-000000000001", foreign = "a0000000-0000-4000-8000-000000000002";
const host = "b0000000-0000-4000-8000-000000000001", other = "b0000000-0000-4000-8000-000000000002";
const domain = "qa-shared.daily.co";
let db: PGlite;
const provider = new Map<string, Record<string, any>>();
const fetchMock = vi.fn<typeof fetch>();
const transport = () => calcomSqlTransport(db);
async function seed(type = "instant", status = "active") {
  const id = randomUUID();
  await db.query(`insert into meetings(id,org_id,host_id,meeting_type,status,room_id,title,starts_at,ends_at,booking_uid)
    values($1,$2,$3,$4,$5,$6,'Daily QA',now(),now()+interval '1 hour',$7)`,
    [id, org, host, type, status, `jitsi-${randomUUID()}`, type === "client" ? `booking-${id}` : null]);
  return id;
}
async function rows() { return (await db.query<Record<string, any>>("select * from daily_meeting_rooms order by generation")).rows; }
async function claim(id: string, refresh = false, newGeneration = false) {
  return transport().rpc("claim_daily_meeting_room", { p_org_id: org, p_meeting_id: id, p_domain: domain, p_refresh: refresh, p_new_generation: newGeneration });
}
async function releaseBackoff() { await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second'"); }

beforeAll(async () => { db = await createDailyTestDb(); });
afterAll(async () => { await db?.close(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(async () => {
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)", [org, foreign]);
  vi.stubEnv("DAILY_API_KEY", "test-key-never-log-this"); vi.stubEnv("DAILY_DOMAIN", domain);
  vi.stubEnv("DAILY_BACKEND_ORG_ID", ""); vi.stubEnv("DAILY_BACKEND_MEETING_IDS", "");
  provider.clear(); fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input)); const name = url.pathname.split("/").at(-1)!;
    if (init?.method === "DELETE") { provider.delete(name); return Response.json({ deleted: true }); }
    if (init?.method === "POST") {
      const payload = JSON.parse(String(init.body));
      if (name === "rooms") {
        if (provider.has(payload.name)) return Response.json({ error: "duplicate-name" }, { status: 400 });
        const room = { id: randomUUID(), name: payload.name, url: `https://${domain}/${payload.name}`,
          privacy: payload.privacy, config: payload.properties };
        provider.set(payload.name, room); return Response.json(room);
      }
      const room = provider.get(name);
      if (!room) return Response.json({}, { status: 404 });
      Object.assign(room, { privacy: payload.privacy, config: payload.properties }); return Response.json(room);
    }
    return provider.has(name) ? Response.json(provider.get(name)) : Response.json({}, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});

test.each(["instant", "team_meeting", "call", "client"])("%s gets a persisted private Daily identity and retains its Jitsi identity", async type => {
  const id = await seed(type, type === "client" ? "scheduled" : "active");
  const original = (await db.query("select room_id from meetings where id=$1", [id])).rows[0];
  const room = await ensureDailyRoom(transport(), org, id);
  expect(room.status).toBe("ready"); expect(room.provider_room_id).toBeTruthy();
  expect(room.room_url).toBe(`https://${domain}/${room.room_name}`);
  expect((await rows())[0]).toMatchObject({ meeting_id: id, org_id: org, generation: 1, status: "ready" });
  expect((await db.query("select room_id from meetings where id=$1", [id])).rows[0]).toEqual(original);
  const actual = provider.get(room.room_name)!;
  expect(actual).toMatchObject({ privacy: "private", config: { start_audio_off: false, start_video_off: true,
    enable_screenshare: true, permissions: { canSend: ["audio","screenVideo"], canAdmin: false } } });
});

test("a refresh/retry reuses the saved room without another provider request", async () => {
  const id = await seed(); const first = await ensureDailyRoom(transport(), org, id); const calls = fetchMock.mock.calls.length;
  const second = await ensureDailyRoom(transport(), org, id);
  expect(second.room_url).toBe(first.room_url); expect(fetchMock).toHaveBeenCalledTimes(calls);
});

test("Daily's omitted mute and screenshare defaults preserve the exact publishing allowlist", async () => {
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => {
    const response = await normal(url, init); if (!response.ok) return response;
    const room = await response.json(); delete room.config.start_audio_off; delete room.config.enable_screenshare;
    return Response.json(room);
  });
  expect((await ensureDailyRoom(transport(), org, await seed())).status).toBe("ready");
});

test("concurrent callers obtain one lease, one reservation and one provider room", async () => {
  const id = await seed(); const results = await Promise.allSettled(Array.from({ length: 5 }, () => ensureDailyRoom(transport(), org, id)));
  expect(results.filter(r => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);
  for (const result of results) if (result.status === "rejected") expect(result.reason).toMatchObject({ code: "busy" });
  expect(provider.size).toBe(1); expect(await rows()).toHaveLength(1);
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
});

test("lost creation response is recovered by deterministic name", async () => {
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => { const response = await normal(url, init);
    if (init?.method === "POST") throw new Error("secret response detail"); return response; });
  expect((await ensureDailyRoom(transport(), org, await seed())).status).toBe("ready"); expect(provider.size).toBe(1);
});

test("creation followed by failed save recovers the same provider room on a later retry", async () => {
  const id = await seed();
  const fail = calcomSqlTransport(db, name => name === "finish_daily_meeting_room" ? { code: "XX000" } : null);
  await expect(ensureDailyRoom(fail, org, id)).rejects.toHaveProperty("code", "database");
  expect((await rows())[0]?.status).toBe("failed"); expect(provider.size).toBe(1);
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "backoff");
  await releaseBackoff(); expect((await ensureDailyRoom(transport(), org, id)).status).toBe("ready");
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
});

test("an expired worker lease cannot complete or overwrite the replacement worker", async () => {
  const id = await seed(); const old = (await claim(id)).data as Record<string, any>;
  await db.exec("update daily_meeting_rooms set lease_until=now()-interval '1 second'");
  const current = (await claim(id)).data as Record<string, any>;
  expect(current.lease_id).not.toBe(old.lease_id);
  const completed = await transport().rpc("finish_daily_meeting_room", { p_org_id: org, p_meeting_id: id,
    p_generation: 1, p_lease_id: old.lease_id, p_provider_room_id: randomUUID(), p_room_url: `https://${domain}/${old.room_name}` });
  expect(completed.data).toBe(false);
  expect((await rows())[0]?.lease_id).toBe(current.lease_id);
});

test.each([401, 403, 429, 500])("provider HTTP %s produces a sanitized retryable failure", async status => {
  fetchMock.mockResolvedValue(Response.json({ error: "private provider secret" }, { status }));
  await expect(ensureDailyRoom(transport(), org, await seed())).rejects.toBeInstanceOf(DailyError);
  expect((await rows())[0]?.status).toBe("failed");
  expect(JSON.stringify(await rows())).not.toContain("private provider secret");
});

test("network timeout leaves the meeting intact and its reservation recoverable", async () => {
  const id = await seed(); fetchMock.mockRejectedValue(new DOMException("secret timeout", "TimeoutError"));
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "provider_unavailable");
  expect((await db.query("select id from meetings where id=$1", [id])).rows).toHaveLength(1);
  expect((await rows())[0]?.error_code).toBe("provider_unavailable");
});

test.each(["name", "url", "privacy", "id", "permissions", "exp", "missingPermissions", "admin", "missingCameraPolicy", "disabledScreenPolicy", "recording", "dialout"])("invalid provider %s never becomes ready", async field => {
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => {
    const response = await normal(url, init); if (!response.ok) return response;
    const room = await response.json();
    if (field === "permissions") room.config.permissions.canSend = ["audio", "video"];
    else if (field === "missingPermissions") delete room.config.permissions;
    else if (field === "admin") room.config.permissions.canAdmin = true;
    else if (field === "missingCameraPolicy") delete room.config.start_video_off;
    else if (field === "disabledScreenPolicy") room.config.enable_screenshare = false;
    else if (field === "recording") room.config.enable_recording = "cloud";
    else if (field === "dialout") room.config.enable_dialout = true;
    else if (field === "exp") room.config.exp = 1; else room[field] = "wrong";
    return Response.json(room);
  });
  await expect(ensureDailyRoom(transport(), org, await seed())).rejects.toHaveProperty("code", "provider_invalid_response");
  expect((await rows())[0]).toMatchObject({ status: "failed", room_url: null });
});

test("server-only refresh updates the fixed policy without replacing room identity", async () => {
  const id = await seed(); const room = await ensureDailyRoom(transport(), org, id);
  provider.get(room.room_name)!.config.enable_screenshare = false;
  await releaseBackoff();
  const updated = await refreshDailyRoom(transport(), org, id);
  expect(updated.provider_room_id).toBe(room.provider_room_id);
  expect(provider.get(room.room_name)!.config.enable_screenshare).toBe(true);
});

test("a provider room missing after publication isn't recreated with old tokens potentially still valid", async () => {
  const id = await seed(); const room = await ensureDailyRoom(transport(), org, id); provider.delete(room.room_name);
  await releaseBackoff();
  await expect(ensureDailyRoom(transport(), org, id, { refresh: true })).rejects.toHaveProperty("code", "conflict");
  expect(provider.size).toBe(0);
});

test("retirement confirms deletion and never silently creates another room on refresh", async () => {
  const id = await seed(); await ensureDailyRoom(transport(), org, id);
  await retireDailyRoom(transport(), org, id);
  expect(provider.size).toBe(0); expect((await rows())[0]?.status).toBe("retired");
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "unavailable");
});

test("a failed delete stays retiring and prevents new creation until a confirmed retry", async () => {
  const id = await seed(); await ensureDailyRoom(transport(), org, id);
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation((url, init) => init?.method === "DELETE" ? Promise.resolve(Response.json({}, { status: 500 })) : normal(url, init));
  await expect(retireDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "provider_unavailable");
  expect((await rows())[0]?.status).toBe("retiring");
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "unavailable");
  fetchMock.mockImplementation(normal); await releaseBackoff(); await retireDailyRoom(transport(), org, id);
  expect((await rows())[0]?.status).toBe("retired");
});

test("retirement waits for a live provisioning lease and fences its late completion", async () => {
  const id = await seed(); const reservation = (await claim(id)).data as Record<string, any>;
  await expect(retireDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "busy");
  expect(fetchMock).not.toHaveBeenCalled(); expect((await rows())[0]?.status).toBe("retiring");
  const completed = await transport().rpc("finish_daily_meeting_room", { p_org_id: org, p_meeting_id: id,
    p_generation: 1, p_lease_id: reservation.lease_id, p_provider_room_id: randomUUID(), p_room_url: `https://${domain}/${reservation.room_name}` });
  expect(completed.data).toBe(false);
});

test("retirement also waits after a failed HTTP write before confirming provider absence", async () => {
  const id = await seed(); fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "provider_unavailable");
  fetchMock.mockClear();
  await expect(retireDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "busy");
  expect(fetchMock).not.toHaveBeenCalled(); expect((await rows())[0]?.status).toBe("retiring");
  // Simulate a provider POST that settled after the failed worker released its lease.
  const room = (await rows())[0]!;
  provider.set(room.room_name, { id: randomUUID() });
  fetchMock.mockImplementation(async (input, init) => {
    const name = new URL(String(input)).pathname.split("/").at(-1)!;
    if (init?.method === "DELETE") { provider.delete(name); return Response.json({ deleted: true }); }
    return Response.json({}, { status: provider.has(name) ? 200 : 404 });
  });
  await releaseBackoff(); await retireDailyRoom(transport(), org, id);
  expect(provider.size).toBe(0); expect((await rows())[0]?.status).toBe("retired");
});

test("only an explicit backend generation change after retirement can use a new room name", async () => {
  const id = await seed(); const original = await ensureDailyRoom(transport(), org, id); await retireDailyRoom(transport(), org, id);
  await db.exec("update daily_meeting_rooms set updated_at=now()-interval '2 minutes'");
  const next = await ensureDailyRoom(transport(), org, id, { newGeneration: true });
  expect(next.generation).toBe(2); expect(next.room_name).not.toBe(original.room_name);
  expect(await rows()).toHaveLength(2);
});

test("schedule/UID changes conflict without publishing another room under the original identity", async () => {
  const id = await seed("client", "scheduled"); await ensureDailyRoom(transport(), org, id);
  await db.exec("update meetings set starts_at=starts_at+interval '1 day',ends_at=ends_at+interval '1 day'");
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "conflict");
  expect(provider.size).toBe(1);
});

test.each(["cancelled", "ended", "declined", "missed", "pending"])("%s meeting cannot allocate provider resources", async status => {
  await expect(ensureDailyRoom(transport(), org, await seed("instant", status))).rejects.toHaveProperty("code", "unavailable");
  expect(fetchMock).not.toHaveBeenCalled(); expect(await rows()).toHaveLength(0);
});

test("foreign organization cannot reserve a room for another organization's meeting", async () => {
  await expect(ensureDailyRoom(transport(), foreign, await seed())).rejects.toHaveProperty("code", "database");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("a cancellation racing creation cannot publish a ready reservation", async () => {
  const id = await seed(); const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => { const response = await normal(url, init);
    if (init?.method === "POST") await db.query("update meetings set status='cancelled' where id=$1", [id]); return response; });
  await expect(ensureDailyRoom(transport(), org, id)).rejects.toHaveProperty("code", "conflict");
  expect((await rows())[0]?.status).toBe("failed");
});

test.each(["anon", "authenticated"])("%s cannot mutate metadata or call service-only RPCs", async role => {
  const id = await seed(); await db.exec(`set role ${role}`);
  try {
    await expect(db.query("update daily_meeting_rooms set status='retired'")).rejects.toHaveProperty("code", "42501");
    const result = await claim(id); expect(result.error).toHaveProperty("code", "42501");
    await expect(db.query("select lease_id from daily_meeting_rooms")).rejects.toHaveProperty("code", "42501");
  } finally { await db.exec("reset role"); }
});

test("RLS lets the authorized host read safe columns but excludes strangers and removed members", async () => {
  const id = await seed("team_meeting"); await ensureDailyRoom(transport(), org, id);
  await db.query("insert into org_members(org_id,user_id,role,status) values($1,$2,'team_member','active'),($1,$3,'team_member','active')", [org, host, other]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [host]);
  await db.exec("set role authenticated");
  try { expect((await db.query("select room_url from daily_meeting_rooms")).rows).toHaveLength(1); }
  finally { await db.exec("reset role"); }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [other]); await db.exec("set role authenticated");
  try { expect((await db.query("select room_url from daily_meeting_rooms")).rows).toHaveLength(0); }
  finally { await db.exec("reset role"); }
  await db.query("update org_members set removed_at=now() where user_id=$1", [host]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [host]); await db.exec("set role authenticated");
  try { expect((await db.query("select room_url from daily_meeting_rooms")).rows).toHaveLength(0); }
  finally { await db.exec("reset role"); await db.exec("select set_config('request.jwt.claim.sub','',false)"); }
});

test("test selection is off by default and bounded to explicit IDs in one org", () => {
  const id = randomUUID(); expect(dailyBackendSelected(org, id)).toBe(false);
  vi.stubEnv("DAILY_BACKEND_ORG_ID", org); vi.stubEnv("DAILY_BACKEND_MEETING_IDS", id);
  expect(dailyBackendSelected(org, id)).toBe(true); expect(dailyBackendSelected(foreign, id)).toBe(false);
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS", "bad-id"); expect(() => dailyBackendSelected(org, id)).toThrow(DailyError);
});

test("fixed policy updates cannot be supplied with arbitrary provider track permissions", () => {
  const properties = dailyRoomProperties({ room_name: "unused", domain, expires_at: new Date().toISOString(), provider_room_id: null });
  expect(properties.permissions).toEqual({ canSend: ["audio","screenVideo"], canAdmin: false });
});

test("untrusted URL/room names never redirect API credentials or contact another origin", async () => {
  await expect(new DailyApi().get({ room_name: "../evil", domain, expires_at: new Date().toISOString(), provider_room_id: null })).rejects.toHaveProperty("code", "configuration");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("migration reapplication preserves existing resource and provider identities", async () => {
  await ensureDailyRoom(transport(), org, await seed()); const before = await rows();
  await db.exec(readFileSync("supabase/migrations/20261022000200_daily_shared_backend.sql", "utf8"));
  expect(await rows()).toEqual(before);
});
