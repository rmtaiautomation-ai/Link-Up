import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createDailyTestDb } from "../policy/daily-shared-fixture";
import { calcomSqlTransport } from "../policy/calcom-sql-fixture";
import { dailyUiLiveFixture } from "../support/daily-ui-live-fixture";
import { DailyApi } from "@/lib/daily/api";
import { issueDailyJoin } from "@/lib/daily/tokens";
import { ensureDailyRoom, retireDailyRoom } from "@/lib/daily/rooms";

const output = "output/daily-screen-sharing/phase4";
const evidence: Record<string, any> = { scope: "Local candidate SQL and actual React room/SDK with real Daily transport; synthetic microphones, native controlled-tab screen capture; no hosted booking, auth session, email or scheduler changes", checksPassed: false };
const org = randomUUID(), hostId = randomUUID(), meetingId = randomUUID(), negativeId = randomUUID();
let db: PGlite | undefined, server: Server | undefined, browser: Browser | undefined, baseURL: string;
let hardStop: ReturnType<typeof setTimeout> | undefined, startedMediaAt = 0, ended = false, guestIssuedAt = 0;
let issuedMember: Awaited<ReturnType<typeof issueDailyJoin>> | undefined;
const contexts: BrowserContext[] = [];
const log = (step: string) => console.log(`Daily screen QA: ${step}`);

beforeAll(async () => {
  if (process.env.DAILY_SCREEN_SHARE_LIVE !== "1") throw Error("Set DAILY_SCREEN_SHARE_LIVE=1 for this bounded provider check.");
  mkdirSync(output, { recursive: true }); mkdirSync("test-results/daily-screen-sharing/phase4", { recursive: true });
  db = await createDailyTestDb(true);
  await db.query("insert into organizations(id) values($1)", [org]);
  for (const id of [meetingId, negativeId]) await db.query("insert into meetings(id,org_id,host_id,meeting_type,status,room_id,starts_at,ends_at) values($1,$2,$3,'instant','active','local-qa-only',now(),now()+interval '1 hour')", [id, org, id === meetingId ? hostId : randomUUID()]);
  const room = await ensureDailyRoom(calcomSqlTransport(db), org, meetingId);
  await ensureDailyRoom(calcomSqlTransport(db), org, negativeId);
  writeFileSync("test-results/daily-screen-sharing/phase4/private-resources.json", JSON.stringify({ org, meetingId, negativeId, startedAt: new Date().toISOString() }));
  evidence.roomPolicy = { privacy: "private", screenSharing: true, publish: ["audio", "screenVideo"], camera: false };
  const fixture = await dailyUiLiveFixture();
  const sdk = readFileSync("node_modules/@daily-co/daily-js/dist/daily-esm.js");
  server = createServer((request, response) => {
    void (async () => {
      response.setHeader("Cache-Control", "no-store"); response.setHeader("Referrer-Policy", "no-referrer");
      if (request.url === "/daily.js") { response.setHeader("Content-Type", "text/javascript"); response.end(sdk); }
      else if (request.url === "/audio-client.js") { response.setHeader("Content-Type", "text/javascript"); response.end(fixture.client); }
      else if (request.url === "/media-policy") { response.setHeader("Content-Type", "text/javascript"); response.end(fixture.policy); }
      else if (request.url?.startsWith("/conference/") && request.method === "POST") {
        if (ended) { response.writeHead(404).end(); return; }
        const guest = request.url === "/conference/guest";
        const credential = await issueDailyJoin(calcomSqlTransport(db!), org, meetingId,
          { kind: guest ? "guest" : "member", identity: guest ? "isolated-qa-guest" : hostId, displayName: guest ? "QA guest" : "QA host" },
          async () => { if (ended) throw Error("QA meeting ended"); });
        if (guest) guestIssuedAt = Date.now(); else issuedMember = credential;
        response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify(credential));
      } else if (request.url === "/state") {
        response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify({ available: !ended }));
      } else if (request.url === "/end" && request.method === "POST") {
        ended = true;
        await db!.query("update meetings set status='ended',ended_at=now() where id=$1", [meetingId]);
        await retireDailyRoom(calcomSqlTransport(db!), org, meetingId);
        evidence.endProviderAbsent = await new DailyApi().get(room) === null;
        response.setHeader("Content-Type", "application/json"); response.end('{"ok":true}');
      } else if (request.url === "/host" || request.url === "/guest") { response.setHeader("Content-Type", "text/html"); response.end(fixture.html); }
      else response.writeHead(404).end();
    })().catch(() => { if (!response.headersSent) response.writeHead(503); response.end(); });
  });
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  const address = server.address(); if (!address || typeof address === "string") throw Error("QA loopback server unavailable");
  baseURL = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ channel: "chromium", headless: true, args: ["--use-fake-device-for-media-stream", "--auto-accept-this-tab-capture", "--autoplay-policy=no-user-gesture-required"] });
});

