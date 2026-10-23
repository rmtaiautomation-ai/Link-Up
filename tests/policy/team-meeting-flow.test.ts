import { describe, expect, test, vi, beforeEach } from "vitest";
import { getNotificationTargetHref } from "@/lib/notifications/types";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
const preparation=vi.hoisted(()=>({schedule:vi.fn(),cleanup:vi.fn()}));
vi.mock("@/lib/daily/prewarm",()=>({scheduleDailyRoomPreparation:preparation.schedule,scheduleDailyRoomCleanup:preparation.cleanup}));

const TEAM_ID = "123e4567-e89b-12d3-a456-426614174000";
const HOST_ID = "user-host-1";
const MEMBER_2_ID = "user-member-2";
const MEMBER_3_ID = "user-member-3";
const MEMBER_4_ID = "user-member-4";

// Mock Supabase storage
const mockNotifications: any[] = [];
const mockMeetings: Map<string, any> = new Map();
const mockCallSignals: Map<string, any> = new Map();
const mockProfiles: Map<string, any> = new Map();
const mockTeamMembers: any[] = [];

let mockViewer = {
  userId: HOST_ID,
  email: "host@example.com",
  fullName: "Host User",
};

const mockMembership = {
  orgId: "org-1",
  role: "member",
};

vi.mock("@/lib/auth/access", () => ({
  getAccessState: vi.fn(() =>
    Promise.resolve({
      kind: "allowed",
      viewer: mockViewer,
      membership: mockMembership,
    })
  ),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

function createQueryBuilder(table: string) {
  const filters: Array<(row: any) => boolean> = [];

  function getFiltered() {
    let rows: any[] = [];
    if (table === "meetings") rows = Array.from(mockMeetings.values());
    if (table === "call_signals") rows = Array.from(mockCallSignals.values());
    if (table === "profiles") rows = Array.from(mockProfiles.values());
    if (table === "teams") rows = [{ id: TEAM_ID, name: "Engineering", org_id: "org-1" }];
    if (table === "team_members") rows = mockTeamMembers;
    return rows.filter((r) => filters.every((f) => f(r)));
  }

  function enrich(row: any) {
    if (table === "call_signals") {
      const m = mockMeetings.get(row.meeting_id);
      return {
        ...row,
        meetings: m,
      };
    }
    return row;
  }

  const builder: any = {
    select: vi.fn(() => builder),
    eq: vi.fn((col: string, val: any) => {
      filters.push((row: any) => row[col] === val);
      return builder;
    }),
    lte: vi.fn((col: string, val: any) => {
      filters.push((row: any) => new Date(row[col]).getTime() <= new Date(val).getTime());
      return builder;
    }),
    is: vi.fn((col: string, val: any) => {
      filters.push((row: any) => row[col] === val);
      return builder;
    }),
    in: vi.fn((col: string, vals: any[]) => {
      filters.push((row: any) => vals.includes(row[col]));
      return builder;
    }),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    single: vi.fn(async () => {
      const data = getFiltered();
      if (!data[0]) return { data: null, error: { message: "Not found" } };
      return { data: enrich(data[0]), error: null };
    }),
    maybeSingle: vi.fn(async () => {
      const data = getFiltered();
      return { data: data[0] ? enrich(data[0]) : null, error: null };
    }),
    then: (resolve: any) => {
      const data = getFiltered().map(enrich);
      return Promise.resolve({ data, error: null }).then(resolve);
    },
  };

  return builder;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => ({
      insert: vi.fn((payload: any) => {
        if (table === "notifications") {
          const items = Array.isArray(payload) ? payload : [payload];
          mockNotifications.push(...items);
        }
        return Promise.resolve({ data: payload, error: null });
      }),
      select: vi.fn(() => ({
        eq: vi.fn((col: string, val: any) => ({
          single: vi.fn(() => {
            if (table === "profiles") {
              const p = mockProfiles.get(val);
              return Promise.resolve({ data: p || null, error: null });
            }
            if (table === "meetings") {
              const m = mockMeetings.get(val);
              return Promise.resolve({ data: m || null, error: null });
            }
            return Promise.resolve({ data: null, error: null });
          }),
        })),
      })),
    })),
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      rpc: vi.fn(() => Promise.resolve({ data: "conv-1", error: null })),
      from: vi.fn((table: string) => ({
        select: vi.fn(() => createQueryBuilder(table)),
        insert: vi.fn((payload: any) => {
          const items = Array.isArray(payload) ? payload : [payload];
          for (const item of items) {
            if (!item.id) item.id = crypto.randomUUID();
            if (table === "meetings") mockMeetings.set(item.id, item);
            if (table === "call_signals") {
              if (!item.created_at) item.created_at = new Date().toISOString();
              mockCallSignals.set(item.id, item);
            }
          }
          return {
            select: vi.fn(() => ({
              single: vi.fn(() => Promise.resolve({ data: items[0], error: null })),
            })),
            then: (resolve: any) => Promise.resolve({ data: items, error: null }).then(resolve),
          };
        }),
        update: vi.fn((updates: any) => {
          const filters: Array<(row: any) => boolean> = [];
          let result: any[] | null = null;
          function apply() {
            if (result) return result;
            let rows: any[] = [];
            if (table === "meetings") rows = Array.from(mockMeetings.values());
            if (table === "call_signals") rows = Array.from(mockCallSignals.values());
            result = rows.filter((r) => filters.every((f) => f(r)));
            for (const r of result) Object.assign(r, updates);
            return result;
          }
          const updater: any = {
            eq: vi.fn((col: string, val: any) => {
              filters.push((row: any) => row[col] === val);
              return updater;
            }),
            in: vi.fn((col: string, vals: any[]) => {
              filters.push((row: any) => vals.includes(row[col]));
              return updater;
            }),
            is: vi.fn((col: string, val: any) => {
              filters.push((row: any) => row[col] === val);
              return updater;
            }),
            select: vi.fn(() => updater),
            maybeSingle: vi.fn(async () => ({ data: apply()[0] ?? null, error: null })),
            then: (resolve: any) => {
              return Promise.resolve({ data: apply(), error: null }).then(resolve);
            },
          };
          return updater;
        }),
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      })),
    })
  ),
}));

