// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { GuestMeetingView, GuestResult, GuestStatus } from "@/lib/meetings/guest-state";

const actions = vi.hoisted(() => ({ arrive: vi.fn(), check: vi.fn(), replace: vi.fn() }));
const router = { replace: actions.replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/guest/actions", () => ({ guestArriveAtMeeting: actions.arrive }));
vi.mock("@/app/guest/meeting/[bookingUid]/actions", () => ({ guestCheckStatus: actions.check }));
import GuestMeetingClient from "@/app/guest/meeting/[bookingUid]/GuestMeetingClient";

const bookingUid = "qa-auto-entry-booking";
const roomPath = `/guest/meeting/${bookingUid}/room`;
const view = (status: GuestStatus): GuestMeetingView => ({ status, title: "QA client appointment",
  startsAt: "2026-10-19T05:30:00Z", timezone: "Asia/Manila", clientName: "QA client" });
const result = (status: GuestStatus): GuestResult => ({ ok: true, meeting: view(status) });
async function poll(times = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(5000 * times); });
}
beforeEach(() => {
  vi.useFakeTimers();
  actions.replace.mockReset();
  actions.arrive.mockReset().mockResolvedValue(result("waiting"));
  actions.check.mockReset().mockResolvedValue(result("waiting"));
  vi.spyOn(window, "open").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

test("an initially admitted guest replaces the current tab with the exact guarded room", () => {
  render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
  expect(window.open).not.toHaveBeenCalled();
});

test("host admission observed by polling triggers entry without a guest click", async () => {
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  expect(actions.replace).not.toHaveBeenCalled();
  actions.check.mockResolvedValue(result("in_progress"));
  await poll();
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
  expect(window.open).not.toHaveBeenCalled();
});

test("an arrival response confirming concurrent admission uses the same automatic entry", async () => {
  actions.arrive.mockResolvedValue(result("in_progress"));
  await act(async () => { render(<GuestMeetingClient meeting={view("scheduled")} bookingUid={bookingUid} />); });
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
});

test("repeated admitted poll responses do not issue duplicate navigation", async () => {
  actions.check.mockResolvedValue(result("in_progress"));
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  await poll(3);
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
  expect(window.open).not.toHaveBeenCalled();
});

test("admission shows a connecting transition instead of asking for another join click", () => {
  render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  expect(screen.queryByRole("link", { name: "Join Meeting Now" })).toBeNull();
  expect(screen.getByText(/Connecting to your meeting/i)).toBeDefined();
});

test.each(["scheduled", "waiting"] as const)("%s guests cannot automatically enter before admission", async (status) => {
  render(<GuestMeetingClient meeting={view(status)} bookingUid={bookingUid} />);
  await poll();
  expect(actions.replace).not.toHaveBeenCalled();
  expect(window.open).not.toHaveBeenCalled();
});

test.each(["ended", "cancelled", "expired"] as const)("%s bookings do not poll or navigate into a room", async (status) => {
  render(<GuestMeetingClient meeting={view(status)} bookingUid={bookingUid} />);
  await poll();
  expect(actions.check).not.toHaveBeenCalled();
  expect(actions.arrive).not.toHaveBeenCalled();
  expect(actions.replace).not.toHaveBeenCalled();
});

test("failed status verification shows its error without navigating", async () => {
  actions.check.mockResolvedValue({ ok: false, error: "Unable to confirm admission." });
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  await poll();
  expect(screen.getByRole("alert").textContent).toContain("Unable to confirm admission.");
  expect(actions.replace).not.toHaveBeenCalled();
});

test("a status network exception does not release a waiting guest", async () => {
  actions.check.mockRejectedValue(new Error("QA network interrupted"));
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  await poll();
  expect(screen.getByRole("alert")).toBeDefined();
  expect(actions.replace).not.toHaveBeenCalled();
});

test("a successful admission check after a transient error recovers automatically", async () => {
  actions.check.mockResolvedValueOnce({ ok: false, error: "Temporary connection failure." });
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  await poll();
  expect(actions.replace).not.toHaveBeenCalled();
  actions.check.mockResolvedValue(result("in_progress"));
  await poll();
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
});

test.each(["ended", "cancelled"] as const)("a booking already %s when checked does not navigate", async (status) => {
  actions.check.mockResolvedValue(result(status));
  render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  await poll();
  expect(actions.replace).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: status === "ended" ? "Meeting Ended" : "Meeting Cancelled" })).toBeDefined();
});

