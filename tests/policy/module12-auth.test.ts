import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: "administrator", signedIn: true, membership: true,
  status: "active", removed: false, membershipError: false, permissionsError: false,
  classifiedStatus: null as string | null,
}));
const assurance = vi.hoisted(() => vi.fn(() => { throw new Error("MFA must not be queried"); }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.signedIn ? { id: "qa-user", email: "qa@example.com" } : null } }),
      mfa: { getAuthenticatorAssuranceLevel: assurance },
    },
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters[key] = value; return query; },
        is: (key: string, value: unknown) => { filters[key] = value; return query; },
        maybeSingle: async () => table === "profiles"
          ? { data: { email: "qa@example.com", full_name: "QA User", avatar_url: null }, error: null }
          : { data: state.membership && filters.status === state.status && filters.removed_at === null && !state.removed
              ? { id: "qa-member", org_id: "qa-org", role: state.role, organizations: { name: "QA" } } : null,
            error: state.membershipError ? { code: "database_unavailable" } : null },
      };
      return query;
    },
    rpc: async (name: string) => name === "my_membership_status"
      ? { data: state.classifiedStatus, error: null }
      : { data: ["members.invite"], error: state.permissionsError ? { code: "database_unavailable" } : null },
  }),
}));
import { getAccessState } from "@/lib/auth/access";

beforeEach(() => {
  Object.assign(state, { role: "administrator", signedIn: true, membership: true, status: "active", removed: false,
    membershipError: false, permissionsError: false, classifiedStatus: null });
  assurance.mockClear();
});

describe("Module 12 approved-member access without platform MFA", () => {
  test.each(["primary_admin", "administrator", "team_leader", "team_member"])("active %s has access without an MFA query", async (role) => {
    state.role = role;
    const access = await getAccessState();
    expect(access.kind).toBe("allowed");
    if (access.kind === "allowed") expect(access.membership.permissions).toEqual(["members.invite"]);
    expect(assurance).not.toHaveBeenCalled();
  });
  test("an unauthenticated caller remains signed out", async () => {
    state.signedIn = false;
    expect((await getAccessState()).kind).toBe("signed-out");
  });
  test("an authenticated nonmember has no access", async () => {
    state.membership = false;
    expect((await getAccessState()).kind).toBe("no-membership");
  });
  test("an invited membership is pending rather than allowed", async () => {
    state.status = "invited"; state.classifiedStatus = "invited";
    expect((await getAccessState()).kind).toBe("pending-invitation");
  });
  test("a suspended membership is disabled rather than allowed", async () => {
    state.status = "suspended"; state.classifiedStatus = "suspended";
    expect((await getAccessState()).kind).toBe("account-disabled");
  });
  test("a removed membership has no access", async () => {
    state.removed = true;
    expect((await getAccessState()).kind).toBe("no-membership");
  });
  test("membership database errors fail closed", async () => {
    state.membershipError = true;
    await expect(getAccessState()).rejects.toThrow("Could not verify organization access");
  });
  test("permission database errors fail closed", async () => {
    state.permissionsError = true;
    await expect(getAccessState()).rejects.toThrow("Could not verify account permissions");
  });
});
