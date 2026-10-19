import { describe, expect, test, vi, beforeEach } from "vitest";

// Mock Supabase admin
let mockClients: any[] = [];
let mockMeetings: any[] = [];

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === "clients") {
        return {
          select: vi.fn(() => ({
            ilike: vi.fn((col: string, val: string) => {
              const matches = mockClients.filter(
                (c) => c.email.toLowerCase() === val.replace(/\\([\\%_])/g, "$1").toLowerCase()
              ).map((c) => ({ org_id: "org-a", ...c }));
              return Promise.resolve({ data: matches, error: null });
            }),
          })),
        };
      }
      if (table === "meetings") {
        let rows = mockMeetings.map((m) => ({ org_id: "org-a", meeting_type: "client", ...m }));
        const query = {
          select: () => query,
          in: (column: string, values: string[]) => { rows = rows.filter((row) => values.includes(row[column])); return query; },
          eq: (column: string, value: string) => { rows = rows.filter((row) => row[column] === value); return query; },
          then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
        };
        return query;
      }
      return {};
    }),
  })),
}));

import { lookupMeetingByEmail } from "@/app/guest/actions";

describe("Client Meeting Flow — Zero Friction Join & Lookup", () => {
  beforeEach(() => {
    mockClients = [];
    mockMeetings = [];
  });

  // Original Phase 1 failures; Phase 3 must fix the behavior, not suppress the assertions.
  test("an expired waiting booking cannot displace next week's scheduled booking", async () => {
    mockClients = [{ id: "qa-client", email: "client@example.com" }];
    const now = Date.now();
    mockMeetings = [
      { id: "old", client_id: "qa-client", booking_uid: "expired-waiting", status: "waiting",
        starts_at: new Date(now - 7 * 86400000).toISOString(), ends_at: new Date(now - 7 * 86400000 + 1800000).toISOString() },
      { id: "new", client_id: "qa-client", booking_uid: "next-week", status: "scheduled",
        starts_at: new Date(now + 7 * 86400000).toISOString(), ends_at: new Date(now + 7 * 86400000 + 1800000).toISOString() },
    ];
    const result = await lookupMeetingByEmail("client@example.com");
    expect(result.bookingUid).toBe("next-week");
  });

  test("a lone expired scheduled booking cannot be returned by the fallback", async () => {
    mockClients = [{ id: "qa-client", email: "client@example.com" }];
    const now = Date.now();
    mockMeetings = [{ id: "old", client_id: "qa-client", booking_uid: "expired-scheduled", status: "scheduled",
      starts_at: new Date(now - 7 * 86400000).toISOString(), ends_at: new Date(now - 7 * 86400000 + 1800000).toISOString() }];
    const result = await lookupMeetingByEmail("client@example.com");
    expect(result.ok).toBe(false);
    expect(result.bookingUid).toBeUndefined();
  });

  test("Case-Insensitive & Whitespace Matching: Finds client when email is capitalized or has spaces", async () => {
    mockClients = [
      { id: "client-1", email: "john.doe@example.com", name: "John Doe" },
    ];
    mockMeetings = [
      {
        id: "m-1",
        client_id: "client-1",
        booking_uid: "bkg_abc123",
        status: "scheduled",
        starts_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      },
    ];

    // Client typed with mobile auto-capitalization and trailing space
    const res = await lookupMeetingByEmail("  John.Doe@Example.com  ");
    expect(res.ok).toBe(true);
    expect(res.bookingUid).toBe("bkg_abc123");
  });

  test("Rejects invalid or blank email with friendly prompt", async () => {
    const res = await lookupMeetingByEmail("   ");
    expect(res.ok).toBe(false);
    expect(res.error).toBe("Please enter a valid email address");
  });

  test("Returns actionable guidance when no client is registered with that email", async () => {
    mockClients = [];
    const res = await lookupMeetingByEmail("unregistered@example.com");
    expect(res.ok).toBe(false);
    expect(res.error).toContain("No booking found with this email");
  });

  test("Offers both a valid waiting meeting and a future booking for explicit selection", async () => {
    mockClients = [{ id: "client-2", email: "sarah@solar.com" }];
    mockMeetings = [
      {
        id: "m-future",
        client_id: "client-2",
        booking_uid: "bkg_next_week",
        status: "scheduled",
        starts_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "m-now",
        client_id: "client-2",
        booking_uid: "bkg_active_now",
        status: "waiting",
        starts_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      },
    ];

    const res = await lookupMeetingByEmail("sarah@solar.com");
    expect(res.ok).toBe(true);
    expect(res.bookingUid).toBeUndefined();
    expect(res.choices?.map((choice) => choice.bookingUid)).toEqual(["bkg_active_now", "bkg_next_week"]);
  });

  test("Lists today's and next month's eligible appointments with dates instead of guessing", async () => {
    mockClients = [{ id: "client-3", email: "alex@contractor.com" }];
    const now = Date.now();
    mockMeetings = [
      {
        id: "m-next-month",
        client_id: "client-3",
        booking_uid: "bkg_far_future",
        status: "scheduled",
        starts_at: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "m-today-now",
        client_id: "client-3",
        booking_uid: "bkg_today_now",
        status: "scheduled",
        starts_at: new Date(now + 10 * 60 * 1000).toISOString(), // 10 minutes from now
        ends_at: new Date(now + 40 * 60 * 1000).toISOString(),
      },
    ];

    const res = await lookupMeetingByEmail("alex@contractor.com");
    expect(res.ok).toBe(true);
    expect(res.choices?.map((choice) => choice.bookingUid)).toEqual(["bkg_today_now", "bkg_far_future"]);
  });

  test("Lists multiple future appointments in ascending order for the guest to choose", async () => {
    mockClients = [{ id: "client-4", email: "emma@ai.com" }];
    const now = Date.now();
    mockMeetings = [
      {
        id: "m-later",
        client_id: "client-4",
        booking_uid: "bkg_in_5_days",
        status: "scheduled",
        starts_at: new Date(now + 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "m-sooner",
        client_id: "client-4",
        booking_uid: "bkg_in_2_days",
        status: "scheduled",
        starts_at: new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ];

    const res = await lookupMeetingByEmail("emma@ai.com");
    expect(res.ok).toBe(true);
    expect(res.choices?.map((choice) => choice.bookingUid)).toEqual(["bkg_in_2_days", "bkg_in_5_days"]);
  });

  test("same email in different organizations requires the booking-specific link", async () => {
    mockClients = [{ id: "a", org_id: "org-a", email: "client@example.com" }, { id: "b", org_id: "org-b", email: "client@example.com" }];
    const result = await lookupMeetingByEmail("client@example.com");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("booking-specific link");
    expect(result.choices).toBeUndefined();
    expect(result.bookingUid).toBeUndefined();
  });

  test("an actual in-progress meeting is retained after its scheduled end", async () => {
    mockClients = [{ id: "client", email: "client@example.com" }];
    mockMeetings = [{ id: "live", client_id: "client", booking_uid: "still-live", status: "in_progress", last_activity_at: new Date(Date.now()-30_000).toISOString(),
      starts_at: new Date(Date.now() - 10800000).toISOString(), ends_at: new Date(Date.now() - 7200000).toISOString() }];
    expect((await lookupMeetingByEmail("client@example.com")).bookingUid).toBe("still-live");
  });

  test("ended_at prevents a stale waiting status from being returned", async () => {
    mockClients = [{ id: "client", email: "client@example.com" }];
    mockMeetings = [{ id: "closed", client_id: "client", booking_uid: "closed-booking", status: "waiting",
      starts_at: new Date(Date.now() + 3600000).toISOString(), ended_at: new Date().toISOString() }];
    expect((await lookupMeetingByEmail("client@example.com")).ok).toBe(false);
  });

  test("email wildcard characters match literally instead of selecting another client", async () => {
    mockClients = [{ id: "client", email: "first_last@example.com" }];
    mockMeetings = [{ id: "valid", client_id: "client", booking_uid: "correct-client", status: "scheduled", starts_at: new Date(Date.now() + 3600000).toISOString() }];
    expect((await lookupMeetingByEmail("first_last@example.com")).bookingUid).toBe("correct-client");
  });
});
