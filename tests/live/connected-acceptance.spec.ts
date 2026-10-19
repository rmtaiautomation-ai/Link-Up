import { test, expect, type BrowserContext } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { admin } from "../policy/fixtures";
import { signInQa } from "../e2e/qa-auth";
import { observeRealJaas, expectRealParticipants } from "./observe-real-jaas";

type User = { userId: string; email: string };
const fixture = JSON.parse(readFileSync(process.env.MODULE12_LIVE_FIXTURE ?? "", "utf8")) as {
  orgAId: string; orgBId: string; teamId: string; users: Record<"primaryAdmin" | "administrator" | "teamLeader" | "teamMember" | "orgBMember", User>;
};
const password = "TestPassw0rd!never-used-in-production";
async function dbMeeting(id: string) {
  const { data, error } = await admin.from("meetings").select("status,ended_at,last_activity_at,room_id,booking_uid,starts_at,ends_at,client_id").eq("id", id).single();
  if (error || !data) throw new Error("QA meeting observation failed.");
  return data;
}
async function createMeeting(type: string, host: User, extra = {}) {
  const { data, error } = await admin.from("meetings").insert({ org_id: fixture.orgAId,
    title: `QA live ${type}`, meeting_type: type, host_id: host.userId, team_id: type === "team_meeting" ? fixture.teamId : null,
    status: "active", room_id: `rh-live-${crypto.randomUUID()}`, starts_at: new Date(Date.now() - 60_000).toISOString(),
    ends_at: new Date(Date.now() + 600_000).toISOString(), ...extra }).select("id,room_id").single();
  if (error || !data) throw new Error(`QA live meeting setup failed (${error?.code ?? "NO_ROW"}).`);
  return data;
}

for (const type of ["instant", "team_meeting", "call"]) test(`real JaaS ${type}: join, same room, correct leave/end state and blocked re-entry`, async ({ browser, baseURL }) => {
  const contexts: BrowserContext[] = [];
  const hostUser = fixture.users.primaryAdmin;
  const memberUser = fixture.users.teamMember;
  const meeting = await createMeeting(type, hostUser);
  if (type === "call") {
    const { error } = await admin.from("call_signals").insert({ meeting_id: meeting.id, caller_id: hostUser.userId, callee_id: memberUser.userId, status: "answered" });
    if (error) throw new Error("QA answered-call setup failed.");
  }
  try {
    const hostContext = await browser.newContext({ baseURL, permissions: ["camera", "microphone"] }); contexts.push(hostContext);
    const memberContext = await browser.newContext({ baseURL, permissions: ["camera", "microphone"] }); contexts.push(memberContext);
    await observeRealJaas(hostContext); await observeRealJaas(memberContext);
    const host = await hostContext.newPage(); const member = await memberContext.newPage();
    await signInQa(host, hostUser.email, password); await signInQa(member, memberUser.email, password);
    await host.goto(`/meetings/${meeting.id}`); await member.goto(`/meetings/${meeting.id}`);
    await expectRealParticipants(host, 2); await expectRealParticipants(member, 2);
    await expect.poll(async () => Boolean((await dbMeeting(meeting.id)).last_activity_at), { timeout: 15000 }).toBe(true);
    await member.getByRole("button", { name: "Leave meeting", exact: true }).click();
    // A direct call ends when a participant leaves; team/instant rooms persist.
    if (type === "call") {
      await expect.poll(async () => (await dbMeeting(meeting.id)).status).toBe("ended");
      // The ended app unmounts/disposes BOTH APIs; their cached participant
      // counts are no longer live provider observations after disposal.
      await expect(host.locator('iframe[src*="8x8.vc"]')).toHaveCount(0, { timeout: 15000 });
      await expect(member.locator('iframe[src*="8x8.vc"]')).toHaveCount(0, { timeout: 15000 });
    } else {
      await expect.poll(() => host.evaluate(() => (window as any).__rhLiveApi?.getNumberOfParticipants()), { timeout: 20000 }).toBe(1);
      const afterLeave = await dbMeeting(meeting.id);
      expect(afterLeave.status).toBe("active"); expect(afterLeave.ended_at).toBeNull();
      if (type === "instant") {
        const routePattern = `**/meetings/${meeting.id}`;
        await hostContext.route(routePattern, route => route.request().method() === "POST" ? route.abort("failed") : route.continue());
        await host.getByRole("button", { name: "End Meeting for All", exact: true }).click();
        await expect(host.getByRole("alert").filter({ hasText: "The meeting could not be marked ended. Please try again." })).toBeVisible();
        expect((await dbMeeting(meeting.id)).status).toBe("active");
        await expectRealParticipants(host, 1);
        await hostContext.unroute(routePattern);
      }
      await host.getByRole("button", { name: "End Meeting for All", exact: true }).click();
      await expect.poll(async () => (await dbMeeting(meeting.id)).status).toBe("ended");
    }
    expect((await dbMeeting(meeting.id)).ended_at).toBeTruthy();
    const reentry = await memberContext.newPage();
    await reentry.goto(`/meetings/${meeting.id}`);
    expect(await reentry.evaluate(() => Boolean((window as any).__rhLiveApi))).toBe(false);
    await expect(reentry.getByRole("button", { name: "Leave meeting", exact: true })).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
    await admin.from("meetings").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", meeting.id).is("ended_at", null);
  }
});

