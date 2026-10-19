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
  const cookies: Array<{ name: string; value: string; options: CookieOptions }> = [];
  const ssr = createServerClient(url, publicKey, {
    cookies: { getAll: () => [], setAll: (values) => { cookies.push(...values); } },
  });
  // Real password authentication writes its own SSR cookies in one client.
  const { data, error } = await ssr.auth.signInWithPassword({ email, password });
  if (error || !data.user || !data.session) {
    throw new Error(`QA sign-in failed: ${error?.code ?? error?.name ?? "missing session"} (status ${error?.status ?? "none"})`);
  }
  if (!cookies.some(cookie => cookie.value)) throw new Error("QA password sign-in did not write session cookies.");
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
