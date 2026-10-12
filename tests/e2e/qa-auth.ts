import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/** Generates a real RFC 6238 code; secrets and sessions remain in worker memory. */
export function totp(secret: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "").toUpperCase()]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

const factors = new Map<string, { id: string; secret: string }>();

/** Real password and MFA authentication for dedicated QA identities only. */
export async function signInQa(page: Page, email: string, password: string) {
  if (!/^demo\.[a-z]+@example\.com$/.test(email) && !/^rh-test-[\w-]+@example\.com$/.test(email)) {
    throw new Error("Browser fixture authentication is restricted to dedicated QA identities.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const client = createClient(url, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError || !signedIn.user || !signedIn.session) throw new Error(`QA sign-in failed: ${signInError?.code ?? "missing session"}`);
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data: membership } = await admin.from("org_members").select("role")
    .eq("user_id", signedIn.user.id).is("removed_at", null).maybeSingle();
  let session = signedIn.session;
  if (membership && ["primary_admin", "administrator"].includes(membership.role)) {
    let factor = factors.get(email);
    if (!factor) {
      // A restarted worker cannot recover a TOTP secret. Reset factors ONLY for
      // this explicitly allowlisted QA account, then authenticate a new factor.
      const { data: existing, error: listError } = await admin.auth.admin.mfa.listFactors({ userId: signedIn.user.id });
      if (listError) throw new Error("Could not inspect QA MFA factors.");
      for (const previous of existing.factors) {
        const { error } = await admin.auth.admin.mfa.deleteFactor({ userId: signedIn.user.id, id: previous.id });
        if (error) throw new Error("Could not reset a QA MFA factor.");
      }
      const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Module 12 QA" });
      if (error || !data) throw new Error("Could not enroll QA MFA.");
      factor = { id: data.id, secret: data.totp.secret };
      factors.set(email, factor);
    }
    const { data: verified, error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.secret) });
    if (error || !verified) throw new Error(`QA MFA verification failed: ${error?.code ?? "missing session"}`);
    const { error: markError } = await client.rpc("mark_mfa_enrolled");
    if (markError) throw new Error("Could not mark verified QA MFA enrollment.");
    const { data: refreshed } = await client.auth.getSession();
    if (!refreshed.session) throw new Error("QA MFA session missing.");
    session = refreshed.session;
  }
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
