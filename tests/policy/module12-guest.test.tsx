// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
vi.mock("@/app/guest/actions", () => ({ guestArriveAtMeeting: vi.fn(async () => ({ ok: true, status: "waiting" })) }));
vi.mock("@/app/guest/meeting/[bookingUid]/actions", () => ({ guestCheckStatus: vi.fn(async () => "ended") }));
import GuestMeetingClient from "@/app/guest/meeting/[bookingUid]/GuestMeetingClient";
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
test("an admitted guest keeps checking for the host ending the meeting", async () => {
  vi.useFakeTimers();
  vi.spyOn(window, "open").mockReturnValue(null);
  render(<GuestMeetingClient bookingUid="qa-booking" meeting={{ status: "in_progress", room_id: "qa-room" }} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
  expect(screen.queryByRole("heading", { name: "Meeting Ended" })).not.toBeNull();
});
