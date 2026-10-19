// Real JaaS smoke probe in an isolated random room, NOT application lifecycle acceptance.
// No DB writes, provider stubs, recordings, screenshots, traces or credential logs.
import { config } from "dotenv";
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { generateJaasJwt } from "../lib/meetings/jaas-jwt.ts";
import { getJitsiConfig } from "../lib/meetings/jitsi-config.ts";

config({ path: ".env.local", quiet: true });
const appId = process.env.NEXT_PUBLIC_JAAS_APP_ID;
const roomId = `rh-module12-qa-${randomUUID()}`;
const result = { startedAt: new Date().toISOString(), scope: "Isolated real-provider SDK join/leave, NOT Robots Helper admission, heartbeat, state or history acceptance",
  stubbed: false, fakeMedia: true, humanAudioVerified: false, databaseWrites: false, checks: [], participants: [], cleanup: {} };
const contexts = [];
const pages = [];
const server = createServer((_req, response) => {
  response.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-store" });
  response.end('<!doctype html><title>Module 12 isolated provider probe</title><div id="conference" style="height:90vh"></div>');
});
let browser;
let stage = "setup";
try {
  if (!appId) throw new Error("credentials unavailable");
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  for (const [label, moderator] of [["host", true], ["guest", false]]) {
    stage = `${label}-join`;
    const user = { id: randomUUID(), name: `Module12 QA ${label}`, email: `rh-test-${label}@example.com`, isModerator: moderator, isGuest: !moderator };
    const jwt = generateJaasJwt({ roomId, ttlSeconds: 600, user });
    if (!jwt) throw new Error("credentials unavailable");
    const context = await browser.newContext({ permissions: ["camera", "microphone"] });
    contexts.push(context);
    const page = await context.newPage(); pages.push(page);
    await page.goto(origin);
    await page.addScriptTag({ url: `https://8x8.vc/${appId}/external_api.js` });
    await page.evaluate(({ tenant, room, token, config: options }) => {
      window.qaEvents = [];
      window.qaApi = new window.JitsiMeetExternalAPI("8x8.vc", { ...options, roomName: `${tenant}/${room}`, jwt: token,
        parentNode: document.getElementById("conference") });
      for (const event of ["videoConferenceJoined", "videoConferenceLeft", "participantJoined", "participantLeft", "readyToClose", "errorOccurred"]) {
        // Only event names and counts leave the browser; never provider payloads.
        window.qaApi.addListener(event, () => window.qaEvents.push(event));
      }
    }, { tenant: appId, room: roomId, token: jwt, config: getJitsiConfig(user.name, user.email) });
    await page.waitForFunction(() => window.qaEvents.includes("videoConferenceJoined"), null, { timeout: 60000 });
    result.checks.push({ name: stage, passed: true });
  }
  stage = "both-see-two-participants";
  for (const page of pages) {
    await page.waitForFunction(() => window.qaApi.getNumberOfParticipants() === 2, null, { timeout: 30000 });
  }
  result.checks.push({ name: stage, passed: true });
  stage = "guest-leave";
  await pages[1].evaluate(() => window.qaApi.executeCommand("hangup"));
  await pages[1].waitForFunction(() => window.qaEvents.includes("videoConferenceLeft"), null, { timeout: 30000 });
  await pages[0].waitForFunction(() => window.qaEvents.includes("participantLeft") && window.qaApi.getNumberOfParticipants() === 1, null, { timeout: 30000 });
  result.checks.push({ name: stage, passed: true });
  stage = "host-leave";
  await pages[0].evaluate(() => window.qaApi.executeCommand("hangup"));
  await pages[0].waitForFunction(() => window.qaEvents.includes("videoConferenceLeft"), null, { timeout: 30000 });
  result.checks.push({ name: stage, passed: true });
} catch (error) {
  result.checks.push({ name: stage, passed: false, reason: error?.name === "TimeoutError" ? "TIMED_OUT" : "PROBE_REQUEST_OR_SETUP_FAILED" });
  process.exitCode = 1;
} finally {
  for (let i = 0; i < pages.length; i++) {
    result.participants.push(await pages[i].evaluate(() => ({ events: window.qaEvents ?? [], participantCount: window.qaApi?.getNumberOfParticipants() ?? null })).catch(() => ({ unavailable: true })));
    await pages[i].evaluate(() => window.qaApi?.dispose()).catch(() => {});
  }
  for (const context of contexts) await context.close();
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  result.cleanup = { browserContextsClosed: contexts.length, localServerClosed: !server.listening, providerFramesDisposed: pages.length };
  result.finishedAt = new Date().toISOString();
  writeFileSync("output/module12/final-corrections/05-jaas-provider-probe.json", JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
}
