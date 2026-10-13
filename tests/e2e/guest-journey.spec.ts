import { expect, test } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { installConferenceStub } from "./qa-conference";

let world: World;
let first: { id: string; uid: string; room: string };
let second: { id: string; uid: string; room: string };
let oldUid: string;
let guestEmail: string;

test.beforeAll(async () => {
  world = await buildWorld();
  guestEmail = `rh-test-guest-browser-${world.runId}@example.com`;
  const { data: client, error } = await admin.from("clients").insert({ org_id: world.orgAId, name: "QA guest", email: guestEmail }).select("id").single();
  if (error || !client) throw new Error("QA client setup failed.");
  const create = async (days: number, status: string, title: string) => {
    const uid = `rh-test-browser-${crypto.randomUUID()}`;
    const room = `rh-test-room-${crypto.randomUUID()}`;
    const start = Date.now() + days * 86400000;
    const { data, error: bookingError } = await admin.from("meetings").insert({ org_id: world.orgAId, client_id: client.id,
      booking_uid: uid, room_id: room, title, meeting_type: "client", status,
      starts_at: new Date(start).toISOString(), ends_at: new Date(start + 1800000).toISOString(), team_id: world.orgATeamId }).select("id").single();
    if (bookingError || !data) throw new Error("QA booking setup failed.");
    return { id: data.id as string, uid, room };
  };
  first = await create(7, "scheduled", "First QA appointment");
  second = await create(8, "scheduled", "Second QA appointment");
  oldUid = (await create(-7, "waiting", "Expired QA appointment")).uid;
});
test.afterAll(async () => { await tearDownWorld(); });

test("guest chooses a valid appointment, Admin admits that exact client, and end propagates", async ({ page, browser, baseURL }) => {
  // Exercise real browser navigation and admission; no external conference is created.
  const guestContext = await browser.newContext({ baseURL });
  try {
    await installConferenceStub(guestContext);
    const guest = await guestContext.newPage();
    await guest.addInitScript(() => localStorage.setItem("rh_guest_email", "previous-client@example.com"));
    await guest.goto("/guest/join");
    await guest.getByLabel("Email address").fill(guestEmail);
    await guest.getByRole("button", { name: "Join Meeting", exact: true }).click();
    await expect(guest.getByText("Choose your appointment:")).toBeVisible();
    await expect(guest.getByRole("button", { name: /Expired QA appointment/ })).toHaveCount(0);
    await guest.getByRole("button", { name: /First QA appointment/ }).click();
    await expect(guest).toHaveURL(new RegExp(`/guest/meeting/${first.uid}$`));
    await expect(guest.getByText("You are in the waiting room. Your host must admit you before you can join.")).toBeVisible();
    const before = await guestContext.request.get(`/guest/meeting/${first.uid}/room`);
    const beforeHtml = await before.text();
    expect(beforeHtml.includes("You must be admitted")).toBe(true);
    expect(beforeHtml.includes(first.room)).toBe(false);

    await page.goto("/login");
    await page.getByLabel("Email address").fill(world.administrator.email);
    await page.getByLabel("Password").fill("TestPassw0rd!never-used-in-production");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 15000 });
    await page.goto("/meetings");
    await page.getByRole("button", { name: "Admit Client", exact: true }).click();
    // There are no guest clicks after admission; the existing guest tab must navigate.
    await expect(guest).toHaveURL(new RegExp(`/guest/meeting/${first.uid}/room$`), { timeout: 15000 });
    await expect(guest.getByTestId("qa-provider-room")).toContainText(first.room);
    await expect(guest.getByRole("link", { name: "Join Meeting Now" })).toHaveCount(0);
    expect(guestContext.pages()).toEqual([guest]);
    const after = await guestContext.request.get(`/guest/meeting/${first.uid}/room`);
    expect((await after.text()).includes(first.room)).toBe(true);
    // Refresh obtains guarded room access, and guest leave must not force reentry.
    await guest.reload();
    await expect(guest.getByTestId("qa-provider-room")).toContainText(first.room);
    await guest.getByRole("button", { name: "Leave meeting", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "You left the meeting" })).toBeVisible();
    await guest.waitForTimeout(6000);
    await expect(guest.getByRole("heading", { name: "You left the meeting" })).toBeVisible();
    await expect(guest.getByTestId("qa-provider-room")).toHaveCount(0);
    await guest.getByRole("link", { name: "Back to your booking" }).click();
    await expect(guest).toHaveURL(new RegExp(`/guest/meeting/${first.uid}/room$`), { timeout: 15000 });
    await expect(guest.getByTestId("qa-provider-room")).toContainText(first.room);
    expect(guestContext.pages()).toEqual([guest]);
    const { data: next } = await admin.from("meetings").select("status").eq("id", second.id).single();
    expect(next?.status).toBe("scheduled");
    const { error: endError } = await world.administrator.client.from("meetings").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", first.id);
    expect(endError).toBeNull();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible({ timeout: 15000 });
    await expect(guest.getByTestId("qa-provider-room")).toHaveCount(0);
    await guest.reload();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible();
    const ended = await guestContext.request.get(`/guest/meeting/${first.uid}/room`);
    expect((await ended.text()).includes(first.room)).toBe(false);
    await guest.goto(`/guest/meeting/${oldUid}`);
    await expect(guest.getByRole("heading", { name: "Meeting Expired" })).toBeVisible();
  } finally { await guestContext.close(); }
});

test("Admit & Join opens the host's matching room while the guest enters automatically in one tab", async ({ page, browser, baseURL }) => {
  const guestContext = await browser.newContext({ baseURL });
  try {
    await installConferenceStub(guestContext);
    await installConferenceStub(page.context());
    const guest = await guestContext.newPage();
    await guest.goto(`/guest/meeting/${second.uid}`);
    await expect(guest.getByText("You are in the waiting room. Your host must admit you before you can join.")).toBeVisible();
    await page.goto("/login");
    await page.getByLabel("Email address").fill(world.administrator.email);
    await page.getByLabel("Password").fill("TestPassw0rd!never-used-in-production");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 15000 });
    await page.goto("/meetings");
    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Admit & Join Meeting", exact: true }).click();
    const host = await popup;
    await expect(host).toHaveURL(new RegExp(`/meetings/${second.id}$`), { timeout: 15000 });
    await expect(guest).toHaveURL(new RegExp(`/guest/meeting/${second.uid}/room$`), { timeout: 15000 });
    await expect(host.getByTestId("qa-provider-room")).toContainText(second.room);
    await expect(guest.getByTestId("qa-provider-room")).toContainText(second.room);
    expect(guestContext.pages()).toEqual([guest]);
    // The actual host action persists Ended; the provider command is simulated.
    await host.getByRole("button", { name: "End Meeting for All", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible({ timeout: 15000 });
    const { data: ended } = await admin.from("meetings").select("status, ended_at").eq("id", second.id).single();
    expect(ended?.status).toBe("ended");
    expect(ended?.ended_at).toBeTruthy();
    await guest.reload();
    await expect(guest.getByRole("heading", { name: "Meeting unavailable" })).toBeVisible();
    await expect(guest.getByTestId("qa-provider-room")).toHaveCount(0);
    await host.close();
  } finally { await guestContext.close(); }
});
