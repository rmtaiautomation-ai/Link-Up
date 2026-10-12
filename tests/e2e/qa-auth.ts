import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/** Password-only authentication for dedicated QA identities; no MFA factors are changed. */
export async function signInQa(page: Page, email: string, password: string) {
  if (!/^demo\.[a-z]+@example\.com$/.test(email) && !/^rh-test-[\w-]+@example\.com$/.test(email)) {
    throw new Error("Browser fixture authentication is restricted to dedicated QA identities.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const client = createClient(url, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError || !signedIn.user || !signedIn.session) throw new Error(`QA sign-in failed: ${signInError?.code ?? "missing session"}`);
  const session = signedIn.session;
  const cookies: Array<{ name: string; value: string; options: CookieOptions }> = [];
  const ssr = createServerClient(url, publicKey, {
    cookies: { getAll: () => [], setAll: (values) => { cookies.push(...values); } },
  });
  const { error } = await ssr.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error) throw new Error("Could not serialize the QA browser session.");
  const origin = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? "3000"}`;
  await page.context().addCookies(cookies.filter((cookie) => cookie.value).map((cookie) => ({
    name: cookie.name, value: cookie.value, url: origin, secure: false,
    httpOnly: cookie.options.httpOnly,
    sameSite: cookie.options.sameSite === "strict" ? "Strict" : cookie.options.sameSite === "none" ? "None" : "Lax",
  })));
  await page.goto("/");
  await page.waitForURL("/");
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible({ timeout: 30_000 });
}
