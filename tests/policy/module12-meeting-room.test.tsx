// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
const commands = vi.hoisted(() => vi.fn());
const provider = vi.hoisted(() => ({ handlers: {} as Record<string, () => void> }));
vi.mock("@jitsi/react-sdk", () => {
  const Fake = ({ onApiReady }: { onApiReady: (api: unknown) => void }) => <button onClick={() => {
    const handlers = provider.handlers = {} as Record<string, () => void>;
    onApiReady({ addListener: (event: string, callback: () => void) => { handlers[event] = callback; }, executeCommand: commands });
    handlers.videoConferenceJoined?.();
  }}>QA Conference Joined</button>;
  return { JitsiMeeting: Fake, JaaSMeeting: Fake };
});
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
afterEach(() => { cleanup(); commands.mockClear(); });
test("End Meeting for All uses the provider command that ends the conference for everyone", async () => {
  render(<MeetingRoom roomId="qa-room" displayName="QA" email="qa@example.com" onLeave={vi.fn()}
    controls={{ isHost: true, onEndMeeting: vi.fn(async () => {}) }} />);
  fireEvent.click(screen.getByRole("button", { name: "QA Conference Joined" }));
  fireEvent.click(screen.getByRole("button", { name: "End Meeting for All" }));
  await waitFor(() => expect(commands).toHaveBeenCalledWith("endConference"));
});

test("failed server ending does not terminate the provider or claim the participant left", async () => {
  const leave = vi.fn();
  render(<MeetingRoom roomId="qa-room" displayName="QA" email="qa@example.com" onLeave={leave}
    controls={{ isHost: true, onEndMeeting: async () => false }} />);
  fireEvent.click(screen.getByRole("button", { name: "QA Conference Joined" }));
  fireEvent.click(screen.getByRole("button", { name: "End Meeting for All" }));
  await screen.findByRole("alert");
  expect(commands).not.toHaveBeenCalled();
  expect(leave).not.toHaveBeenCalled();
  expect((screen.getByRole("button", { name: "End Meeting for All" }) as HTMLButtonElement).disabled).toBe(false);
});

test("ordinary guest leave only hangs up and cannot end the conference", async () => {
  const leave = vi.fn();
  render(<MeetingRoom roomId="qa-room" displayName="Guest" email="" onLeave={leave} />);
  fireEvent.click(screen.getByRole("button", { name: "QA Conference Joined" }));
  fireEvent.click(screen.getByRole("button", { name: "Leave meeting" }));
  await waitFor(() => expect(commands).toHaveBeenCalledWith("hangup"));
  expect(commands).not.toHaveBeenCalledWith("endConference");
});


test("activity begins only on provider join and stops on provider disconnect", async () => {
  const joined=vi.fn(),disconnected=vi.fn();
  render(<MeetingRoom roomId="qa" displayName="QA" email="qa@example.com" onLeave={vi.fn()}
    onJoined={joined} onDisconnected={disconnected} />);
  expect(joined).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"QA Conference Joined"}));
  expect(joined).toHaveBeenCalledTimes(1);
  expect(provider.handlers.videoConferenceLeft).toBeTypeOf("function");
  await act(async()=>provider.handlers.videoConferenceLeft!());
  expect(disconnected).toHaveBeenCalledTimes(1);
});
