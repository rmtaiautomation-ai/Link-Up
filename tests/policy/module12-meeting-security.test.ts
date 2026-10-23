import { beforeEach, describe, expect, test, vi } from "vitest";

const fixtures = vi.hoisted(() => ({
  viewerId: "123e4567-e89b-42d3-a456-426614174001",
  member: false,
  signal: false,
  role: "team_member",
  meeting: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  zeroUpdate: false,
  closure: vi.fn(async () => ({ ok: true as boolean, error: undefined as string | undefined })),
}));
vi.mock("@/lib/daily/lifecycle", () => ({ closeSelectedDailyMeeting: fixtures.closure }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({
  getAccessState: async () => ({ kind: "allowed", viewer: { userId: fixtures.viewerId, email: "qa@example.com" }, membership: { orgId: "org-a", role: fixtures.role, permissions: [] } }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ insert: async () => ({ error: null }) }) }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const row = table === "meetings" ? fixtures.meeting
        : table === "team_members" ? (fixtures.member ? { id: "membership" } : null)
        : table === "call_signals" ? (fixtures.signal ? { id: "signal" } : null) : null;
      const builder = {
        select: () => builder,
        eq: () => builder,
        is: () => builder,
        in: () => builder,
        gt: () => builder,
        or: () => builder,
        single: async () => ({ data: row, error: row ? null : { message: "Not found" } }),
        maybeSingle: async () => ({ data: fixtures.zeroUpdate ? null : row, error: null }),
        update: (value: Record<string, unknown>) => { fixtures.updates.push(value); return builder; },
        upsert: async () => ({ error: null }),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return builder;
    },
    rpc: async () => ({ data: null, error: null }),
  }),
}));

import { getMeetingInfo } from "@/lib/meetings/queries";
import { endMeeting, joinMeeting, updateMeetingStatus } from "@/lib/meetings/actions";

beforeEach(() => {
  fixtures.viewerId = "123e4567-e89b-42d3-a456-426614174001";
  fixtures.member = false;
  fixtures.signal = false;
  fixtures.role = "team_member";
  fixtures.updates = [];
  fixtures.zeroUpdate = false;
  fixtures.closure.mockReset().mockResolvedValue({ ok: true, error: undefined });
  fixtures.meeting = {
    id: "123e4567-e89b-42d3-a456-426614174002", org_id: "org-a", room_id: "private-room",
    meeting_type: "team_meeting", team_id: "team-a", host_id: "host", status: "active",
    started_at: new Date().toISOString(), ended_at: null, created_at: new Date().toISOString(),
  };
});

describe("Module 12 meeting direct access", () => {
  test("a non-member cannot obtain a private team room through the page query", async () => {
    expect(await getMeetingInfo(String(fixtures.meeting.id))).toBeNull();
  });
  test("a non-participant cannot obtain a direct call room", async () => {
    fixtures.meeting.meeting_type = "call";
    expect(await getMeetingInfo(String(fixtures.meeting.id))).toBeNull();
  });
  test("a member can obtain their team room", async () => {
    fixtures.member = true;
    expect((await getMeetingInfo(String(fixtures.meeting.id)))?.roomId).toBe("private-room");
  });
  test("organization mismatch never grants a meeting room", async () => {
    fixtures.member = true;
    fixtures.meeting.org_id = "org-b";
    expect(await getMeetingInfo(String(fixtures.meeting.id))).toBeNull();
  });
  test.each(["cancelled", "ended", "declined", "missed"])("%s meetings cannot be joined", async (status) => {
    fixtures.member = true;
    fixtures.meeting.status = status;
    expect((await joinMeeting(String(fixtures.meeting.id))).ok).toBe(false);
  });
  test("ended_at prevents rejoining even when the status is stale", async () => {
    fixtures.member = true;
    fixtures.meeting.ended_at = new Date().toISOString();
    expect((await joinMeeting(String(fixtures.meeting.id))).ok).toBe(false);
  });
  test("a non-host cannot end a team meeting through a server action", async () => {
    fixtures.member = true;
    expect((await endMeeting(String(fixtures.meeting.id))).ok).toBe(false);
    expect(fixtures.updates).toHaveLength(0);
    expect(fixtures.closure).not.toHaveBeenCalled();
  });
  test("the host can end their meeting", async () => {
    fixtures.meeting.host_id = fixtures.viewerId;
    expect((await endMeeting(String(fixtures.meeting.id))).ok).toBe(true);
    expect(fixtures.updates.some((row) => row.status === "ended")).toBe(true);
    expect(fixtures.closure).toHaveBeenCalledWith(fixtures.meeting.org_id, fixtures.meeting.id);
  });
  test("provider closure failure is reported after app end; authorized repeated End retries", async () => {
    fixtures.meeting.host_id = fixtures.viewerId;
    fixtures.closure.mockResolvedValueOnce({ ok: false, error: "Audio closure pending." });
    expect(await endMeeting(String(fixtures.meeting.id))).toEqual({ ok: false, error: "Audio closure pending." });
    expect(fixtures.updates.some(row => row.status === "ended")).toBe(true);
    fixtures.meeting.status = "ended";
    fixtures.meeting.ended_at = new Date().toISOString();
    fixtures.updates = [];
    expect((await endMeeting(String(fixtures.meeting.id))).ok).toBe(true);
    expect(fixtures.closure).toHaveBeenCalledTimes(2);
    expect(fixtures.updates).toHaveLength(0);
  });
  test("a member cannot resurrect a cancelled meeting with a direct status update", async () => {
    fixtures.member = true;
    fixtures.meeting.status = "cancelled";
    expect((await updateMeetingStatus(String(fixtures.meeting.id), "scheduled")).ok).toBe(false);
    expect(fixtures.updates).toHaveLength(0);
  });

  test("a zero-row admission result is not reported as success", async () => {
    fixtures.role = "administrator";
    fixtures.meeting.meeting_type = "client"; fixtures.meeting.status = "waiting";
    fixtures.meeting.starts_at = new Date(Date.now() + 3600000).toISOString();
    fixtures.meeting.ends_at = new Date(Date.now() + 7200000).toISOString();
    fixtures.zeroUpdate = true;
    expect((await updateMeetingStatus(String(fixtures.meeting.id), "in_progress")).ok).toBe(false);
  });

  test("a Team Leader can admit only on their assigned team", async () => {
    fixtures.role = "team_leader";
    fixtures.meeting.meeting_type = "client"; fixtures.meeting.status = "waiting";
    fixtures.meeting.starts_at = new Date(Date.now() + 3600000).toISOString();
    fixtures.meeting.ends_at = new Date(Date.now() + 7200000).toISOString();
    expect((await updateMeetingStatus(String(fixtures.meeting.id), "in_progress")).ok).toBe(false);
    fixtures.member = true;
    expect((await updateMeetingStatus(String(fixtures.meeting.id), "in_progress")).ok).toBe(true);
  });

  test("runtime-invalid status input is rejected before mutating data", async () => {
    fixtures.meeting.host_id = fixtures.viewerId;
    expect((await updateMeetingStatus(String(fixtures.meeting.id), "bogus" as "scheduled")).ok).toBe(false);
    expect(fixtures.updates).toHaveLength(0);
  });
});
