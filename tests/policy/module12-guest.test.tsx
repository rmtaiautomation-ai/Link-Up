// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { GuestMeetingView } from "@/lib/meetings/guest-state";
const actions = vi.hoisted(() => ({ arrive: vi.fn(), check: vi.fn() }));
vi.mock("@/app/guest/actions", () => ({ guestArriveAtMeeting: actions.arrive }));
vi.mock("@/app/guest/meeting/[bookingUid]/actions", () => ({ guestCheckStatus: actions.check }));
import GuestMeetingClient from "@/app/guest/meeting/[bookingUid]/GuestMeetingClient";
const view: GuestMeetingView = { status: "in_progress", title: "QA appointment", startsAt: null, timezone: null, clientName: "QA client" };
beforeEach(() => {
  actions.arrive.mockReset().mockResolvedValue({ ok: true, meeting: { ...view, status: "waiting" } });
  actions.check.mockReset().mockResolvedValue({ ok: true, meeting: { ...view, status: "ended" } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
test("an admitted guest keeps checking for the host ending the meeting", async () => {
  vi.useFakeTimers();
  vi.spyOn(window, "open").mockReturnValue(null);
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={view} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
  expect(screen.queryByRole("heading", { name: "Meeting Ended" })).not.toBeNull();
  expect(screen.queryByRole("link", { name: "Join Meeting Now" })).toBeNull();
});

test("an expired booking cannot announce arrival or offer a conference link", () => {
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={{ ...view, status: "expired" }} />);
  expect(screen.getByRole("heading", { name: "Meeting Expired" })).toBeDefined();
  expect(actions.arrive).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Join Meeting Now" })).toBeNull();
});

test("an admitted guest joins the application's guarded room route, not a raw provider URL", () => {
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={view} />);
  expect(screen.getByRole("link", { name: "Join Meeting Now" }).getAttribute("href")).toBe("/guest/meeting/qa-booking/room");
});

test("a failed arrival is visible and retry confirms Waiting", async () => {
  actions.arrive.mockResolvedValueOnce({ ok: false, error: "Arrival update failed." });
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={{ ...view, status: "scheduled" }} />);
  await screen.findByText("Arrival update failed.");
  expect(screen.queryByRole("link", { name: "Join Meeting Now" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("You are in the waiting room. Your host must admit you before you can join.");
  expect(actions.arrive).toHaveBeenCalledTimes(2);
});

test("a polling error suppresses the join link rather than granting stale access", async () => {
  vi.useFakeTimers();
  actions.check.mockResolvedValue({ ok: false, error: "Booking unavailable." });
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={view} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(screen.getByRole("alert").textContent).toContain("Booking unavailable.");
  expect(screen.queryByRole("link", { name: "Join Meeting Now" })).toBeNull();
});