afterAll(async () => {
  if (hardStop) clearTimeout(hardStop);
  if (startedMediaAt) evidence.mediaWindowSeconds = Math.round((Date.now() - startedMediaAt) / 1000);
  try {
    evidence.finalBrowserState = [];
    for (const context of contexts) for (const page of context.pages()) {
      const frames = [];
      for (const frame of page.frames()) frames.push(await frame.evaluate(() => {
        const w = window as any;
        return { capture: w.capture ?? null, violations: w.qa?.violations ?? null,
          events: w.qa?.events ?? [], ui: w.qa ? document.body.innerText.slice(0, 700) : null };
      }).catch(() => ({ unavailable: true })));
      evidence.finalBrowserState.push(frames);
    }
    for (const context of contexts) await context.close(); await browser?.close();
    if (db) {
      const cleanup: string[] = [];
      for (const id of [meetingId, negativeId]) {
        if (!(await db.query("select id from meetings where id=$1", [id])).rows.length) { cleanup.push("absent"); continue; }
        await db.query("update daily_meeting_rooms set lease_until=null,retry_at=now()-interval '1 second' where meeting_id=$1", [id]);
        await retireDailyRoom(calcomSqlTransport(db), org, id);
        const { rows } = await db.query<{ status: string }>("select status from daily_meeting_rooms where meeting_id=$1", [id]);
        cleanup.push(rows[0]?.status ?? "absent");
      }
      evidence.cleanupStates = cleanup; evidence.cleanupConfirmed = cleanup.every(s => s === "retired" || s === "absent");
      expect(evidence.cleanupConfirmed).toBe(true);
    }
  } finally {
    await db?.close(); if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    evidence.finishedAt = new Date().toISOString(); writeFileSync(`${output}/live-results.json`, JSON.stringify(evidence, null, 2) + "\n");
  }
});

async function participant(route: string) {
  const context = await browser!.newContext({ permissions: ["microphone"], viewport: { width: 1440, height: 1000 } }); contexts.push(context);
  await context.addInitScript(() => {
    const w = window as any;
    w.capture = { microphone: 0, camera: 0, displayRequests: 0, nativeStreams: 0, audioTracks: 0, surfaces: [] as string[] };
    w.screenStreams = []; w.pcs = []; w.cancelNextShare = false;
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => {
      if (options?.video) { w.capture.camera++; throw Error("No camera capture in QA"); }
      if (options?.audio) w.capture.microphone++;
      return gum(options);
    };
    const display = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getDisplayMedia = async options => {
      w.capture.displayRequests++;
      if (w.cancelNextShare) { w.cancelNextShare = false; throw new DOMException("QA canceled selection", "NotAllowedError"); }
      // Test-only automation selects this isolated QA tab, never the user desktop.
      const stream = await display({ ...options, preferCurrentTab: true, selfBrowserSurface: "include" } as DisplayMediaStreamOptions);
      w.capture.nativeStreams++; w.capture.audioTracks += stream.getAudioTracks().length;
      w.capture.surfaces.push(stream.getVideoTracks()[0]!.getSettings().displaySurface); w.screenStreams.push(stream);
      return stream;
    };
    const PC = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends PC { constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) { super(...args); w.pcs.push(this); } };
  });
  const page = await context.newPage(); await page.goto(baseURL + route);
  await page.getByText("Connected", { exact: true }).waitFor({ timeout: 25_000 }); return page;
}
async function audioAlive(page: Page) {
  return page.evaluate(async () => {
    const w = window as any; const remote = Object.values(w.qa.call.participants()).filter((p: any) => !p.local) as any[];
    let packets = 0;
    for (const pc of w.pcs) for (const stat of (await pc.getStats()).values()) if (stat.type === "inbound-rtp" && (stat.kind === "audio" || stat.mediaType === "audio")) packets += stat.packetsReceived ?? 0;
    return { remoteAudioLive: remote.some(p => p.tracks.audio.persistentTrack?.readyState === "live"), packetsReceived: packets };
  });
}
async function seesScreen(page: Page, count = 1) {
  await page.waitForFunction(expected => {
    const videos = [...document.querySelectorAll("video")];
    return videos.length === expected && videos.every(v => v.videoWidth > 0 && v.readyState >= 2);
  }, count, { timeout: 20_000 });
}

