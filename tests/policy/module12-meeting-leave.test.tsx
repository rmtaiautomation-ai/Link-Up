// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const end = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/lib/meetings/actions", () => ({ endMeeting: end, sweepStaleSignals: vi.fn(async () => ({ ok: true })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/meetings/MeetingRoom", () => ({ MeetingRoom: ({ onLeave }: { onLeave: () => void }) => <button onClick={onLeave}>QA Leave</button> }));
vi.mock("@/components/meetings/CallingOverlay", () => ({ CallingOverlay: () => null }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { channel: () => channel, removeChannel: vi.fn() };
} }));
import { MeetingPageClient } from "@/app/(app)/meetings/[meetingId]/MeetingPageClient";

beforeEach(() => end.mockClear());
afterEach(cleanup);
test("host leaving an internal meeting records the end for all participants", async () => {
  render(<MeetingPageClient meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost />);
  fireEvent.click(screen.getByRole("button", { name: "QA Leave" }));
  await waitFor(() => expect(end).toHaveBeenCalledWith("qa-meeting"));
});
test("a non-host leaving a team meeting does not end it for everyone", async () => {
  render(<MeetingPageClient meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost={false} />);
  fireEvent.click(screen.getByRole("button", { name: "QA Leave" }));
  expect(end).not.toHaveBeenCalled();
});
