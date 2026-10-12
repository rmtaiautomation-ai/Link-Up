// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
const commands = vi.hoisted(() => vi.fn());
vi.mock("@jitsi/react-sdk", () => {
  const Fake = ({ onApiReady }: { onApiReady: (api: unknown) => void }) => <button onClick={() => {
    const handlers: Record<string, () => void> = {};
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
