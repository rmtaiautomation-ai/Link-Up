"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/**
 * Sign-in and sign-out.
 *
 * Error messages are deliberately uniform for wrong-password and unknown-email: telling
 * a stranger which of the two they got wrong turns the login form into a tool for
 * discovering who has an account here.
 */

export type SignInState = { error: string | null };

const GENERIC_CREDENTIALS_ERROR = "We couldn't sign you in. Check your email and password. If you haven't been given access, contact your administrator.";

export async function signInWithPassword(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");

  if (!email || !password) {
    return { error: "Enter your email address and password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Supabase distinguishes an unconfirmed address, which is safe to say plainly:
    // the person already proved they control it by signing up.
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email address first — check your inbox for the link." };
    }
    return { error: GENERIC_CREDENTIALS_ERROR };
  }

  // Membership is checked by the app layout, not here. Authenticating successfully does
  // not mean you may use the application.
  redirect(safeNext(next) as Route);
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = String(formData.get("next") ?? "/");
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext(next))}`,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  });

  if (error || !data.url) {
    redirect(`/login?error=${encodeURIComponent("Google sign-in is unavailable right now.")}`);
  }

  redirect(data.url as Route);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // Match the existing global sign-out scope. A missing migration must not block logout.
  // Session deletion also cascades subscriptions, so old access JWTs cannot re-enrol.
  try { await supabase.rpc("disable_call_push", { p_endpoint: null }); }
  catch { console.warn("Call notification cleanup unavailable; revoking authentication sessions."); }
  await supabase.auth.signOut();
  // Clear browser credentials and revoke refresh sessions. Already-issued access
  // JWTs remain valid until expiry; immediate REST revocation needs an additional
  // session check in the data authorization layer.
  redirect("/login");
}

/**
 * Only ever redirect within this application. An attacker-supplied `next` of
 * `https://evil.example` would otherwise turn our login page into an open redirect.
 *
 * The `as Route` casts at the call sites are safe precisely because of this function:
 * the value is a runtime string, but it is guaranteed to be a same-origin path.
 */
function safeNext(next: string): string {
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}
