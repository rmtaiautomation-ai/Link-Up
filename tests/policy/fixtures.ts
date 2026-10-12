import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { totp } from "../totp";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishableKey || !secretKey) {
  throw new Error(
    "tests/policy needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and " +
      "SUPABASE_SECRET_KEY in .env.local. The secret key is required to create test users.",
  );
}

/**
 * Bypasses RLS entirely. Used only to build and tear down fixtures — never to assert
 * that a rule holds. Every security claim is proven with a real user's own token.
 */
export const admin: SupabaseClient = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/** An unauthenticated caller: exactly what a stranger with the public key gets. */
export const anon: SupabaseClient = createClient(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export type TestUser = {
  userId: string;
  email: string;
  memberId: string;
  /** A client carrying this user's real access token. */
  client: SupabaseClient;
};

export type World = {
  runId: string;
  orgAId: string;
  orgBId: string;
  orgATeamId: string;
  /** A second team in Org A, so a multi-team membership can be proven. */
  orgATeamId2: string;
  primaryAdmin: TestUser;
  administrator: TestUser;
  teamLeader: TestUser;
  teamMember: TestUser;
  suspended: TestUser;
  orgBMember: TestUser;
};

const PASSWORD = "TestPassw0rd!never-used-in-production";

async function createUserWithToken(email: string, requireMfa = false): Promise<{ userId: string; client: SupabaseClient }> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`Could not create ${email}: ${error?.message}`);

  // Sign in for real rather than forging a token: the tests must exercise the same
  // path the application uses.
  const signIn = createClient(url!, publishableKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: session, error: signInError } = await signIn.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (signInError || !session.session) {
    throw new Error(`Could not sign in ${email}: ${signInError?.message}`);
  }

  let accessToken = session.session.access_token;
  if (requireMfa) {
    const { data: factor, error: enrollError } = await signIn.auth.mfa.enroll({ factorType: "totp" });
    if (enrollError || !factor) throw new Error("Could not enroll a disposable QA MFA factor.");
    const { error: verifyError } = await signIn.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
    if (verifyError) throw new Error(`Could not verify QA MFA (${verifyError.code ?? "unknown"}).`);
    const { data: verified } = await signIn.auth.getSession();
    if (!verified.session) throw new Error("Verified QA MFA session missing.");
    accessToken = verified.session.access_token;
  }

  const client = createClient(url!, publishableKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  return { userId: data.user.id, client };
}

async function addMember(
  orgId: string,
  userId: string,
  role: string,
  status: string,
): Promise<string> {
  const { data, error } = await admin
    .from("org_members")
    .insert({ org_id: orgId, user_id: userId, role, status })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Could not add member (${role}): ${error?.message}`);
  return data.id;
}

/**
 * Builds two throwaway organizations and one user per role.
 *
 * Deliberately NOT the real Robots Helper organization: seeding a test Primary Admin
 * there would occupy the single primary_admin slot and block the real bootstrap when
 * Mike first signs in. The rules under test are per-organization, so proving them in a
 * throwaway org proves them everywhere.
 */
export async function buildWorld(): Promise<World> {
  const runId = Math.random().toString(36).slice(2, 10);

  const { data: orgs, error: orgError } = await admin
    .from("organizations")
    .insert([
      { name: `RH_TEST_A_${runId}`, slug: `rh-test-a-${runId}` },
      { name: `RH_TEST_B_${runId}`, slug: `rh-test-b-${runId}` },
    ])
    .select("id, slug");
  if (orgError || !orgs) throw new Error(`Could not create test orgs: ${orgError?.message}`);

  const orgAId = orgs.find((o) => o.slug === `rh-test-a-${runId}`)!.id;
  const orgBId = orgs.find((o) => o.slug === `rh-test-b-${runId}`)!.id;

  const { data: teams, error: teamError } = await admin
    .from("teams")
    .insert([
      { org_id: orgAId, name: `Test Team ${runId}`, slug: `test-team-${runId}` },
      { org_id: orgAId, name: `Test Team 2 ${runId}`, slug: `test-team-2-${runId}` },
    ])
    .select("id");
  if (teamError || !teams) throw new Error(`Could not create test teams: ${teamError?.message}`);

  const spec = [
    ["primaryAdmin", orgAId, "primary_admin", "active"],
    ["administrator", orgAId, "administrator", "active"],
    ["teamLeader", orgAId, "team_leader", "active"],
    ["teamMember", orgAId, "team_member", "active"],
    ["suspended", orgAId, "administrator", "suspended"],
    ["orgBMember", orgBId, "administrator", "active"],
  ] as const;

  const users: Record<string, TestUser> = {};
  for (const [name, orgId, role, status] of spec) {
    const email = `rh-test-${name.toLowerCase()}-${runId}@example.com`;
    const requireMfa = status === "active" && ["primary_admin", "administrator"].includes(role);
    const { userId, client } = await createUserWithToken(email, requireMfa);
    const memberId = await addMember(orgId, userId, role, status);
    if (requireMfa) {
      const { error } = await client.rpc("mark_mfa_enrolled");
      if (error) throw new Error(`Could not record QA MFA enrollment (${error.code}).`);
    }
    users[name] = { userId, email, memberId, client };
  }

  return {
    runId,
    orgAId,
    orgBId,
    orgATeamId: teams[0]!.id,
    orgATeamId2: teams[1]!.id,
    primaryAdmin: users.primaryAdmin!,
    administrator: users.administrator!,
    teamLeader: users.teamLeader!,
    teamMember: users.teamMember!,
    suspended: users.suspended!,
    orgBMember: users.orgBMember!,
  };
}

/**
 * Removes everything this run created.
 *
 * Deleting a Primary Admin row is refused by the protection trigger even for the secret
 * key — correctly so. Teardown therefore goes through dev_purge_test_data(), a dev-only
 * SECURITY DEFINER helper that uses the same sanctioned break-glass path as
 * transfer_primary_admin(). It is hard-coded to the rh-test-* slug and email patterns,
 * so it cannot touch the real organization.
 *
 * Install it once with: supabase/seed/dev_teardown_helper.sql
 */
export async function tearDownWorld(): Promise<void> {
  const { error } = await admin.rpc("dev_purge_test_data");
  if (error) {
    throw new Error(
      `Teardown failed: ${error.message}. Run supabase/seed/dev_teardown_helper.sql in the ` +
        `SQL Editor to install the purge helper, then re-run.`,
    );
  }
}
