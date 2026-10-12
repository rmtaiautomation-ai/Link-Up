import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: "administrator",
  enrolled: null as string | null,
  currentLevel: "aal1",
  nextLevel: "aal1",
  aalError: false,
  signedIn: true,
}));

vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.signedIn ? { id: "qa-user", email: "qa@example.com" } : null } }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: state.aalError ? null : { currentLevel: state.currentLevel, nextLevel: state.nextLevel },
          error: state.aalError ? { message: "Verification unavailable" } : null,
        }),
      },
    },
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        is: () => query,
        maybeSingle: async () => ({ data: table === "profiles"
          ? { email: "qa@example.com", full_name: "QA User", avatar_url: null }
          : { id: "qa-member", org_id: "qa-org", role: state.role, mfa_enrolled_at: state.enrolled, organizations: { name: "QA" } } }),
      };
      return query;
    },
    rpc: async () => ({ data: [], error: null }),
  }),
}));

import { getAccessState } from "@/lib/auth/access";

beforeEach(() => {
  Object.assign(state, { role: "administrator", enrolled: null, currentLevel: "aal1", nextLevel: "aal1", aalError: false, signedIn: true });
});

describe("Module 12 mandatory MFA", () => {
  test.each(["administrator", "primary_admin"])("%s without MFA must enroll before application access", async (role) => {
    state.role = role;
    expect((await getAccessState()).kind).toBe("mfa-required");
  });

  test("an enrolled administrator must complete the challenge for an aal1 session", async () => {
    state.enrolled = "2026-10-01T00:00:00Z";
    state.nextLevel = "aal2";
    expect((await getAccessState()).kind).toBe("mfa-challenge");
  });

  test("an administrator with a verified aal2 session has access", async () => {
    state.enrolled = "2026-10-01T00:00:00Z";
    state.currentLevel = "aal2";
    state.nextLevel = "aal2";
    expect((await getAccessState()).kind).toBe("allowed");
  });

  test.each(["team_leader", "team_member"])("%s is not forced to enroll", async (role) => {
    state.role = role;
    expect((await getAccessState()).kind).toBe("allowed");
  });

  test("an optionally enrolled team member must also complete their challenge", async () => {
    state.role = "team_member";
    state.nextLevel = "aal2";
    expect((await getAccessState()).kind).toBe("mfa-challenge");
  });

  test("assurance-level failure does not grant administrator access", async () => {
    state.enrolled = "2026-10-01T00:00:00Z";
    state.aalError = true;
    expect((await getAccessState()).kind).not.toBe("allowed");
  });

  test("an unauthenticated caller remains signed out", async () => {
    state.signedIn = false;
    expect((await getAccessState()).kind).toBe("signed-out");
  });
});