test("real client admission/new tab, overrun renewal, refresh/re-entry, host end and CRM company heading", async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(300000);
  const { data: client, error } = await admin.from("clients").insert({ org_id: fixture.orgAId,
    name: "QA Live Client", email: "rh-test-live-client@example.com", company_name: "Original Live Company" }).select("id").single();
  if (error || !client) throw new Error("QA client setup failed.");
  const uid = `rh-live-booking-${crypto.randomUUID()}`;
  const hostUser = fixture.users.administrator;
  const meeting = await createMeeting("client", hostUser, { client_id: client.id, booking_uid: uid,
    status: "scheduled", team_id: fixture.teamId });
  const contexts: BrowserContext[] = [];
  try {
    const hostContext = await browser.newContext({ baseURL, permissions: ["camera", "microphone"] }); contexts.push(hostContext);
    const guestContext = await browser.newContext({ baseURL, permissions: ["camera", "microphone"] }); contexts.push(guestContext);
    await observeRealJaas(hostContext); await observeRealJaas(guestContext);
    const main = await hostContext.newPage(); const guest = await guestContext.newPage();
    await signInQa(main, hostUser.email, password);
    await guest.goto(`/guest/meeting/${uid}`);
    await expect(guest.getByText("You are in the waiting room. Your host must admit you before you can join.")).toBeVisible();
    const before = await guestContext.request.get(`/guest/meeting/${uid}/room`);
    expect((await before.text()).includes(meeting.room_id)).toBe(false);
    await main.goto("/meetings");
    const popup = main.waitForEvent("popup");
    await main.getByRole("button", { name: "Admit & Join Meeting", exact: true }).click();
    const host = await popup;
    await expect(host).toHaveURL(new RegExp(`/meetings/${meeting.id}$`));
    await expect(guest).toHaveURL(new RegExp(`/guest/meeting/${uid}/room$`), { timeout: 20000 });
    await expectRealParticipants(host, 2); await expectRealParticipants(guest, 2);
    await main.goto("/");
    await expect(main.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    expect(guestContext.pages()).toEqual([guest]);
    const priorActivity = Date.parse((await dbMeeting(meeting.id)).last_activity_at ?? "");
    expect(Number.isFinite(priorActivity)).toBe(true);
    // Controlled QA schedule, real clock/provider/renewals. No customer schedule is altered.
    const controlledEnd = Date.now() + 10_000;
    const { error: endError } = await admin.from("meetings").update({ ends_at: new Date(controlledEnd).toISOString() }).eq("id", meeting.id);
    expect(endError).toBeNull();
    await main.bringToFront();
    await expect.poll(async () => {
      const row = await dbMeeting(meeting.id);
      return Date.now() > controlledEnd && Date.parse(row.last_activity_at ?? "") > priorActivity && row.status === "in_progress";
    }, { timeout: 50000, intervals: [2000] }).toBe(true);
    await expectRealParticipants(host, 2); await expectRealParticipants(guest, 2);
    // Actual browser network loss, not a provider stub. Deliberate re-entry after
    // recovery must reacquire guarded access while the host maintains the lease.
    await guestContext.setOffline(true);
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible({ timeout: 20000 });
    await guestContext.setOffline(false);
    await guest.goto(`/guest/meeting/${uid}`);
    // An offline iframe cannot send its leave notification. Measure actual
    // provider convergence after immediate re-entry, preserving both endpoint
    // counts and the failed 30s run rather than treating it as an instant recovery.
    const recoveryStarted = Date.now();
    const recoverySamples: { elapsedMs: number; host: number; guest: number; hostRoster: number; guestRoster: number }[] = [];
    try {
      await expect.poll(async () => {
        const hostCount = await host.evaluate(() => (window as any).__rhLiveApi?.getNumberOfParticipants() ?? 0);
        const guestCount = await guest.evaluate(() => (window as any).__rhLiveApi?.getNumberOfParticipants() ?? 0);
        const hostRoster = await host.evaluate(() => (window as any).__rhLiveApi?.getParticipantsInfo().length ?? 0);
        const guestRoster = await guest.evaluate(() => (window as any).__rhLiveApi?.getParticipantsInfo().length ?? 0);
        recoverySamples.push({ elapsedMs: Date.now() - recoveryStarted, host: hostCount, guest: guestCount, hostRoster, guestRoster });
        return hostCount === 2 && guestCount === 2 && hostRoster === 2 && guestRoster === 2;
      }, { timeout: 120000, intervals: [2000] }).toBe(true);
    } finally {
      await testInfo.attach("provider-presence-recovery", { body: JSON.stringify(recoverySamples), contentType: "application/json" });
    }
    await expectRealParticipants(guest, 2); await expectRealParticipants(host, 2);
    await guest.reload();
    await expectRealParticipants(guest, 2); await expectRealParticipants(host, 2);
    await guest.getByRole("button", { name: "Leave meeting", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "You left the meeting" })).toBeVisible();
    expect((await dbMeeting(meeting.id)).status).toBe("in_progress");
    await guest.getByRole("link", { name: "Back to your booking" }).click();
    await expectRealParticipants(guest, 2);
    await host.getByRole("button", { name: "End Meeting for All", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible({ timeout: 15000 });
    expect((await dbMeeting(meeting.id)).status).toBe("ended");
    await guest.reload();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible();
    await main.goto(`/meetings/clients/${client.id}`);
    await expect(main.getByText("Original Live Company", { exact: true })).toBeVisible();

    // Fresh eligible QA booking: actual signed HTTP -> candidate route -> hosted SQL -> browser.
    // This is not an actual Cal.com dashboard/vendor-delivery test.
    const nextUid = `rh-live-reschedule-${crypto.randomUUID()}`;
    const next = await createMeeting("client", hostUser, { client_id: client.id, booking_uid: nextUid, status: "scheduled",
      starts_at: new Date(Date.now() + 86400000).toISOString(), ends_at: new Date(Date.now() + 90000000).toISOString() });
    const rotatedUid = nextUid + "-updated";
    const eventTime = Date.now() - 60000;
    const body = JSON.stringify({ triggerEvent: "BOOKING_RESCHEDULED", createdAt: new Date(eventTime).toISOString(),
      payload: { uid: rotatedUid, rescheduleUid: nextUid, startTime: new Date(Date.now() + 172800000).toISOString(),
        endTime: new Date(Date.now() + 176400000).toISOString(), responses: { company: "Updated Live Company" }, attendees: [{ timeZone: "Asia/Manila" }] } });
    const signature = createHmac("sha256", process.env.MODULE12_LIVE_WEBHOOK_SECRET!).update(body).digest("hex");
    expect((await hostContext.request.post("/api/webhooks/calcom", { data: body,
      headers: { "Content-Type": "application/json", "x-cal-signature-256": signature } })).status()).toBe(200);
    await main.reload();
    await expect(main.getByText("Updated Live Company", { exact: true })).toBeVisible();
    await main.goto("/meetings");
    await expect(main.getByRole("heading", { name: "Updated Live Company", exact: true }).first()).toBeVisible();
    const after = await dbMeeting(next.id);
    expect(after.booking_uid).toBe(rotatedUid); expect(after.room_id).toBe(next.room_id); expect(after.client_id).toBe(client.id);
    const records = await admin.from("clients").select("id").eq("org_id", fixture.orgAId).eq("email", "rh-test-live-client@example.com");
    expect(records.error).toBeNull(); expect(records.data).toHaveLength(1);
    const send = async (triggerEvent: string, payload: Record<string, unknown>, offset: number) => {
      const data = JSON.stringify({ triggerEvent, payload, createdAt: new Date(eventTime + offset).toISOString() });
      return hostContext.request.post("/api/webhooks/calcom", { data, headers: { "Content-Type": "application/json",
        "x-cal-signature-256": createHmac("sha256", process.env.MODULE12_LIVE_WEBHOOK_SECRET!).update(data).digest("hex") } });
    };
    expect((await send("BOOKING_CANCELLED", { uid: rotatedUid }, 1000)).status()).toBe(200);
    expect((await dbMeeting(next.id)).status).toBe("cancelled");
    const finalUid = nextUid + "-final";
    const finalStart = new Date(Date.now() + 259200000).toISOString();
    const finalEnd = new Date(Date.now() + 262800000).toISOString();
    expect((await send("BOOKING_RESCHEDULED", { uid: finalUid, rescheduleUid: rotatedUid,
      startTime: finalStart, endTime: finalEnd, responses: { company: "Final Live Company" }, attendees: [{ timeZone: "Asia/Manila" }] }, 2000)).status()).toBe(200);
    const final = await dbMeeting(next.id);
    expect(final).toMatchObject({ status: "scheduled", booking_uid: finalUid, client_id: client.id, room_id: next.room_id });
    expect(Date.parse(final.starts_at)).toBe(Date.parse(finalStart)); expect(Date.parse(final.ends_at)).toBe(Date.parse(finalEnd));
    await main.reload();
    await expect(main.getByRole("heading", { name: "Final Live Company", exact: true }).first()).toBeVisible();
    await guest.goto(`/guest/meeting/${finalUid}`);
    await expect(guest.getByText("You are in the waiting room. Your host must admit you before you can join.")).toBeVisible();
  } finally { await Promise.all(contexts.map(context => context.close())); }
});

test("abrupt real-provider tab closure expires after the real lease and an authenticated replacement reconciles it", async ({ browser, baseURL }) => {
  test.setTimeout(210000);
  const hostUser = fixture.users.primaryAdmin;
  const meeting = await createMeeting("team_meeting", hostUser, { title: "QA abandoned live room" });
  const context = await browser.newContext({ baseURL, permissions: ["camera", "microphone"] });
  let observer: BrowserContext | undefined;
  try {
    await observeRealJaas(context);
    const host = await context.newPage(); await signInQa(host, hostUser.email, password);
    await host.goto(`/meetings/${meeting.id}`); await expectRealParticipants(host, 1);
    await expect.poll(async () => Boolean((await dbMeeting(meeting.id)).last_activity_at)).toBe(true);
    expect((await admin.from("meetings").update({ ends_at: new Date(Date.now() + 3000).toISOString() }).eq("id", meeting.id)).error).toBeNull();
    // Abrupt close, no End/Leave action. Wait actual server activity expiry;
    // do not backdate last_activity_at or advance a fake clock.
    await context.close();
    await expect.poll(async () => Date.now() - Date.parse((await dbMeeting(meeting.id)).last_activity_at ?? ""),
      { timeout: 145000, intervals: [5000] }).toBeGreaterThan(125000);
    expect((await dbMeeting(meeting.id)).status).toBe("active");
    observer = await browser.newContext({ baseURL }); await observeRealJaas(observer);
    const page = await observer.newPage(); await signInQa(page, hostUser.email, password);
    await page.goto(`/meetings/${meeting.id}`);
    await expect(page.getByRole("heading", { name: "Meeting Expired", exact: true })).toBeVisible();
    expect(await page.evaluate(() => Boolean((window as any).__rhLiveApi))).toBe(false);
    const signed = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await signed.auth.signInWithPassword({ email: hostUser.email, password })).error).toBeNull();
    const replacement = crypto.randomUUID();
    const inserted = await signed.from("meetings").insert({ id: replacement, org_id: fixture.orgAId,
      host_id: hostUser.userId, team_id: fixture.teamId, title: "QA replacement after real expiry", meeting_type: "team_meeting", status: "active",
      room_id: `rh-live-replacement-${crypto.randomUUID()}`, starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 600000).toISOString() });
    expect(inserted.error).toBeNull();
    expect((await dbMeeting(meeting.id)).status).toBe("ended");
    await page.goto(`/meetings/${replacement}`); await expectRealParticipants(page, 1);
    await page.getByRole("button", { name: "End Meeting for All", exact: true }).click();
    await expect.poll(async () => (await dbMeeting(replacement)).status).toBe("ended");
  } finally { await context.close(); if (observer) await observer.close(); }
});
