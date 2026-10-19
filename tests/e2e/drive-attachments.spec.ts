import { expect, test, type BrowserContext } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { signInQa } from "./qa-auth";

// Real browser, real authenticated RLS and real OAuth Drive storage. No provider
// stub. Require an app-created disposable QA folder, never the production root.
let world: World;
let conversationId: string;
let token: string;
let folderId: string;
let uploadedFileId: string | null = null;
async function drive(path: string, method = "GET") {
  return fetch(`https://www.googleapis.com/drive/v3/files/${path}`, {
    method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000),
  });
}

test.beforeAll(async () => {
  test.setTimeout(120_000);
  folderId = process.env.GOOGLE_DRIVE_FOLDER_ID ?? "";
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({
      grant_type: "refresh_token", client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? "",
    }), signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) throw new Error(`QA OAuth unavailable (${tokenRes.status}); real Drive tests cannot be marked passed.`);
  token = (await tokenRes.json()).access_token;
  const folderRes = await drive(`${encodeURIComponent(folderId)}?fields=appProperties,mimeType`);
  if (!folderRes.ok) throw new Error("QA folder is inaccessible.");
  const folder = await folderRes.json();
  if (folder.appProperties?.purpose !== "rh-module12-qa" || folder.mimeType !== "application/vnd.google-apps.folder") {
    throw new Error("Real Drive test requires its disposable app-created QA folder.");
  }
  world = await buildWorld();
  const { data, error } = await admin.from("conversations").insert({ org_id: world.orgAId, kind: "direct" }).select("id").single();
  if (error || !data) throw new Error("QA conversation setup failed.");
  conversationId = data.id;
  const { error: participantError } = await admin.from("conversation_participants").insert([
    { conversation_id: conversationId, user_id: world.teamLeader.userId },
    { conversation_id: conversationId, user_id: world.teamMember.userId },
  ]);
  if (participantError) throw new Error("QA participants setup failed.");
});
test.afterAll(async () => {
  test.setTimeout(120_000);
  try {
    if (uploadedFileId) {
      const removed = await drive(encodeURIComponent(uploadedFileId), "DELETE");
      if (![204, 404].includes(removed.status)) throw new Error("QA Drive file cleanup failed.");
    }
  } finally {
    if (world) await tearDownWorld();
  }
});

test("real Drive attachment opens for its recipient, remains private, isolates organizations and handles deletion", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  async function signedContext(email: string) {
    const context = await browser.newContext(); contexts.push(context);
    const page = await context.newPage();
    await signInQa(page, email, "TestPassw0rd!never-used-in-production");
    return { context, page };
  }
  try {
    const sender = await signedContext(world.teamLeader.email);
    const recipient = await signedContext(world.teamMember.email);
    await sender.page.goto(`/chats?c=${conversationId}`);
    await recipient.page.goto(`/chats?c=${conversationId}`);
    await expect(sender.page.getByLabel("Type your message")).toBeVisible();
    const name = `rh-qa-${world.runId}.txt`;
    const content = `Disposable attachment ${world.runId}`;
    await sender.page.locator('input[type="file"]').setInputFiles({
      name, mimeType: "text/plain", buffer: Buffer.from(content),
    });
    const link = recipient.page.getByRole("link").filter({ hasText: name });
    await expect(link).toHaveAttribute("href", /^\/api\/attachments\//, { timeout: 15_000 });
    const path = (await link.getAttribute("href"))!;
    uploadedFileId = path.split("/").at(-1)!;
    const url = new URL(path, baseURL).toString();
    const opened = await recipient.context.request.get(url);
    expect(opened.status()).toBe(200);
    expect(await opened.text()).toBe(content);
    expect(opened.headers()["cache-control"]).toBe("private, no-store");

    const metaRes = await drive(`${encodeURIComponent(uploadedFileId)}?fields=parents,permissions(type,role)`);
    expect(metaRes.status).toBe(200);
    const meta = await metaRes.json();
    expect(meta.parents).toEqual([folderId]);
    expect(meta.permissions.length).toBeGreaterThan(0);
    expect(meta.permissions.every((permission: { type: string }) => permission.type === "user")).toBe(true);

    const sameOrgOutsider = await signedContext(world.administrator.email);
    const otherOrg = await signedContext(world.orgBMember.email);
    expect((await sameOrgOutsider.context.request.get(url)).status()).toBe(404);
    expect((await otherOrg.context.request.get(url)).status()).toBe(404);
    const anonymous = await browser.newContext(); contexts.push(anonymous);
    const denied = await anonymous.request.get(url, { maxRedirects: 0 });
    expect(denied.status()).toBe(307);
    expect(denied.headers().location).toContain("/login?next=");

    expect((await drive(encodeURIComponent(uploadedFileId), "DELETE")).status).toBe(204);
    const inaccessible = await recipient.context.request.get(url);
    expect(inaccessible.status()).toBe(502);
    expect(await inaccessible.text()).toBe("Failed to retrieve file from storage.");

    const { error } = await admin.from("conversation_participants").delete()
      .eq("conversation_id", conversationId).eq("user_id", world.teamMember.userId);
    expect(error).toBeNull();
    expect((await recipient.context.request.get(url)).status()).toBe(404);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});
