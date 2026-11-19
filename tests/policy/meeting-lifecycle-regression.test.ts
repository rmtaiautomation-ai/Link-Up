import { expect, test } from "vitest";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import { guestBookingStatus } from "@/lib/meetings/guest-state";

const now = Date.parse("2026-10-19T04:00:00Z");
const end = new Date(now).toISOString();
const old = new Date(now - 120_000).toISOString();
const fresh = new Date(now - 30_000).toISOString();

test.each(["active", "in_progress"] as const)("abandoned %s is past at its scheduled end", (status) => {
  const meeting = { status, endsAt: end, lastActivityAt: null };
  expect(getMeetingDisplayStatus(meeting, now)).toBe("past");
  expect(guestBookingStatus({ status, ends_at: end }, now)).toBe("expired");
});

test.each(["active", "in_progress"] as const)("recent actual conference activity preserves an overrunning %s", (status) => {
  const meeting = { status, endsAt: end, lastActivityAt: fresh };
  expect(getMeetingDisplayStatus(meeting, now)).toBe(status);
  expect(guestBookingStatus({ status, ends_at: end, last_activity_at: fresh } as Parameters<typeof guestBookingStatus>[0], now)).toBe("in_progress");
});

test.each([null, old, "invalid", new Date(now + 60_000).toISOString()])("stale or invalid activity %s cannot keep an expired conference active", (lastActivityAt) => {
  const meeting = { status: "active" as const, endsAt: end, lastActivityAt };
  expect(getMeetingDisplayStatus(meeting, now)).toBe("past");
});

test.each(["scheduled", "waiting"] as const)("%s expires at the exact boundary, regardless of activity", (status) => {
  const meeting = { status, endsAt: "2026-10-19T12:00:00+08:00", lastActivityAt: fresh };
  expect(getMeetingDisplayStatus(meeting, now - 1)).toBe(status);
  expect(getMeetingDisplayStatus(meeting, now)).toBe("past");
});

test.each(["ended", "cancelled", "declined", "missed"] as const)("terminal %s never becomes live because of activity", (status) => {
  const meeting = { status, endsAt: end, lastActivityAt: fresh };
  expect(getMeetingDisplayStatus(meeting, now)).toBe(status);
});

test("ended_at overrides live activity and stale status", () => {
  const meeting = { status: "active" as const, endedAt: end, lastActivityAt: fresh };
  expect(getMeetingDisplayStatus(meeting, now)).toBe("ended");
});

test("ringing expires at 75 seconds and cannot be extended by activity", () => {
  const meeting = { status: "ringing" as const, createdAt: new Date(now - 75_000).toISOString(), lastActivityAt: fresh };
  expect(getMeetingDisplayStatus(meeting, now)).toBe("past");
});

test("missing or invalid scheduled bounds cannot preserve abandoned active rooms forever", () => {
  expect(getMeetingDisplayStatus({ status: "active" }, now)).toBe("past");
  expect(getMeetingDisplayStatus({ status: "active", endsAt: "invalid" }, now)).toBe("past");
});