test("real Daily screen video reaches host/guest and stops safely without enabling cameras", async () => {
  startedMediaAt = Date.now(); hardStop = setTimeout(() => { void browser?.close(); }, 130_000);
  const host = await participant("/host"), guest = await participant("/guest"); log("both participants joined");
  await host.waitForFunction(() => Object.keys((window as any).qa.call.participants()).length === 2, {}, { timeout: 15_000 });
  for (const page of [host, guest]) await page.waitForFunction(() => Object.values((window as any).qa.call.participants()).some((p: any) => !p.local && p.tracks.audio.persistentTrack?.readyState === "live"), {}, { timeout: 15_000 });
  evidence.audioBefore = await Promise.all([audioAlive(host), audioAlive(guest)]);
  expect(evidence.audioBefore.every((a: any) => a.remoteAudioLive)).toBe(true);
  evidence.noAutomaticCapture = await host.evaluate(() => (window as any).capture.displayRequests === 0); expect(evidence.noAutomaticCapture).toBe(true);
  evidence.permissions = await guest.evaluate(() => { const p = (window as any).qa.call.participants().local; return { owner: p.owner, canSend: [...p.permissions.canSend], canAdmin: p.permissions.canAdmin }; });
  expect(evidence.permissions).toEqual({ owner: false, canSend: ["audio", "screenVideo"], canAdmin: false });
  await host.evaluate(() => { (window as any).cancelNextShare = true; });
  await host.getByRole("button", { name: "Share screen", exact: true }).click();
  await host.waitForFunction(() => { const button = document.querySelector<HTMLButtonElement>('button[aria-label="Share screen"]'); return button && !button.disabled && !document.getElementById("root")?.textContent?.includes("Choose a screen or window"); }, {}, { timeout: 8000 });
  expect(await host.getByRole("button", { name: "Share screen", exact: true }).isEnabled()).toBe(true);
  evidence.canceledPickerRecovery = (await audioAlive(host)).remoteAudioLive;
  await host.getByRole("button", { name: "Share screen", exact: true }).click(); await seesScreen(guest); await seesScreen(host);
  evidence.hostToGuestFrames = true; log("host screen reached guest");
  await guest.screenshot({ path: `${output}/live-guest-receiving.png` });
  await host.getByRole("button", { name: "Stop sharing", exact: true }).click();
  await guest.waitForFunction(() => document.querySelectorAll("video").length === 0);
  evidence.stopPreservesAudio = (await audioAlive(guest)).remoteAudioLive; expect(evidence.stopPreservesAudio).toBe(true);
  await guest.getByRole("button", { name: "Share screen", exact: true }).click(); await seesScreen(host);
  evidence.guestToHostFrames = true; log("guest screen reached host");
  await guest.evaluate(() => { const w = window as any; const track = w.screenStreams.at(-1).getVideoTracks()[0]; track.stop(); track.dispatchEvent(new Event("ended")); });
  await host.waitForFunction(() => document.querySelectorAll("video").length === 0);
  await guest.getByRole("button", { name: "Share screen", exact: true }).waitFor(); evidence.sourceEndedRecovery = true;
  await host.getByRole("button", { name: "Share screen", exact: true }).click(); await seesScreen(guest);
  await guest.getByRole("button", { name: "Share screen", exact: true }).click(); await seesScreen(host, 2); await seesScreen(guest, 2);
  evidence.simultaneousShares = true;
  await guest.getByRole("button", { name: "Leave meeting", exact: true }).click(); await guest.getByRole("heading", { name: "You left the meeting" }).waitFor();
  evidence.guestBeforeRejoinCapture = await guest.evaluate(() => ({ ...(window as any).capture, allTracksEnded: (window as any).screenStreams.every((s: MediaStream) => s.getTracks().every(t => t.readyState === "ended")) }));
  expect(evidence.guestBeforeRejoinCapture.allTracksEnded).toBe(true);
  await host.waitForFunction(() => Object.keys((window as any).qa.call.participants()).length === 1);
  evidence.guestLeaveKeepsHostScreen = await host.getByRole("button", { name: "Stop sharing", exact: true }).isVisible();
  const cooldown = 15_500 - (Date.now() - guestIssuedAt); if (cooldown > 0) await new Promise(resolve => setTimeout(resolve, cooldown));
  await guest.reload(); await guest.getByText("Connected", { exact: true }).waitFor(); await seesScreen(guest); evidence.guestRejoinedExistingShare = true;
  evidence.audioDuringShare = await Promise.all([audioAlive(host), audioAlive(guest)]);
  expect(evidence.audioDuringShare.every((a: any) => a.remoteAudioLive && a.packetsReceived > 0)).toBe(true);
  evidence.cameraOverrideDenied = await host.evaluate(async () => { const raw = (window as any).realDaily.Daily.getCallInstance(); try { await raw.setLocalVideo(true); } catch { /* Expected provider permission denial. */ } return !raw.localVideo() && !raw.participants().local.tracks.video.track; });
  expect(evidence.cameraOverrideDenied).toBe(true);
  evidence.noTokenInUrlOrStorage = await host.evaluate(token => ![location.href, ...Object.values(localStorage), ...Object.values(sessionStorage)].some(v => String(v).includes(token)), issuedMember!.token);
  expect(evidence.noTokenInUrlOrStorage).toBe(true);
  await host.getByRole("button", { name: "End meeting", exact: true }).click();
  await guest.getByRole("heading", { name: "Meeting unavailable" }).waitFor({ timeout: 20_000 });
  await host.getByRole("heading", { name: "Meeting unavailable" }).waitFor();
  await expect.poll(() => evidence.endProviderAbsent, { timeout: 15_000 }).toBe(true);
  evidence.localTracksEnded = await host.evaluate(() => (window as any).screenStreams.every((s: MediaStream) => s.getTracks().every(t => t.readyState === "ended")));
  const denied = await fetch(baseURL + "/conference/guest", { method: "POST" }); evidence.postEndAccessStatus = denied.status;
  expect(denied.status).toBe(404); expect(evidence.localTracksEnded).toBe(true);
  evidence.capture = await Promise.all([host, guest].map(p => p.evaluate(() => (window as any).capture)));
  expect(evidence.capture.every((c: any) => c.camera === 0 && c.audioTracks === 0 && c.surfaces.every((s: string) => s === "browser"))).toBe(true);
  evidence.policyViolations = await host.evaluate(() => (window as any).qa.violations); expect(evidence.policyViolations).toBe(0);
  evidence.nativePickerScope = "Native getDisplayMedia on isolated QA tabs with automatic current-tab selection; cancellation/source-ended events deliberately simulated; no manual picker/device-browser claim";
  evidence.checksPassed = true; log("end and access denial verified");
});
