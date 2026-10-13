// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { GuestResult, GuestStatus } from "@/lib/meetings/guest-state";

const actions = vi.hoisted(() => ({ check: vi.fn(), access: vi.fn(), room: vi.fn() }));
vi.mock("@/app/guest/meeting/[bookingUid]/actions", () => ({ guestCheckStatus: actions.check }));
vi.mock("@/lib/meetings/guest-conference", () => ({ getGuestConferenceAccess: actions.access }));
vi.mock("@/components/meetings/MeetingRoom", () => ({ MeetingRoom: (props: { roomId: string; onLeave: () => void }) => {
  actions.room(props);
  return <div data-testid="conference">{props.roomId}<button onClick={props.onLeave}>Leave QA conference</button></div>;
} }));
import { GuestConferenceClient } from "@/app/guest/meeting/[bookingUid]/room/GuestConferenceClient";
import GuestConferencePage from "@/app/guest/meeting/[bookingUid]/room/page";

const bookingUid = "qa-lifecycle-booking";
const props = { bookingUid, roomId: "exact-host-room", jwt: "qa-guest-token", displayName: "QA client" };
const result = (status: GuestStatus): GuestResult => ({ ok: true, meeting: {
  status, title: "QA appointment", startsAt: "2026-10-19T05:30:00Z", timezone: "UTC", clientName: "QA client",
} });
async function poll() { await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); }
beforeEach(() => {
  vi.useFakeTimers();
  actions.check.mockReset().mockResolvedValue(result("in_progress"));
  actions.access.mockReset();
  actions.room.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

test("an admitted guest uses the exact guarded room with no host controls", async () => {
  await act(async () => { render(<GuestConferenceClient {...props} />); });
  expect(screen.getByTestId("conference").textContent).toContain("exact-host-room");
  const mounted = actions.room.mock.calls[0]?.[0];
  expect(mounted).toMatchObject({ roomId: props.roomId, jwt: props.jwt, email: "" });
  expect(mounted?.controls).toBeUndefined();
});

test("explicit leave stays on the left screen and ignores a pending admitted response", async () => {
  let resolveCheck!: (value: GuestResult) => void;
  actions.check.mockImplementation(() => new Promise<GuestResult>((resolve) => { resolveCheck = resolve; }));
  render(<GuestConferenceClient {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Leave QA conference" }));
  await act(async () => { resolveCheck(result("in_progress")); });
  await poll();
  expect(screen.getByRole("heading", { name: "You left the meeting" })).toBeDefined();
  expect(screen.queryByTestId("conference")).toBeNull();
  expect(actions.check).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link", { name: "Back to your booking" }).getAttribute("href")).toBe(`/guest/meeting/${bookingUid}`);
});

test.each(["ended", "cancelled", "expired"] as const)("host %s removes the conference and cannot silently reopen it", async (status) => {
  await act(async () => { render(<GuestConferenceClient {...props} />); });
  actions.check.mockResolvedValue(result(status));
  await poll();
  expect(screen.getByRole("heading", { name: "Meeting unavailable" })).toBeDefined();
  expect(screen.queryByTestId("conference")).toBeNull();
  actions.check.mockResolvedValue(result("in_progress"));
  await poll();
  expect(actions.check).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("conference")).toBeNull();
});

test.each(["denied", "network"])("a %s access failure requires deliberate reentry rather than reopening old credentials", async (kind) => {
  await act(async () => { render(<GuestConferenceClient {...props} />); });
  if (kind === "network") actions.check.mockRejectedValue(new Error("QA network failure"));
  else actions.check.mockResolvedValue({ ok: false, error: "Admission cannot be confirmed." });
  await poll();
  expect(screen.getByRole("alert")).toBeDefined();
  expect(screen.queryByTestId("conference")).toBeNull();
  actions.check.mockResolvedValue(result("in_progress"));
  await poll();
  expect(actions.check).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("conference")).toBeNull();
});

test("a late check after leaving the page cannot mount a conference again", async () => {
  let resolveCheck!: (value: GuestResult) => void;
  actions.check.mockImplementation(() => new Promise<GuestResult>((resolve) => { resolveCheck = resolve; }));
  const rendered = render(<GuestConferenceClient {...props} />);
  rendered.unmount();
  await act(async () => { resolveCheck(result("in_progress")); });
  await poll();
  expect(actions.room).toHaveBeenCalledTimes(1);
  expect(actions.check).toHaveBeenCalledTimes(1);
});

test("a room request denied by the server renders recovery without redirecting to the waiting page", async () => {
  actions.access.mockResolvedValue({ ok: false, error: "This meeting is no longer available." });
  render(await GuestConferencePage({ params: Promise.resolve({ bookingUid }) }));
  expect(actions.access).toHaveBeenCalledExactlyOnceWith(bookingUid);
  expect(screen.getByRole("heading", { name: "Meeting unavailable" })).toBeDefined();
  expect(screen.getByRole("alert").textContent).toContain("no longer available");
  expect(screen.queryByTestId("conference")).toBeNull();
  expect(actions.check).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Back to your booking" }).getAttribute("target")).toBeNull();
});
