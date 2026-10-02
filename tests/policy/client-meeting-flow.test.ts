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
                (c) => c.email.toLowerCase() === val.toLowerCase()
              );
              return Promise.resolve({ data: matches, error: null });
            }),
          })),
        };
      }
      if (table === "meetings") {
        return {
          select: vi.fn(() => ({
            in: vi.fn((col1: string, val1: any[]) => ({
              in: vi.fn((col2: string, val2: any[]) => {
                const matches = mockMeetings.filter(
                  (m) => val1.includes(m.client_id) && val2.includes(m.status)
                );
                return Promise.resolve({ data: matches, error: null });
              }),
            })),
          })),
        };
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

  test("Prioritizes live meeting (waiting or in_progress) over future meetings", async () => {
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
    expect(res.bookingUid).toBe("bkg_active_now");
  });

  test("Prioritizes meeting in the active window (today) over next week", async () => {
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
    expect(res.bookingUid).toBe("bkg_today_now");
  });

  test("Picks earliest upcoming meeting (ASC) when multiple future meetings exist", async () => {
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
    expect(res.bookingUid).toBe("bkg_in_2_days");
  });
});
