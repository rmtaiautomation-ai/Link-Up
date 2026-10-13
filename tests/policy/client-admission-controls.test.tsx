// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ update: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: state.refresh }) }));
vi.mock("@/lib/meetings/actions", () => ({ updateMeetingStatus: state.update }));
import { ClientAdmissionControls } from "@/components/meetings/ClientAdmissionControls";
beforeEach(() => { state.update.mockReset().mockResolvedValue({ ok: true }); state.refresh.mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test("a rejected admission displays the error and never enters the conference", async () => {
  const close = vi.fn(); const navigate = vi.fn();
  vi.spyOn(window, "open").mockReturnValue({ close, location: { replace: navigate } } as unknown as Window);
  state.update.mockResolvedValue({ ok: false, error: "Access denied." });
  render(<ClientAdmissionControls meetingId="qa-id" />);
  fireEvent.click(screen.getByRole("button", { name: "Admit & Join Meeting" }));
  await screen.findByText("Access denied.");
  expect(close).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();
  expect(state.refresh).not.toHaveBeenCalled();
});
test("successful admission confirms the exact booking before navigating the reserved tab", async () => {
  const navigate = vi.fn();
  vi.spyOn(window, "open").mockReturnValue({ close: vi.fn(), location: { replace: navigate } } as unknown as Window);
  render(<ClientAdmissionControls meetingId="qa-id" />);
  fireEvent.click(screen.getByRole("button", { name: "Admit & Join Meeting" }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/meetings/qa-id"));
  expect(state.update).toHaveBeenCalledWith("qa-id", "in_progress");
});
test("blocked popup provides a manual join link after admission", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  render(<ClientAdmissionControls meetingId="qa-id" />);
  fireEvent.click(screen.getByRole("button", { name: "Admit & Join Meeting" }));
  expect((await screen.findByRole("link", { name: "Client admitted — open meeting" })).getAttribute("href")).toBe("/meetings/qa-id");
});
test("a host already in the room admits without opening another tab", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  render(<ClientAdmissionControls meetingId="qa-id" allowJoin={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Admit Client" }));
  await waitFor(() => expect(state.refresh).toHaveBeenCalled());
  expect(open).not.toHaveBeenCalled();
});
