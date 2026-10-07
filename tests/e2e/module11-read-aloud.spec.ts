import { expect, test, type Page } from "@playwright/test";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);

const TEST_PASSWORD = "FlowTest!12345";
const runId = Math.random().toString(36).slice(2, 9);
const primaryEmail = "robotshelper@gmail.com";
const grantedAdminEmail = `rh-test-module11-granted-${runId}@example.com`;
const deniedAdminEmail = `rh-test-module11-denied-${runId}@example.com`;
const teamLeaderEmail = `rh-test-module11-leader-${runId}@example.com`;
const teamMemberEmail = `rh-test-module11-member-${runId}@example.com`;
let grantedAdminMemberId = "";
let testConversationId = "";
const createdUserIds: string[] = [];
const createdMemberIds: string[] = [];

const VIEWPORTS = [
  { name: "mobile", width: 375, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 1000 },
] as const;

async function createUser(email: string) {
  const { data, error } = await service.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `Module 11 ${email.split("@")[0]}` },
  });
  if (error || !data.user) throw new Error(`Could not create ${email}: ${error?.message}`);
  createdUserIds.push(data.user.id);
  return data.user.id;
}

test.beforeAll(async () => {
  const { data: productionOrg, error: orgError } = await service
    .from("organizations")
    .select("id")
    .eq("slug", "robots-helper")
    .single();
  if (orgError || !productionOrg) throw new Error(`Robots Helper org missing: ${orgError?.message}`);

  const grantedAdminUserId = await createUser(grantedAdminEmail);
  const deniedAdminUserId = await createUser(deniedAdminEmail);
  const teamLeaderUserId = await createUser(teamLeaderEmail);
  const teamMemberUserId = await createUser(teamMemberEmail);

  const { data: adminRows, error: adminError } = await service
    .from("org_members")
    .insert([
      {
        org_id: productionOrg.id,
        user_id: grantedAdminUserId,
        role: "administrator",
        status: "active",
      },
      {
        org_id: productionOrg.id,
        user_id: deniedAdminUserId,
        role: "administrator",
        status: "active",
      },
      {
        org_id: productionOrg.id,
        user_id: teamLeaderUserId,
        role: "team_leader",
        status: "active",
      },
      {
        org_id: productionOrg.id,
        user_id: teamMemberUserId,
        role: "team_member",
        status: "active",
      },
    ])
    .select("id, user_id");
  if (adminError || !adminRows) throw new Error(`Could not create test memberships: ${adminError?.message}`);

  createdMemberIds.push(...adminRows.map((row) => row.id));
  grantedAdminMemberId = adminRows.find((row) => row.user_id === grantedAdminUserId)!.id;
  const { error: grantError } = await service.from("member_permissions").insert({
    org_member_id: grantedAdminMemberId,
    permission_key: "accessibility.read_aloud",
    granted: true,
  });
  if (grantError) throw new Error(`Could not grant Read Aloud: ${grantError.message}`);

  const { data: conversation, error: conversationError } = await service
    .from("conversations")
    .insert({ org_id: productionOrg.id, kind: "direct" })
    .select("id")
    .single();
  if (conversationError || !conversation) {
    throw new Error(`Could not create test conversation: ${conversationError?.message}`);
  }
  testConversationId = conversation.id;

  const { error: participantError } = await service.from("conversation_participants").insert([
    { conversation_id: testConversationId, user_id: grantedAdminUserId },
    { conversation_id: testConversationId, user_id: teamMemberUserId },
  ]);
  if (participantError) throw new Error(`Could not create test participants: ${participantError.message}`);

  const { error: messageError } = await service.from("messages").insert({
    conversation_id: testConversationId,
    sender_id: teamMemberUserId,
    body: "Module 11 Read Aloud browser verification message.",
    kind: "text",
  });
  if (messageError) throw new Error(`Could not create test message: ${messageError.message}`);
});

test.afterAll(async () => {
  const cleanupErrors: string[] = [];

  if (testConversationId) {
    const { error } = await service.from("conversations").delete().eq("id", testConversationId);
    if (error) cleanupErrors.push(`conversation: ${error.message}`);
  }
  if (createdMemberIds.length > 0) {
    const { error: permissionError } = await service
      .from("member_permissions")
      .delete()
      .in("org_member_id", createdMemberIds);
    if (permissionError) cleanupErrors.push(`permissions: ${permissionError.message}`);

    const { error: memberError } = await service
      .from("org_members")
      .delete()
      .in("id", createdMemberIds);
    if (memberError) cleanupErrors.push(`memberships: ${memberError.message}`);
  }
  for (const userId of createdUserIds) {
    const { error } = await service.auth.admin.deleteUser(userId);
    if (error) cleanupErrors.push(`auth user ${userId}: ${error.message}`);
  }

  if (cleanupErrors.length > 0) {
    throw new Error(`Module 11 browser-test cleanup failed: ${cleanupErrors.join("; ")}`);
  }
});

async function installSpeechMock(page: Page) {
  await page.addInitScript(() => {
    let speaking = false;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        get speaking() {
          return speaking;
        },
        paused: false,
        cancel() {
          speaking = false;
        },
        speak() {
          speaking = true;
        },
      },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        text: string;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
  });
}

