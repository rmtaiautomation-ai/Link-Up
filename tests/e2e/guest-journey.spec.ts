import { expect, test } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";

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
  // No provider conference is created: room-route responses are inspected through HTTP only.
  const guestContext = await browser.newContext({ baseURL });
  try {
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
    await expect(guest.getByRole("link", { name: "Join Meeting Now" })).toBeVisible({ timeout: 15000 });
    const after = await guestContext.request.get(`/guest/meeting/${first.uid}/room`);
    expect((await after.text()).includes(first.room)).toBe(true);
    const { data: next } = await admin.from("meetings").select("status").eq("id", second.id).single();
    expect(next?.status).toBe("scheduled");
    const { error: endError } = await world.administrator.client.from("meetings").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", first.id);
    expect(endError).toBeNull();
    await expect(guest.getByRole("heading", { name: "Meeting Ended" })).toBeVisible({ timeout: 15000 });
    const ended = await guestContext.request.get(`/guest/meeting/${first.uid}/room`);
    expect((await ended.text()).includes(first.room)).toBe(false);
    await guest.goto(`/guest/meeting/${oldUid}`);
    await expect(guest.getByRole("heading", { name: "Meeting Expired" })).toBeVisible();
  } finally { await guestContext.close(); }
});
