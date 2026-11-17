// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Client } from "@/lib/clients/types";
const state = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn(), fetch: vi.fn() }));
const router = { refresh: state.refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/clients/actions", () => ({ updateClientStatus: state.save }));
vi.mock("@/lib/clients/fetchActions", () => ({ fetchClientsAction: state.fetch }));
vi.mock("@/components/accessibility/ReadAloud", () => ({ ReadAloudButton: () => null }));
vi.mock("@/components/clients/ClientHeaderActions", () => ({ ClientHeaderActions: () => null }));
import { ClientPipelineControls } from "@/components/clients/ClientPipelineControls";
import { ClientsListClient } from "@/components/clients/ClientsListClient";
const client: Client = { id: "00000000-0000-4000-8000-000000000001", orgId: "qa-org", name: "QA Pipeline Person",
  email: "qa@example.com", companyName: "QA Company", phone: null, pipelineStage: "new_booking", outcome: null,
  responsibleTeamId: null, isArchived: false, lastActivityAt: "2026-10-14T00:00:00Z", createdAt: "2026-10-14T00:00:00Z" };
beforeEach(() => {
  vi.clearAllMocks();
  state.save.mockImplementation(async (_id, pipelineStage, outcome) => ({ ok: true, pipelineStage, outcome }));
  state.fetch.mockResolvedValue([]);
});
afterEach(cleanup);
test("a confirmed stage save changes the selector and refreshes the profile", async () => {
  render(<ClientPipelineControls client={client} />);
  fireEvent.change(screen.getByLabelText("Pipeline Stage"), { target: { value: "meeting_scheduled" } });
  await waitFor(() => expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).value).toBe("meeting_scheduled"));
  expect(state.save).toHaveBeenCalledWith(client.id, "meeting_scheduled", null);
  expect(state.refresh).toHaveBeenCalledTimes(1);
});
test("a failed save keeps the previous stage and exposes the real error", async () => {
  state.save.mockResolvedValue({ ok: false, error: "You do not have permission to update this client." });
  render(<ClientPipelineControls client={client} />);
  fireEvent.change(screen.getByLabelText("Pipeline Stage"), { target: { value: "meeting_scheduled" } });
  await screen.findByRole("alert");
  expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).value).toBe("new_booking");
  expect(screen.getByRole("alert").textContent).toContain("permission");
  expect(state.refresh).not.toHaveBeenCalled();
});
test("network exceptions release the controls and leave the saved value intact", async () => {
  state.save.mockRejectedValue(new Error("QA network exception"));
  render(<ClientPipelineControls client={client} />);
  fireEvent.change(screen.getByLabelText("Pipeline Stage"), { target: { value: "proposal" } });
  await screen.findByRole("alert");
  expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).disabled).toBe(false);
  expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).value).toBe("new_booking");
});
test("pending saves cannot issue competing stage/outcome writes", async () => {
  let resolve!: (value: unknown) => void;
  state.save.mockImplementation(() => new Promise((done) => { resolve = done; }));
  render(<ClientPipelineControls client={client} />);
  fireEvent.change(screen.getByLabelText("Pipeline Stage"), { target: { value: "meeting_scheduled" } });
  expect((screen.getByLabelText("Client Outcome") as HTMLSelectElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Client Outcome"), { target: { value: "interested" } });
  expect(state.save).toHaveBeenCalledTimes(1);
  await act(async () => { resolve({ ok: true, pipelineStage: "meeting_scheduled", outcome: null }); });
});
test("outcome edits use the last confirmed stage rather than stale initial props", async () => {
  render(<ClientPipelineControls client={client} />);
  fireEvent.change(screen.getByLabelText("Pipeline Stage"), { target: { value: "meeting_completed" } });
  await waitFor(() => expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).value).toBe("meeting_completed"));
  fireEvent.change(screen.getByLabelText("Client Outcome"), { target: { value: "proposal_needed" } });
  await waitFor(() => expect(state.save).toHaveBeenLastCalledWith(client.id, "meeting_completed", "proposal_needed"));
});
test("fresh server values replace the profile selection", () => {
  const view = render(<ClientPipelineControls client={client} />);
  view.rerender(<ClientPipelineControls client={{ ...client, pipelineStage: "proposal", outcome: "proposal_sent" }} />);
  expect((screen.getByLabelText("Pipeline Stage") as HTMLSelectElement).value).toBe("proposal");
  expect((screen.getByLabelText("Client Outcome") as HTMLSelectElement).value).toBe("proposal_sent");
});
test("a refreshed CRM board moves the card and updates counts without retaining initial state", () => {
  const view = render(<ClientsListClient initialClients={[client]} />);
  fireEvent.click(screen.getByRole("tab", { name: "Pipeline" }));
  const oldHeading = screen.getByText("New Booking / 1");
  expect(oldHeading).toBeDefined();
  view.rerender(<ClientsListClient initialClients={[{ ...client, pipelineStage: "meeting_scheduled" }]} />);
  expect(screen.getByText("New Booking / 0")).toBeDefined();
  expect(screen.getByText("Meeting Scheduled / 1")).toBeDefined();
  const card = screen.getByRole("link", { name: /QA Company/ });
  expect(card.closest("div.snap-start")?.textContent).toContain("Meeting Scheduled");
});
test("archived filtering still loads archived results and preserves refreshed active results", async () => {
  state.fetch.mockResolvedValue([{ ...client, id: "qa-archived", companyName: "Archived QA", isArchived: true }]);
  const view = render(<ClientsListClient initialClients={[client]} />);
  fireEvent.click(screen.getByRole("tab", { name: "Archived" }));
  await screen.findByText("Archived QA");
  view.rerender(<ClientsListClient initialClients={[{ ...client, pipelineStage: "proposal" }]} />);
  expect(screen.getByText("Archived QA")).toBeDefined();
  fireEvent.click(screen.getByRole("tab", { name: "Pipeline" }));
  expect(screen.getByText("Proposal / 1")).toBeDefined();
  expect(screen.queryByText("Archived QA")).toBeNull();
});