import {
  createTeamMeeting,
  missCall,
  sweepStaleSignals,
  endMeeting,
  joinMeeting,
} from "@/lib/meetings/actions";

describe("Team Meeting & Notification Flow Verification", () => {
  test("repeating Start Meeting reuses the current team room", async () => {
    const first = await createTeamMeeting(TEAM_ID);
    const second = await createTeamMeeting(TEAM_ID);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(second.data?.meetingId).toBe(first.data?.meetingId);
    expect(mockMeetings.size).toBe(1);
    expect(preparation.schedule).toHaveBeenCalledOnce();
    expect(preparation.schedule).toHaveBeenCalledWith("org-1",first.data!.meetingId,HOST_ID);
  });
  beforeEach(() => {
    preparation.schedule.mockClear();preparation.cleanup.mockClear();
    mockNotifications.length = 0;
    mockMeetings.clear();
    mockCallSignals.clear();
    mockProfiles.clear();
    mockTeamMembers.length = 0;

    // Profiles
    mockProfiles.set(HOST_ID, { id: HOST_ID, full_name: "Alice (Host)" });
    mockProfiles.set(MEMBER_2_ID, { id: MEMBER_2_ID, full_name: "Bob (Member 2)" });
    mockProfiles.set(MEMBER_3_ID, { id: MEMBER_3_ID, full_name: "Charlie (Member 3)" });
    mockProfiles.set(MEMBER_4_ID, { id: MEMBER_4_ID, full_name: "Diana (Member 4 - Offline)" });

    // Team Members
    mockTeamMembers.push(
      { team_id: TEAM_ID, user_id: HOST_ID, removed_at: null },
      { team_id: TEAM_ID, user_id: MEMBER_2_ID, removed_at: null },
      { team_id: TEAM_ID, user_id: MEMBER_3_ID, removed_at: null },
      { team_id: TEAM_ID, user_id: MEMBER_4_ID, removed_at: null }
    );

    mockViewer = {
      userId: HOST_ID,
      email: "host@example.com",
      fullName: "Alice (Host)",
    };
  });

  test("1. Missed-call notification target href deep-links directly to the meeting", () => {
    const meetingId = "123e4567-e89b-12d3-a456-426614174999";
    const href = getNotificationTargetHref({
      kind: "missed_call",
      relatedType: "meeting",
      relatedId: meetingId,
    });
    expect(href).toBe(`/meetings/${meetingId}`);

    const incomingHref = getNotificationTargetHref({
      kind: "incoming_call",
      relatedType: "meeting",
      relatedId: meetingId,
    });
    expect(incomingHref).toBe(`/meetings/${meetingId}`);
  });

  test("2. Team meeting stays active and joinable when one member misses the ring", async () => {
    // Member 1 starts team meeting
    const created = await createTeamMeeting(TEAM_ID);
    expect(created.ok).toBe(true);
    expect(created.data?.meetingId).toBeDefined();

    const meetingId = created.data!.meetingId;
    const meeting = mockMeetings.get(meetingId);
    expect(meeting).toBeDefined();
    expect(meeting.status).toBe("active");

    // Member 3 ignores the call and misses it
    const member3Signal = Array.from(mockCallSignals.values()).find(
      (s) => s.callee_id === MEMBER_3_ID
    );
    expect(member3Signal).toBeDefined();

    // Member 3's banner times out -> calls missCall
    mockViewer.userId = MEMBER_3_ID;
    const missRes = await missCall(member3Signal.id);
    expect(missRes.ok).toBe(true);

    // CRITICAL: Team meeting must NOT be ended by one member missing it
    const meetingAfterMiss = mockMeetings.get(meetingId);
    expect(meetingAfterMiss.status).toBe("active");
    expect(meetingAfterMiss.ended_at).toBeNull();

    // Verify Member 3 received a missed call notification
    const m3Notification = mockNotifications.find((n) => n.user_id === MEMBER_3_ID);
    expect(m3Notification).toBeDefined();
    expect(m3Notification.kind).toBe("missed_call");
    expect(m3Notification.event_id).toBe(`missed_call:${member3Signal.id}`);

    // Member 3 can still join late via joinMeeting
    const joinRes = await joinMeeting(meetingId);
    expect(joinRes.ok).toBe(true);
  });

  test("3. Offline members reliably receive permanent missed-call notifications via sweepStaleSignals", async () => {
    // Member 1 starts team meeting
    mockViewer.userId = HOST_ID;
    const created = await createTeamMeeting(TEAM_ID);
    const meetingId = created.data!.meetingId;

    // Member 4 is offline. Their call signal was created 45 seconds ago
    const member4Signal = Array.from(mockCallSignals.values()).find(
      (s) => s.callee_id === MEMBER_4_ID
    );
    expect(member4Signal).toBeDefined();
    expect(member4Signal.status).toBe("ringing");

    // Simulate 45 seconds passed
    member4Signal.created_at = new Date(Date.now() - 45_000).toISOString();

    // Host sweeps stale signals while in the meeting
    const sweepRes = await sweepStaleSignals(meetingId);
    expect(sweepRes.ok).toBe(true);
    expect(sweepRes.sweptCount).toBeGreaterThanOrEqual(1);

    // Call signal is now marked missed
    expect(member4Signal.status).toBe("missed");

    // Member 4 has a permanent missed call notification waiting in their bell
    const m4Notification = mockNotifications.find((n) => n.user_id === MEMBER_4_ID);
    expect(m4Notification).toBeDefined();
    expect(m4Notification.kind).toBe("missed_call");
    expect(m4Notification.event_id).toBe(`missed_call:${member4Signal.id}`);
    expect(m4Notification.title).toContain("Alice (Host)");
  });

  test("4. Direct 1-to-1 call ends when missed, unlike team meetings", async () => {
    const directMeetingId = crypto.randomUUID();
    mockMeetings.set(directMeetingId, {
      id: directMeetingId,
      org_id: "org-1",
      meeting_type: "call",
      status: "ringing",
      host_id: HOST_ID,
    });

    const directSignalId = crypto.randomUUID();
    mockCallSignals.set(directSignalId, {
      id: directSignalId,
      meeting_id: directMeetingId,
      caller_id: HOST_ID,
      callee_id: MEMBER_2_ID,
      status: "ringing",
      created_at: new Date().toISOString(),
    });

    // Callee misses 1-to-1 call
    mockViewer.userId = MEMBER_2_ID;
    const missRes = await missCall(directSignalId);
    expect(missRes.ok).toBe(true);

    // For 1-to-1 call, meeting status becomes missed
    const meeting = mockMeetings.get(directMeetingId);
    expect(meeting.status).toBe("missed");
    expect(meeting.ended_at).toBeDefined();
    expect(preparation.cleanup).toHaveBeenCalledWith("org-1",directMeetingId);
  });

  test("5. Everyone is blocked only after the host selects End Meeting", async () => {
    // Host starts team meeting
    mockViewer.userId = HOST_ID;
    const created = await createTeamMeeting(TEAM_ID);
    const meetingId = created.data!.meetingId;

    // Member 2 joins
    mockViewer.userId = MEMBER_2_ID;
    const join2 = await joinMeeting(meetingId);
    expect(join2.ok).toBe(true);

    // Member 3 joins
    mockViewer.userId = MEMBER_3_ID;
    const join3 = await joinMeeting(meetingId);
    expect(join3.ok).toBe(true);

    // Host ends the meeting for all
    mockViewer.userId = HOST_ID;
    const endRes = await endMeeting(meetingId);
    expect(endRes.ok).toBe(true);

    const meeting = mockMeetings.get(meetingId);
    expect(meeting.status).toBe("ended");
    expect(meeting.ended_at).toBeDefined();

    // Now anyone trying to join late is blocked
    mockViewer.userId = MEMBER_4_ID;
    const joinLate = await joinMeeting(meetingId);
    expect(joinLate.ok).toBe(false);
    if (!joinLate.ok) {
      expect(joinLate.error).toBe("This meeting has already ended.");
    }
  });

  test("6. A scheduled meeting past its actual scheduled end is marked past", () => {
    const now = Date.now();
    expect(getMeetingDisplayStatus({
      status: "scheduled", endsAt: new Date(now - 600_000).toISOString(),
      startsAt: new Date(now - 2_400_000).toISOString(),
    }, now)).toBe("past");
  });

  test("7. A live meeting remains active beyond the old two-hour cutoff", () => {
    const now = Date.now();
    expect(getMeetingDisplayStatus({
      status: "active", endedAt: null, endsAt: new Date(now - 7_200_000).toISOString(),
      startsAt: new Date(now - 10_800_000).toISOString(), lastActivityAt: new Date(now - 30_000).toISOString(),
    }, now)).toBe("active");
  });
});
