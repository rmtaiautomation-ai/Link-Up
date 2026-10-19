import { beforeEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ mutations: [] as unknown[], row: {} as Record<string, unknown> }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed", viewer: { userId: "qa-host", email: "qa@example.com" }, membership: { orgId: "qa-org", role: "team_member" } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => {
  const query = { update: (value: unknown) => { state.mutations.push(value); return query; }, eq: () => query, in: () => query, lt: async () => ({ error: null }) };
  return query;
} }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: () => {
  const query = {
    select: () => query, in: () => query, eq: () => query, order: () => query,
    single: async () => ({data:state.row,error:null}),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [state.row], error: null }).then(resolve),
  };
  return query;
} }) }));
import { getActiveMeetings, getMeetingInfo } from "@/lib/meetings/queries";
beforeEach(() => {
  state.mutations=[];
  state.row={id:"qa-meeting",org_id:"qa-org",host_id:"qa-host",status:"active",meeting_type:"team_meeting",team_id:"qa-team",
    room_id:"qa-room",created_at:new Date(Date.now()-10800000).toISOString(),starts_at:new Date(Date.now()-10800000).toISOString(),
    ends_at:new Date(Date.now()-60000).toISOString(),ended_at:null,last_activity_at:new Date(Date.now()-30000).toISOString()};
});
test("reading the meeting list cannot bulk-end meetings through a service role", async () => {
  await getActiveMeetings();expect(state.mutations).toHaveLength(0);
});
test("recent activity preserves an actual overrun",async()=>expect((await getActiveMeetings()).map(m=>m.id)).toContain("qa-meeting"));
test("an abandoned active meeting is absent from active queries",async()=>{
  state.row.last_activity_at=null;expect(await getActiveMeetings()).toEqual([]);expect(state.mutations).toHaveLength(0);
});
test("ended_at removes a stale active status",async()=>{
  state.row.ended_at=new Date().toISOString();expect(await getActiveMeetings()).toEqual([]);
});
test("the guarded room query includes scheduled bounds and activity for expiry checks",async()=>{
  const meeting=await getMeetingInfo("qa-meeting");
  expect(meeting).toMatchObject({startsAt:state.row.starts_at,endsAt:state.row.ends_at,lastActivityAt:state.row.last_activity_at});
});
