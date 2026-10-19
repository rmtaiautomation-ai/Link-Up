// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useConferenceActivity } from "@/components/meetings/useConferenceActivity";

function Harness({ record, enabled = true }: { record: () => Promise<boolean>; enabled?: boolean }) {
  const activity = useConferenceActivity(record, enabled);
  return <><button onClick={activity.onJoined}>Joined provider</button>
    <button onClick={activity.onDisconnected}>Disconnected provider</button>
    {activity.activityError && <p role="alert">Activity unavailable</p>}</>;
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

test("opening a page without actually joining never renews activity", async () => {
  const record = vi.fn(async () => true);
  render(<Harness record={record} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
  expect(record).not.toHaveBeenCalled();
});
test("provider join renews immediately and every thirty seconds", async () => {
  const record = vi.fn(async () => true);
  render(<Harness record={record} />);
  await act(async () => fireEvent.click(screen.getByText("Joined provider")));
  expect(record).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(record).toHaveBeenCalledTimes(3);
});
test("provider disconnect and unmount stop renewal", async () => {
  const record = vi.fn(async () => true);
  const view = render(<Harness record={record} />);
  await act(async () => fireEvent.click(screen.getByText("Joined provider")));
  fireEvent.click(screen.getByText("Disconnected provider"));
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(record).toHaveBeenCalledTimes(1);
  await act(async () => fireEvent.click(screen.getByText("Joined provider")));
  expect(record).toHaveBeenCalledTimes(2);
  view.unmount();
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(record).toHaveBeenCalledTimes(2);
});
test("failed renewal is visible and clears after recovery without pretending to end a conference", async () => {
  const record = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue(true);
  render(<Harness record={record} />);
  await act(async () => fireEvent.click(screen.getByText("Joined provider")));
  expect(screen.getByRole("alert")).toBeDefined();
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  expect(screen.queryByRole("alert")).toBeNull();
});
test("slow renewal does not overlap with another in-flight request", async () => {
  let resolve!: (value: boolean) => void;
  const record = vi.fn(() => new Promise<boolean>(done => { resolve = done; }));
  render(<Harness record={record} />);
  fireEvent.click(screen.getByText("Joined provider"));
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(record).toHaveBeenCalledTimes(1);
  await act(async () => resolve(true));
});
test("removing a conference after a failed access check stops renewal even while its parent stays mounted", async () => {
  const record=vi.fn(async()=>true);
  const view=render(<Harness record={record} />);
  await act(async()=>fireEvent.click(screen.getByText("Joined provider")));
  view.rerender(<Harness record={record} enabled={false} />);
  await act(async()=>{await vi.advanceTimersByTimeAsync(60_000);});
  expect(record).toHaveBeenCalledTimes(1);
});
