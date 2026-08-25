import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, test } from "vitest";
import { admin } from "./fixtures";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/**
 * Phase 4 — authentication proofs.
 *
 * These exercise the auth layer against the live project: one identity per person,
 * sign-in behaviour, and the account-state signal the interface uses to tell "never
 * invited" apart from "suspended".
 */

const PASSWORD = "TestPassw0rd!never-used-in-production";
const runId = Math.random().toString(36).slice(2, 10);
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

function browserClient(accessToken?: string) {
  return createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    ...(accessToken
      ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } }
      : {}),
  });
}

async function makeUser(label: string) {
  const email = `rh-test-${label}-${runId}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`create ${email}: ${error?.message}`);
  createdUserIds.push(data.user.id);
  return { userId: data.user.id, email };
}

async function signIn(email: string) {
  const { data, error } = await browserClient().auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  return { session: data.session, error };
}

afterAll(async () => {
  await admin.from("org_members").delete().in("user_id", createdUserIds);
  for (const id of createdUserIds) await admin.auth.admin.deleteUser(id);
  if (createdOrgIds.length) await admin.from("organizations").delete().in("id", createdOrgIds);
}, 120_000);

// ---------------------------------------------------------------------------
describe("one identity per person", () => {
  test("creating an auth user creates exactly one profile", async () => {
    const { userId, email } = await makeUser("identity");

    const { data } = await admin.from("profiles").select("id, email").eq("id", userId);
    expect(data ?? []).toHaveLength(1);
    expect(data?.[0]?.email).toBe(email);
  });

  test("the profile id IS the auth user id", async () => {
    const { userId } = await makeUser("sameid");
    const { data } = await admin.from("profiles").select("id").eq("id", userId).single();
    expect(data?.id).toBe(userId);
  });

  test("the same email cannot produce a second auth user", async () => {
    const { email } = await makeUser("dupe");
    const { error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    expect(error).not.toBeNull();

    const { data } = await admin.from("profiles").select("id").eq("email", email);
    expect(data ?? []).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe("email and password sign-in", () => {
  test("correct credentials return a session", async () => {
    const { email } = await makeUser("signin");
    const { session, error } = await signIn(email);
    expect(error).toBeNull();
    expect(session?.access_token).toBeTruthy();
  });

  test("a wrong password is refused", async () => {
    const { email } = await makeUser("wrongpw");
    const { data, error } = await browserClient().auth.signInWithPassword({
      email,
      password: "not-the-right-password",
    });
    expect(error).not.toBeNull();
    expect(data.session).toBeNull();
  });

  test("an unknown email is refused, and indistinguishably so", async () => {
    const { error } = await browserClient().auth.signInWithPassword({
      email: `rh-test-nobody-${runId}@example.com`,
      password: PASSWORD,
    });
    expect(error).not.toBeNull();
    // Same code as a wrong password: the form must not reveal who has an account.
    expect(error?.code).toBe("invalid_credentials");
  });
});

// ---------------------------------------------------------------------------
describe("account state signal", () => {
  test("a user with no membership gets no status", async () => {
    const { email } = await makeUser("nomember");
    const { session } = await signIn(email);
    const { data } = await browserClient(session!.access_token).rpc("my_membership_status");
    expect(data).toBeNull();
  });

  test("an invited member is reported as invited", async () => {
    const { data: org } = await admin
      .from("organizations")
      .insert({ name: `RH_TEST_A_auth_${runId}`, slug: `rh-test-a-auth-${runId}` })
      .select("id")
      .single();
    createdOrgIds.push(org!.id);

    const { userId, email } = await makeUser("invited");
    await admin
      .from("org_members")
      .insert({ org_id: org!.id, user_id: userId, role: "team_member", status: "invited" });

    const { session } = await signIn(email);
    const { data } = await browserClient(session!.access_token).rpc("my_membership_status");
    expect(data).toBe("invited");
  });

  test("a suspended member is reported as suspended, and still reads nothing", async () => {
    const { data: org } = await admin
      .from("organizations")
      .insert({ name: `RH_TEST_A_susp_${runId}`, slug: `rh-test-a-susp-${runId}` })
      .select("id")
      .single();
    createdOrgIds.push(org!.id);

    const { userId, email } = await makeUser("suspended");
    await admin
      .from("org_members")
      .insert({ org_id: org!.id, user_id: userId, role: "administrator", status: "suspended" });

    const { session } = await signIn(email);
    const client = browserClient(session!.access_token);

    const { data: status } = await client.rpc("my_membership_status");
    expect(status).toBe("suspended");

    // The status is a signal for the interface, not a grant. RLS still returns nothing.
    const { data: rows } = await client.from("org_members").select("id");
    expect(rows ?? []).toHaveLength(0);
  });

  test("my_membership_status cannot be asked about another person", async () => {
    const { userId: victimId } = await makeUser("victim");
    const { email } = await makeUser("nosy");
    const { session } = await signIn(email);

    // The function takes no arguments; passing one is rejected outright rather than
    // quietly ignored, so there is no way to point it at someone else.
    const { error } = await browserClient(session!.access_token).rpc("my_membership_status", {
      p_user_id: victimId,
    });
    expect(error).not.toBeNull();
  });

  test("an anonymous caller cannot call my_membership_status", async () => {
    const { error } = await browserClient().rpc("my_membership_status");
    expect(error).not.toBeNull();
  });
});
