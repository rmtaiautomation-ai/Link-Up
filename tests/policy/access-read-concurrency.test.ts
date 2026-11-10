import { beforeEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ started: [] as string[], profile: null as any, membership: null as any, permissions: vi.fn() }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: { id: "user", email: "qa@example.com" } } }) },
  from: (table: string) => { const q = { select: () => q, eq: () => q, is: () => q, maybeSingle: () => { state.started.push(table); return table === "profiles" ? state.profile : state.membership; } }; return q; },
  rpc: state.permissions,
}) }));
import { getAccessState } from "@/lib/auth/access";
beforeEach(() => { state.started = []; state.permissions.mockReset().mockResolvedValue({ data: ["calls.start"], error: null }); });

test("profile and membership start independently while permissions wait for both verified reads", async () => {
  let profile!: (value: unknown) => void, member!: (value: unknown) => void;
  state.profile = new Promise(resolve => { profile = resolve; });
  state.membership = new Promise(resolve => { member = resolve; });
  const result = getAccessState();
  await vi.waitFor(() => expect(state.started).toEqual(["profiles", "org_members"]));
  expect(state.permissions).not.toHaveBeenCalled();
  profile({ data: null });
  await Promise.resolve(); expect(state.permissions).not.toHaveBeenCalled();
  member({ data: { id: "member", org_id: "org", role: "team_member", organizations: { name: "QA" } }, error: null });
  const access = await result;
  expect(access.kind).toBe("allowed");
  if (access.kind === "allowed") expect(access.viewer.email).toBe("qa@example.com");
  expect(state.permissions).toHaveBeenCalledWith("current_permissions", { p_org_id: "org" });
});

test("a membership failure still fails closed even when the profile read succeeds", async () => {
  state.profile = Promise.resolve({ data: { email: "qa@example.com" } });
  state.membership = Promise.resolve({ data: null, error: { code: "failed" } });
  await expect(getAccessState()).rejects.toThrow("Could not verify organization access");
  expect(state.permissions).not.toHaveBeenCalled();
});