async function signIn(page: Page, email: string, password = TEST_PASSWORD) {
  await installSpeechMock(page);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

async function signInWithOneTimeSession(page: Page, email: string) {
  await installSpeechMock(page);

  const { data: link, error: linkError } = await service.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkError || !link?.properties?.hashed_token) {
    throw new Error(`Could not create one-time browser session for ${email}: ${linkError?.message}`);
  }

  const verifier = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data: verified, error: verifyError } = await verifier.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyError || !verified.session) {
    throw new Error(`Could not verify one-time browser session for ${email}: ${verifyError?.message}`);
  }

  const cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }> = [];
  const serverClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => [],
        setAll: (cookies) => {
          cookiesToSet.push(...cookies);
        },
      },
    },
  );
  const { error: sessionError } = await serverClient.auth.setSession({
    access_token: verified.session.access_token,
    refresh_token: verified.session.refresh_token,
  });
  if (sessionError) throw new Error(`Could not serialize browser session: ${sessionError.message}`);

  await page.context().addCookies(
    cookiesToSet
      .filter((cookie) => cookie.value)
      .map((cookie) => ({
        name: cookie.name,
        value: cookie.value,
        url: "http://localhost:3000",
        httpOnly: cookie.options.httpOnly,
        secure: false,
        sameSite:
          cookie.options.sameSite === "strict"
            ? ("Strict" as const)
            : cookie.options.sameSite === "none"
              ? ("None" as const)
              : ("Lax" as const),
      })),
  );
  await page.goto("/");
  await page.waitForURL("/");
}

async function expectReadAloudCount(page: Page, minimum: number) {
  await expect(page.locator("[data-read-aloud-control]").first()).toBeAttached();
  expect(await page.locator("[data-read-aloud-control]").count()).toBeGreaterThanOrEqual(minimum);
}

async function expectNoReadAloud(page: Page) {
  await expect(page.locator("[data-read-aloud-control]")).toHaveCount(0);
}

async function assertNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
}

async function assertAllRenderedTargetsAre44(page: Page) {
  const readBoxes = () =>
    page.locator("[data-read-aloud-control]").evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        return {
          rendered: style.display !== "none" && rect.width > 0 && rect.height > 0,
          width: rect.width,
          height: rect.height,
        };
      }),
    );

  await expect.poll(async () => (await readBoxes()).filter((box) => box.rendered).length).toBeGreaterThan(0);
  const boxes = await readBoxes();
  const rendered = boxes.filter((box) => box.rendered);
  expect(rendered.length).toBeGreaterThan(0);
  for (const box of rendered) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
}

test.describe("Module 11 real-browser authorization matrix", () => {
  test("the database Primary Admin receives automatic access", async ({ page }) => {
    await signInWithOneTimeSession(page, primaryEmail);
    await page.goto("/settings");
    await expectReadAloudCount(page, 1);
  });

  test("an Administrator with the explicit grant receives access", async ({ page }) => {
    await signIn(page, grantedAdminEmail);
    await page.goto("/settings");
    await expectReadAloudCount(page, 1);
  });

  test("removing the Administrator grant removes every control", async ({ page }) => {
    await signIn(page, grantedAdminEmail);
    await page.goto("/settings");
    await expectReadAloudCount(page, 1);

    const { error } = await service
      .from("member_permissions")
      .update({ granted: false })
      .eq("org_member_id", grantedAdminMemberId)
      .eq("permission_key", "accessibility.read_aloud");
    if (error) throw error;

    await page.reload();
    await expectNoReadAloud(page);

    await service
      .from("member_permissions")
      .update({ granted: true })
      .eq("org_member_id", grantedAdminMemberId)
      .eq("permission_key", "accessibility.read_aloud");
  });

  test("an Administrator without the grant receives no control", async ({ page }) => {
    await signIn(page, deniedAdminEmail);
    await page.goto("/settings");
    await expectNoReadAloud(page);
  });

  for (const account of [
    { label: "Team Leader", email: teamLeaderEmail },
    { label: "Team Member", email: teamMemberEmail },
  ]) {
    test(`${account.label} receives no control`, async ({ page }) => {
      await signIn(page, account.email);
      await page.goto("/settings");
      await expectNoReadAloud(page);
    });
  }

  test("guest/client pages contain no Read Aloud control", async ({ page }) => {
    await installSpeechMock(page);
    await page.goto("/guest/join");
    await expectNoReadAloud(page);
  });
});

for (const viewport of VIEWPORTS) {
  test(`authorized area coverage at ${viewport.width}px ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await signIn(page, grantedAdminEmail);

    for (const route of [
      "/",
      "/meetings",
      "/meetings/clients",
      "/notifications",
      "/people",
      "/teams",
      "/settings",
    ]) {
      await test.step(route, async () => {
        await page.goto(route);
        await expectReadAloudCount(page, 1);
        await assertAllRenderedTargetsAre44(page);
        await assertNoHorizontalOverflow(page);

        if (viewport.width <= 768) {
          await expect(page.locator("[data-read-aloud-control]:visible").first()).toBeVisible();
        }
      });
    }

    await page.goto("/chats");
    await page.goto(`/chats?c=${testConversationId}`);
    await expectReadAloudCount(page, 1);
    await assertAllRenderedTargetsAre44(page);
    await assertNoHorizontalOverflow(page);

    const control = page.locator("[data-read-aloud-control]:visible").first();
    await control.focus();
    await control.click();
    await expect(control).toHaveAttribute("aria-label", "Stop speaking");
    await expect(control.locator("..")).toHaveAttribute("data-read-aloud-state", "speaking");
    await page.keyboard.press("Escape");
    await expect(control).toHaveAttribute("aria-label", "Read Aloud");
  });
}
