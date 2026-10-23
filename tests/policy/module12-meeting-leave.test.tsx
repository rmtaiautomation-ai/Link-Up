// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const end = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
const realtime = vi.hoisted(() => ({ update: undefined as undefined | ((payload: unknown) => void) }));
vi.mock("@/lib/meetings/actions", () => ({ endMeeting: end, sweepStaleSignals: vi.fn(async () => ({ ok: true })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/meetings/MeetingRoom", () => ({ MeetingRoom: ({ onLeave }: { onLeave: () => void }) => <button onClick={onLeave}>QA Leave</button> }));
vi.mock("@/components/meetings/CallingOverlay", () => ({ CallingOverlay: () => null }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => {
  const channel = { on: (_event: unknown, _filter: unknown, callback: (payload: unknown) => void) => { realtime.update=callback; return channel; }, subscribe: () => channel };
  return { channel: () => channel, removeChannel: vi.fn() };
} }));
import { MeetingPageClient } from "@/app/(app)/meetings/[meetingId]/MeetingPageClient";

beforeEach(() => end.mockReset().mockResolvedValue({ ok: true }));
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

test("failed host leave keeps the end failure visible instead of showing a successful end", async () => {
  end.mockResolvedValue({ ok: false, error: "End request rejected." } as unknown as { ok: true });
  render(<MeetingPageClient meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost />);
  fireEvent.click(screen.getByRole("button", { name: "QA Leave" }));
  expect((await screen.findByRole("alert")).textContent).toContain("End request rejected.");
  expect(screen.queryByRole("heading", { name: "Meeting Ended by Host" })).toBeNull();
});
test("Daily pending provider closure stays retryable when realtime reports app ended", async () => {
  end.mockResolvedValueOnce({ ok: false, error: "Audio closure pending." } as unknown as { ok: true });
  render(<MeetingPageClient dailyEndpoint="/api/meetings/qa/conference" meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost />);
  fireEvent.click(screen.getByRole("button", {name:"QA Leave"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Audio closure pending.");
  const {act}=await import("@testing-library/react");
  act(()=>realtime.update?.({new:{status:"ended",ended_at:new Date().toISOString()}}));
  expect(screen.getByRole("button",{name:"QA Leave"})).toBeTruthy();
  expect(screen.queryByRole("heading",{name:"Meeting Ended by Host"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"QA Leave"}));
  await waitFor(()=>expect(end).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("heading",{name:"Meeting Ended by Host"})).toBeTruthy();
});
