import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Phase 7 — Definition of Done items with no prior automated coverage:
 *   "Sign Out works correctly."
 *   "A signed-out user cannot continue accessing protected application data."
 *
 * The second claim is the one worth being careful about. Clearing the cookie in the
 * browser is not the same as ending the session — a token captured before sign-out must
 * stop working against the API too, or "signed out" only means "the browser forgot",
 * which is not what the requirement asks for.
 */

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false },
});

const EMAIL = "rh-test-signout@example.com";
const PASSWORD = "FlowTest!12345";

test.beforeAll(async () => {
  const { data: org } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", "robots-helper")
    .single();
  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  await admin
    .from("org_members")
    .insert({ org_id: org!.id, user_id: data.user!.id, role: "team_member", status: "active" });
});

test.afterAll(async () => {
  await admin.rpc("dev_purge_test_data");
});

test("sign out clears the session and blocks further access — including the old token", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");

  // Capture the live access token before signing out, straight from the auth cookie
  // Supabase's browser client writes. This is what a stolen or cached token attack
  // would replay.
  const cookies = await context.cookies();
  const authCookie = cookies.find((c) => c.name.includes("-auth-token"));
  expect(authCookie, "expected a Supabase auth cookie to be set after sign-in").toBeTruthy();
  const capturedToken = extractAccessToken(authCookie!.value);
  expect(capturedToken, "could not parse an access token out of the auth cookie").toBeTruthy();

  // Sign out moved to the Settings page when the shell header was removed.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/login");

  // The browser side: cookies gone, protected routes bounce straight back to login.
  const afterCookies = await context.cookies();
  const stillPresent = afterCookies.some((c) => c.name.includes("-auth-token"));
  expect(stillPresent, "the auth cookie should be cleared after sign-out").toBe(false);

  await page.goto("/");
  await page.waitForURL(/\/login/);

  // The server side, which is the part that actually matters: replay the captured token
  // directly against Supabase, bypassing the browser and its cleared cookie entirely.
  // Supabase answers a revoked session with 403 session_not_found rather than a bare
  // 401 — that specific error code is the proof sign-out revoked the session itself,
  // not just a JWT that happens to still be technically well-formed until it expires.
  const res = await page.request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      Authorization: `Bearer ${capturedToken}`,
    },
  });
  expect(res.status(), "a token captured before sign-out must be rejected after it").toBe(403);
  const body = await res.json();
  expect(body.error_code, "expected the session itself to be gone, not just any 403").toBe(
    "session_not_found",
  );
});

/** Supabase's ssr cookie stores the session as JSON, chunked and possibly base64-prefixed. */
function extractAccessToken(cookieValue: string): string | null {
  try {
    const raw = cookieValue.startsWith("base64-")
      ? Buffer.from(cookieValue.slice(7), "base64").toString("utf8")
      : decodeURIComponent(cookieValue);
    const parsed = JSON.parse(raw);
    return (Array.isArray(parsed) ? parsed[0] : parsed.access_token) ?? null;
  } catch {
    return null;
  }
}