test("an admission response resolving after unmount cannot navigate a different page", async () => {
  let resolveCheck!: (value: GuestResult) => void;
  actions.check.mockImplementation(() => new Promise<GuestResult>((resolve) => { resolveCheck = resolve; }));
  const rendered = render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  // Start the request but leave it unresolved while the component is removed.
  act(() => { vi.advanceTimersByTime(5000); });
  rendered.unmount();
  await act(async () => { resolveCheck(result("in_progress")); });
  expect(actions.replace).not.toHaveBeenCalled();
});

test("changing bookings cannot reuse an old admitted state or a late polling response", async () => {
  let resolveCheck!: (value: GuestResult) => void;
  actions.check.mockImplementation(() => new Promise<GuestResult>((resolve) => { resolveCheck = resolve; }));
  const rendered = render(<GuestMeetingClient meeting={view("waiting")} bookingUid={bookingUid} />);
  act(() => { vi.advanceTimersByTime(5000); });
  rendered.rerender(<GuestMeetingClient meeting={view("waiting")} bookingUid="different-booking" />);
  await act(async () => { resolveCheck(result("in_progress")); });
  expect(actions.replace).not.toHaveBeenCalled();
});

test("a new booking has its own one-time navigation guard", () => {
  const rendered = render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  rendered.rerender(<GuestMeetingClient meeting={view("in_progress")} bookingUid="different-booking" />);
  expect(actions.replace.mock.calls).toEqual([[roomPath], ["/guest/meeting/different-booking/room"]]);
});

test("Strict Mode effect replay cannot navigate into the admitted room twice", () => {
  render(<React.StrictMode><GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} /></React.StrictMode>);
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
});

test("a stalled transition offers a same-tab guarded retry without automatic redirect spam", async () => {
  actions.check.mockResolvedValue(result("in_progress"));
  render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  expect(screen.queryByRole("link", { name: "Try connecting again" })).toBeNull();
  await poll(3);
  const retry = screen.getByRole("link", { name: "Try connecting again" });
  expect(retry.getAttribute("href")).toBe(roomPath);
  expect(retry.getAttribute("target")).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("taking longer");
  expect(actions.replace).toHaveBeenCalledExactlyOnceWith(roomPath);
  expect(window.open).not.toHaveBeenCalled();
});

test("a router exception becomes an accessible same-tab retry instead of crashing", async () => {
  actions.replace.mockImplementation(() => { throw new Error("QA navigation failure"); });
  render(<React.StrictMode><GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} /></React.StrictMode>);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByRole("alert").textContent).toContain("Could not open your meeting");
  expect(screen.getByRole("link", { name: "Try connecting again" }).getAttribute("href")).toBe(roomPath);
  expect(actions.replace).toHaveBeenCalledTimes(1);
});

test.each(["ended", "cancelled"] as const)("%s during a stalled transition removes the retry and stops navigation", async (status) => {
  actions.check.mockResolvedValue(result("in_progress"));
  render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  await poll(3);
  expect(screen.getByRole("link", { name: "Try connecting again" })).toBeDefined();
  actions.check.mockResolvedValue(result(status));
  await poll();
  expect(screen.queryByRole("link", { name: "Try connecting again" })).toBeNull();
  await poll(3);
  expect(actions.replace).toHaveBeenCalledTimes(1);
  expect(actions.check).toHaveBeenCalledTimes(4);
});

test("a failed recheck suppresses a stalled-navigation retry based on stale admission", async () => {
  actions.check.mockResolvedValue(result("in_progress"));
  render(<GuestMeetingClient meeting={view("in_progress")} bookingUid={bookingUid} />);
  await poll(3);
  actions.check.mockResolvedValue({ ok: false, error: "Cannot confirm current admission." });
  await poll();
  expect(screen.getByRole("alert").textContent).toContain("Cannot confirm current admission");
  expect(screen.queryByRole("link", { name: "Try connecting again" })).toBeNull();
  actions.check.mockResolvedValue(result("in_progress"));
  await poll();
  expect(screen.getByRole("link", { name: "Try connecting again" })).toBeDefined();
  expect(actions.replace).toHaveBeenCalledTimes(1);
});
