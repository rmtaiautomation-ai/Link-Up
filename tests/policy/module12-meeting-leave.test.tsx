// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const end = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
const realtime = vi.hoisted(() => ({ update: undefined as undefined | ((payload: unknown) => void) }));
const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/meetings/actions", () => ({ endMeeting: end, sweepStaleSignals: vi.fn(async () => ({ ok: true })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/meetings/MeetingRoom", () => ({ MeetingRoom: ({ onLeave, onDisconnected }: { onLeave: () => void; onDisconnected:()=>void }) => <><button onClick={onLeave}>QA Leave</button><button onClick={onDisconnected}>QA Disconnected</button></> }));
vi.mock("@/components/meetings/CallingOverlay", () => ({ CallingOverlay: () => null }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => {
  const channel = { on: (_event: unknown, _filter: unknown, callback: (payload: unknown) => void) => { realtime.update=callback; return channel; }, subscribe: () => channel };
  const q={select:()=>q,eq:()=>q,single:read};
  return { channel: () => channel, removeChannel: vi.fn(),from:()=>q };
} }));
import { MeetingPageClient } from "@/app/(app)/meetings/[meetingId]/MeetingPageClient";

beforeEach(() => {end.mockReset().mockResolvedValue({ ok: true });read.mockReset().mockResolvedValue({data:null});});
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});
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
test("Daily confirmed app end shows concluded immediately and keeps failed provider cleanup retryable", async () => {
  end.mockResolvedValueOnce({ ok: false, error: "Audio closure pending." } as unknown as { ok: true });
  render(<MeetingPageClient dailyEndpoint="/api/meetings/qa/conference" meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost />);
  fireEvent.click(screen.getByRole("button", {name:"QA Leave"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Audio closure pending.");
  act(()=>realtime.update?.({new:{status:"ended",ended_at:new Date().toISOString()}}));
  expect(screen.queryByRole("button",{name:"QA Leave"})).toBeNull();
  expect(screen.getByRole("heading",{name:"Meeting Ended by Host"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Retry cleanup"}));
  await waitFor(()=>expect(end).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("heading",{name:"Meeting Ended by Host"})).toBeTruthy();
});

test("Daily End immediately removes audio; only a confirmed terminal event shows concluded",async()=>{
  vi.useFakeTimers();const close=vi.spyOn(window,"close").mockImplementation(()=>{});
  let finish!:(value:{ok:true})=>void;end.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  render(<MeetingPageClient dailyEndpoint="/api/meetings/qa/conference" meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost />);
  fireEvent.click(screen.getByRole("button",{name:"QA Leave"}));
  expect(screen.getByRole("heading",{name:"Ending meeting…"})).toBeTruthy();expect(screen.queryByRole("button",{name:"QA Leave"})).toBeNull();
  expect(screen.queryByRole("heading",{name:"Meeting Ended by Host"})).toBeNull();
  act(()=>realtime.update?.({new:{status:"ended",ended_at:new Date().toISOString()}}));
  expect(screen.getByRole("heading",{name:"Meeting Ended by Host"})).toBeTruthy();
  await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});expect(close).not.toHaveBeenCalled();
  await act(async()=>finish({ok:true}));
  expect(screen.getByText(/Closing tab in/)).toBeTruthy();
});

test("a disconnected remote participant checks authoritative End without waiting for the polling interval",async()=>{
  read.mockResolvedValue({data:{status:"ended",ended_at:new Date().toISOString()}});
  render(<MeetingPageClient dailyEndpoint="/api/meetings/qa/conference" meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost={false} />);
  fireEvent.click(screen.getByRole("button",{name:"QA Disconnected"}));
  expect(await screen.findByRole("heading",{name:"Meeting Ended by Host"})).toBeTruthy();expect(read).toHaveBeenCalledOnce();
});

test("an ordinary audio disconnect does not claim the active meeting has ended",async()=>{
  read.mockResolvedValue({data:{status:"active",ended_at:null,ends_at:new Date(Date.now()+3600000).toISOString()}});
  render(<MeetingPageClient dailyEndpoint="/api/meetings/qa/conference" meetingId="qa-meeting" roomId="qa-room" displayName="QA" email="qa@example.com" meetingType="team_meeting" isHost={false} />);
  fireEvent.click(screen.getByRole("button",{name:"QA Disconnected"}));
  await waitFor(()=>expect(read).toHaveBeenCalledOnce());expect(screen.queryByRole("heading",{name:"Meeting Ended by Host"})).toBeNull();
});
