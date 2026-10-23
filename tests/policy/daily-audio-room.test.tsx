// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const state = vi.hoisted(() => ({ handlers: new Map<string, () => void>(), join: vi.fn(), leave: vi.fn(), destroy: vi.fn(), muted: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/daily/audio-client", () => ({ createDailyAudioCall: () => {
  state.create(); return { join: state.join, leave: state.leave, destroy: state.destroy, setMuted: state.muted,
    participants: () => ({}), on: (event: string, callback: () => void) => state.handlers.set(event, callback),
    off: (event: string) => state.handlers.delete(event) };
} }));
import { DailyAudioRoom } from "@/components/meetings/DailyAudioRoom";
beforeEach(() => {
  vi.stubGlobal("React", React); state.handlers.clear();
  for (const mock of [state.join, state.leave, state.destroy, state.muted, state.create]) mock.mockReset();
  state.join.mockResolvedValue(undefined); state.leave.mockResolvedValue(undefined); state.destroy.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, json: async () => ({ provider: "daily", joinReady: true, token: "private-test-token" }) }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const props = () => ({ endpoint: "/api/meetings/qa/conference", onLeave: vi.fn(), onJoined: vi.fn(), onDisconnected: vi.fn() });
async function join() { fireEvent.click(screen.getByRole("button", { name: "Join audio meeting" })); await waitFor(() => expect(state.join).toHaveBeenCalledOnce()); }
test("opening the tab requests neither credentials nor media and offers no camera or sharing controls", () => {
  render(<DailyAudioRoom {...props()} />); expect(fetch).not.toHaveBeenCalled(); expect(state.create).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /camera|video|share/i })).toBeNull();
});
test("only the provider joined event reports activity; microphone toggles stay audio-only", async () => {
  const p = props(); render(<DailyAudioRoom {...p} />); await join(); expect(p.onJoined).not.toHaveBeenCalled();
  fireEvent(window, new Event("noop")); state.handlers.get("joined-meeting")!();
  await waitFor(() => expect(screen.getByText("Connected")).toBeTruthy()); expect(p.onJoined).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Mute microphone" })); expect(state.muted).toHaveBeenCalledWith(true);
  expect(fetch).toHaveBeenCalledWith(p.endpoint, expect.objectContaining({ method: "POST", cache: "no-store", redirect: "error", body: "{}" }));
});
test("disabled tokens or denied access never start the SDK and never fall back to Jitsi", async () => {
  vi.mocked(fetch).mockResolvedValue({ status: 202 } as Response); const p = props(); render(<DailyAudioRoom {...p} />); fireEvent.click(screen.getByText("Join audio meeting"));
  await screen.findByRole("alert"); expect(state.create).not.toHaveBeenCalled(); expect(p.onJoined).not.toHaveBeenCalled();
});
test("network/provider error requires a deliberate rejoin with fresh credentials", async () => {
  const p = props(); render(<DailyAudioRoom {...p} />); await join(); state.handlers.get("error")!();
  await screen.findByRole("alert"); expect(p.onDisconnected).toHaveBeenCalled(); expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Try again")); await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(state.destroy).toHaveBeenCalled();
});
test("unmount removes listeners and destroys the call", async () => {
  const view = render(<DailyAudioRoom {...props()} />); await join(); view.unmount();
  await waitFor(() => expect(state.destroy).toHaveBeenCalledOnce()); expect(state.handlers.size).toBe(0);
});
test("failed authorized End keeps the meeting mounted and reports a retryable error", async () => {
  const end = vi.fn().mockResolvedValue(false), p = props(); render(<DailyAudioRoom {...p} controls={{ isHost: true, onEndMeeting: end }} />);
  fireEvent.click(screen.getByText("End meeting")); await screen.findByRole("alert"); expect(p.onLeave).not.toHaveBeenCalled();
});
test("accepted call starts audio without a second click and rerenders do not join twice", async () => {
  const p=props(),view=render(<DailyAudioRoom {...p} autoJoin />);
  await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());expect(p.onJoined).not.toHaveBeenCalled();
  view.rerender(<DailyAudioRoom {...p} autoJoin />);expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button",{name:"Join audio meeting"})).toBeNull();
});

test("connecting screen waits for the actual provider event and shows slow-connection guidance", async () => {
  vi.useFakeTimers();
  const p=props(); render(<DailyAudioRoom {...p} autoJoin />);
  await act(async()=>{ await Promise.resolve(); });
  expect(screen.getByRole("status").textContent).toContain("Connecting to your meeting");
  expect(screen.queryByRole("list",{name:"Participants"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Mute microphone"})).toBeNull();
  await act(async()=>{vi.advanceTimersByTime(10_000);});
  expect(screen.getByRole("status").textContent).toContain("Still connecting");
  expect(p.onJoined).not.toHaveBeenCalled();
  act(()=>state.handlers.get("joined-meeting")!());
  expect(screen.getByText("Connected")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Mute microphone"})).toBeTruthy();
  await act(async()=>{vi.advanceTimersByTime(20_000);});
  expect(screen.queryByText("Still connecting…")).toBeNull();
});

test("leaving while credentials are pending aborts entry before creating a call", async () => {
  let finish!: (value: Response) => void;
  vi.mocked(fetch).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const p=props(), view=render(<DailyAudioRoom {...p} autoJoin />);
  const signal=vi.mocked(fetch).mock.calls[0]![1]?.signal;
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async()=>{finish({status:200,json:async()=>({})} as Response);});
  expect(state.create).not.toHaveBeenCalled();
});

test("stalled connection becomes retryable and ignores late provider success", async () => {
  vi.useFakeTimers(); const p=props(); render(<DailyAudioRoom {...p} autoJoin />);
  await act(async()=>{await Promise.resolve();});
  await act(async()=>{vi.advanceTimersByTime(45_000);});
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Try again"})).toBeTruthy();
  act(()=>state.handlers.get("joined-meeting")!());
  expect(p.onJoined).not.toHaveBeenCalled();
  expect(screen.queryByText("Connected")).toBeNull();
});
test("ringing to answered transition starts audio once", async () => {
  const p=props(),view=render(<DailyAudioRoom {...p} autoJoin={false} />);expect(fetch).not.toHaveBeenCalled();
  view.rerender(<DailyAudioRoom {...p} autoJoin />);await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());
});
test("failed automatic entry requires a manual retry rather than an automatic retry loop", async () => {
  const p=props();vi.mocked(fetch).mockRejectedValueOnce(new Error("Microphone or network unavailable"));
  render(<DailyAudioRoom {...p} autoJoin />);await screen.findByRole("alert");expect(fetch).toHaveBeenCalledTimes(1);expect(state.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Try again"}));await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());expect(fetch).toHaveBeenCalledTimes(2);
});
