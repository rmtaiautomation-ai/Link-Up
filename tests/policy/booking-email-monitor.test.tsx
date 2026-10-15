// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ role: "administrator", error: null as unknown, rows: [] as Array<Record<string, unknown>>, db: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed", membership: { role: state.role, orgId: "org-a" } }) }));
vi.mock("@/lib/booking-email/config", () => ({ bookingEmailSetupStatus: () => ({ mode: "off", ready: false, message: "Email sending is off." }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => {
  state.db(); const query = { select: () => query, eq: () => query, order: () => query,
    limit: async () => ({ data: state.rows, error: state.error }) };
  return { from: () => query };
} }));
import Page from "@/app/(app)/settings/booking-emails/page";
beforeEach(() => { state.role = "administrator"; state.error = null; state.rows = []; vi.clearAllMocks(); });
afterEach(cleanup);

test("administrator sees clear off mode and an empty delivery record", async () => {
  render(await Page()); expect(screen.getByRole("heading", { name: "Booking email delivery" })).toBeTruthy();
  expect(screen.getByText(/Email sending is off/)).toBeTruthy(); expect(screen.getByText("No booking email jobs recorded yet.")).toBeTruthy();
});
test("member cannot load job storage or delivery data", async () => {
  state.role = "team_member"; render(await Page());
  expect(screen.getByText(/Only administrators/)).toBeTruthy(); expect(state.db).not.toHaveBeenCalled();
});
test("a missing migration shows setup guidance without a page crash or raw database error", async () => {
  state.error = { message: "private database response" }; render(await Page());
  expect(screen.getByRole("alert").textContent).toContain("database setup");
  expect(screen.queryByText("private database response")).toBeNull();
});
test("provider acceptance is distinguished from actual mail-server delivery", async () => {
  state.rows = ["accepted", "delivered"].map((status, i) => ({ id: `${i}`, kind: i ? "updated" : "confirmation", status,
    due_at: "2026-10-30T08:00:00Z", sent_at: "2026-10-15T08:00:00Z", attempts: 1, last_error: null, meetings: { title: "QA consultation" } }));
  render(await Page()); expect(screen.getByText("Accepted by email service")).toBeTruthy();
  expect(screen.getByText("Delivered to mail server")).toBeTruthy(); expect(screen.getByText("Updated details")).toBeTruthy();
});
