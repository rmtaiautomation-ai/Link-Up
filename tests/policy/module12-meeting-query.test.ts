import { expect, test, vi } from "vitest";
const mutations = vi.hoisted(() => [] as unknown[]);
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed", viewer: { userId: "qa-host", email: "qa@example.com" }, membership: { orgId: "qa-org", role: "team_member" } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => {
  const query = { update: (value: unknown) => { mutations.push(value); return query; }, eq: () => query, in: () => query, lt: async () => ({ error: null }) };
  return query;
} }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: () => {
  const row = { id: "qa-meeting", org_id: "qa-org", host_id: "qa-host", status: "active", meeting_type: "team_meeting", team_id: "qa-team", created_at: new Date(Date.now() - 10_800_000).toISOString(), starts_at: new Date(Date.now() - 10_800_000).toISOString(), ends_at: new Date().toISOString(), ended_at: null };
  let filtered = false;
  const query = {
    select: () => query, in: () => query, eq: () => query, order: () => query,
    gte: () => { filtered = true; return query; },
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: filtered ? [] : [row], error: null }).then(resolve),
  };
  return query;
} }) }));
import { getActiveMeetings } from "@/lib/meetings/queries";
test("reading the meeting list cannot bulk-end meetings through a service role", async () => {
  await getActiveMeetings();
  expect(mutations).toHaveLength(0);
});
test("an explicitly active meeting remains available until actually ended", async () => {
  expect((await getActiveMeetings()).map((meeting) => meeting.id)).toContain("qa-meeting");
});
