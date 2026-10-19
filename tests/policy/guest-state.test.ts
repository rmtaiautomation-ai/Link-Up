import { expect, test } from "vitest";
import { guestBookingStatus } from "@/lib/meetings/guest-state";
const now = Date.parse("2026-10-13T06:00:00Z");
test.each(["scheduled", "waiting"])("%s booking expires when its unstarted appointment window passes", (status) => {
  expect(guestBookingStatus({ status, ends_at: "2026-10-02T06:00:00Z" }, now)).toBe("expired");
  expect(guestBookingStatus({ status, ends_at: "2026-10-19T06:00:00Z" }, now)).toBe(status);
});
test.each(["in_progress", "active"])("%s conferences with recent activity survive their scheduled end", (status) => {
  expect(guestBookingStatus({ status, ends_at: "2026-10-02T06:00:00Z", last_activity_at: new Date(now - 30_000).toISOString() }, now)).toBe("in_progress");
});
test.each(["scheduled", "waiting", "in_progress"])("ended_at overrides stale %s", (status) => {
  expect(guestBookingStatus({ status, ended_at: "2026-10-13T05:00:00Z" }, now)).toBe("ended");
});
test("missing or malformed dates cannot leave an unstarted booking permanently joinable", () => {
  expect(guestBookingStatus({ status: "waiting", ends_at: "invalid" }, now)).toBe("expired");
  expect(guestBookingStatus({ status: "scheduled" }, now)).toBe("expired");
});
test("legacy start-only appointments have a bounded one-hour fallback", () => {
  expect(guestBookingStatus({ status: "waiting", starts_at: "2026-10-13T04:00:00Z" }, now)).toBe("expired");
  expect(guestBookingStatus({ status: "waiting", starts_at: "2026-10-13T05:30:00Z" }, now)).toBe("waiting");
});
