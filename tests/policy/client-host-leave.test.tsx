// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ status: "in_progress", end: vi.fn(), update: undefined as undefined | ((event: unknown) => void) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/meetings/actions", () => ({ endMeeting: state.end, sweepStaleSignals: vi.fn() }));
vi.mock("@/components/meetings/useConferenceActivity", () => ({ useConferenceActivity: () => ({ onJoined: vi.fn(), onDisconnected: vi.fn(), activityError: false }) }));
vi.mock("@/components/meetings/CallingOverlay", () => ({ CallingOverlay: () => null }));
vi.mock("@/app/guest/meeting/[bookingUid]/actions", () => ({ guestCheckStatus: async () => ({ ok: true, meeting: {
  status: state.status, title: "QA client meeting", startsAt: null, timezone: "UTC", clientName: "Client",
} }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => {
  const channel = { on: (_name: unknown, _filter: unknown, callback: (event: unknown) => void) => { state.update = callback; return channel; }, subscribe: () => channel };
  const query = { select: () => query, eq: () => query, single: async () => ({ data: { status: state.status, ended_at: state.status === "ended" ? new Date().toISOString() : null } }) };
  return { channel: () => channel, removeChannel: vi.fn(), from: () => query };
} }));
vi.mock("@/components/meetings/MeetingRoom", () => ({ MeetingRoom: ({ displayName, onLeave, controls }: {
  displayName: string; onLeave: () => unknown; controls?: { isHost: boolean; onEndMeeting: () => Promise<unknown> };
}) => <section aria-label={`${displayName} audio`}>
  <button onClick={() => void onLeave()}>Leave meeting</button>
  {controls?.isHost && <button onClick={async () => { if (await controls.onEndMeeting() !== false) await onLeave(); }}>End meeting</button>}
</section> }));

import { MeetingPageClient } from "@/app/(app)/meetings/[meetingId]/MeetingPageClient";
import { GuestConferenceClient } from "@/app/guest/meeting/[bookingUid]/room/GuestConferenceClient";
const host = { dailyEndpoint: "/api/meetings/qa/conference", meetingId: "qa", roomId: "qa", displayName: "Host", email: "qa@example.com", meetingType: "client", meetingStatus: "in_progress", isHost: true };
const guest = { dailyEndpoint: "/api/guest/meetings/qa/conference", bookingUid: "qa", roomId: "qa", jwt: null, displayName: "Client" };
beforeEach(() => {
  vi.useFakeTimers(); state.status = "in_progress"; state.update = undefined;
  state.end.mockReset().mockImplementation(async () => { state.status = "ended"; state.update?.({ new: { status: "ended", ended_at: new Date().toISOString() } }); return { ok: true }; });
  vi.spyOn(window, "close").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

test("host Leave keeps the client connected through status polling and offers fresh guarded reentry", async () => {
  const hostView = render(<MeetingPageClient {...host} />);
  await act(async () => { render(<GuestConferenceClient {...guest} />); });
  await act(async () => { fireEvent.click(within(screen.getByRole("region", { name: "Host audio" })).getByRole("button", { name: "Leave meeting" })); });
  expect(state.end).not.toHaveBeenCalled(); expect(state.status).toBe("in_progress");
  expect(screen.getByRole("heading", { name: "You left the meeting" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Rejoin meeting" }).getAttribute("href")).toBe("/meetings/qa");
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  expect(screen.getByRole("region", { name: "Client audio" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Meeting unavailable" })).toBeNull();
  expect(window.close).not.toHaveBeenCalled();
  // A normal document navigation to that link remounts the guarded meeting page;
  // no cached provider credential or automatic local remount is used.
  hostView.unmount(); render(<MeetingPageClient {...host} />);
  expect(screen.getByRole("region", { name: "Host audio" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Client audio" })).toBeTruthy();
});

test("explicit host End still removes the client's room and never offers host reentry", async () => {
  render(<MeetingPageClient {...host} />);
  await act(async () => { render(<GuestConferenceClient {...guest} />); });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "End meeting" })); });
  expect(state.end).toHaveBeenCalledExactlyOnceWith("qa");
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(screen.queryByRole("region", { name: "Client audio" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Meeting unavailable" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Rejoin meeting" })).toBeNull();
});

test("a terminal update after host Leave removes the rejoin offer", async () => {
  render(<MeetingPageClient {...host} />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Leave meeting" })); });
  expect(screen.getByRole("link", { name: "Rejoin meeting" })).toBeTruthy();
  act(() => state.update?.({ new: { status: "cancelled", ended_at: null } }));
  expect(screen.queryByRole("link", { name: "Rejoin meeting" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Meeting Ended by Host" })).toBeTruthy();
});
