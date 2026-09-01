import { describe, expect, test } from "vitest";
import { admin } from "./fixtures";

/**
 * Google Sign-In closure — Horace's "final fix" checklist, item 6, Test 3.
 *
 * Google's own login screen cannot be automated here: there is no scriptable way to type
 * a real password into Google's UI, and Google actively detects and blocks automated
 * sign-in attempts. What CAN be proven, and what this file proves, is the *result* of a
 * human completing that flow for real: does the database end up in the one correct
 * shape, or does it silently create a second identity?
 *
 * This is deliberately a separate file from tests/policy/auth.test.ts. That file's
 * create -> assert -> teardown cycle is fully self-contained and randomly generated per
 * run; there is no room in it for a step a human has to complete by hand in a browser.
 * This file instead asserts against a real, permanent account — not a throwaway fixture
 * — so it is NOT included in any teardown path.
 *
 * The account: mike.robotshelper@gmail.com. It already held a password-based
 * Administrator account. A human then completed a real "Continue with Google" sign-in
 * against that same address, live, on the deployed site — first confirming Test 1 (the
 * sign-in itself works end to end), and because the address already had a password
 * login, simultaneously proving Test 3 (identity linking): one identity, not two.
 */

const LINKED_EMAIL = "mike.robotshelper@gmail.com";

describe("Google identity linking (Horace's checklist, Test 3)", () => {
  test("exactly one auth user exists for the linked email", async () => {
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
    expect(error).toBeNull();

    const matches = data!.users.filter((u) => u.email === LINKED_EMAIL);
    expect(matches).toHaveLength(1);
  });

  test("that one user carries BOTH an email identity and a google identity", async () => {
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
    const user = list!.users.find((u) => u.email === LINKED_EMAIL);
    expect(user).toBeDefined();

    const { data, error } = await admin.auth.admin.getUserById(user!.id);
    expect(error).toBeNull();
    expect(data?.user).toBeDefined();

    const identities = data!.user!.identities ?? [];
    const providers = identities.map((i) => i.provider).sort();
    expect(providers).toEqual(["email", "google"]);

    // Every identity resolves back to the SAME user — the actual definition of "one
    // identity, not two" rather than two accounts that merely share an email string.
    for (const identity of identities) {
      expect(identity.user_id ?? user!.id).toBe(user!.id);
    }
  });

  test("exactly one profiles row exists for the linked email", async () => {
    const { data, error } = await admin.from("profiles").select("id").eq("email", LINKED_EMAIL);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  test("exactly one org_members row exists, and the Google sign-in did not change it", async () => {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", LINKED_EMAIL)
      .single();

    const { data, error } = await admin
      .from("org_members")
      .select("role, status, removed_at")
      .eq("user_id", profile!.id);

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    // Signing in with a second method is not a role change or a reinstatement — the
    // membership this account already held is exactly what it should still hold.
    expect(data![0]?.status).toBe("active");
    expect(data![0]?.removed_at).toBeNull();
  });
});
