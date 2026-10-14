import { beforeEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ access: vi.fn(), rpc: vi.fn(), from: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn(), result: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: state.access }));
vi.mock("next/cache", () => ({ revalidatePath: state.revalidate }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: state.rpc, from: state.from }) }));
import { updateClientStatus } from "@/lib/clients/actions";
const id = "00000000-0000-4000-8000-000000000001";
beforeEach(() => {
  vi.clearAllMocks();
  state.access.mockResolvedValue({ kind: "allowed", membership: { role: "administrator", orgId: "qa-org", permissions: ["teams.manage_clients"] } });
  state.rpc.mockResolvedValue({ data: true, error: null });
  state.result.mockResolvedValue({ data: { id, pipeline_stage: "meeting_scheduled", outcome: null }, error: null });
  const builder = { update: state.update, eq: state.eq, select: state.select, maybeSingle: state.result };
  state.from.mockReturnValue(builder); state.update.mockReturnValue(builder); state.eq.mockReturnValue(builder); state.select.mockReturnValue(builder);
});
test("a confirmed update returns saved values and invalidates both profile and board", async () => {
  expect(await updateClientStatus(id, "meeting_scheduled", null)).toEqual({ ok: true, pipelineStage: "meeting_scheduled", outcome: null });
  expect(state.rpc).toHaveBeenCalledWith("can_manage_client_pipeline", { p_client_id: id });
  expect(state.eq.mock.calls).toEqual([["id", id], ["org_id", "qa-org"]]);
  expect(state.revalidate.mock.calls).toEqual([["/meetings/clients"], [`/meetings/clients/${id}`]]);
  expect(state.from).toHaveBeenCalledExactlyOnceWith("clients"); // history belongs to the DB transaction
});
test("zero affected rows are a failure, with no false history or success revalidation", async () => {
  state.result.mockResolvedValue({ data: null, error: null });
  expect(await updateClientStatus(id, "meeting_scheduled", null)).toMatchObject({ ok: false, error: expect.stringContaining("not saved") });
  expect(state.from).not.toHaveBeenCalledWith("client_activities");
  expect(state.revalidate).not.toHaveBeenCalled();
});
test("a database denial reaches the caller rather than claiming success", async () => {
  state.result.mockResolvedValue({ data: null, error: { code: "42501", message: "You do not have permission to update this client." } });
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await updateClientStatus(id, "meeting_scheduled", null)).toEqual({ ok: false, error: "You do not have permission to update this client." });
  expect(state.revalidate).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});
test.each([
  { id, pipeline_stage: "new_booking", outcome: null },
  { id: "different-row", pipeline_stage: "meeting_scheduled", outcome: null },
])("unconfirmed returned values cannot be called a successful save", async (data) => {
  state.result.mockResolvedValue({ data, error: null });
  expect((await updateClientStatus(id, "meeting_scheduled", null)).ok).toBe(false);
});
test.each([["bad-id", "meeting_scheduled", null], [id, "invalid-stage", null], [id, "meeting_scheduled", "invalid-outcome"]])("invalid input is denied before accessing the DB", async (clientId, stage, outcome) => {
  expect((await updateClientStatus(clientId!, stage!, outcome ?? null)).ok).toBe(false);
  expect(state.rpc).not.toHaveBeenCalled();
  expect(state.from).not.toHaveBeenCalled();
});
test("an ordinary member without permission cannot write client stages", async () => {
  state.access.mockResolvedValue({ kind: "allowed", membership: { role: "team_member", orgId: "qa-org", permissions: [] } });
  expect((await updateClientStatus(id, "meeting_scheduled", null)).ok).toBe(false);
  expect(state.rpc).not.toHaveBeenCalled();
});
test("team/client-specific denial stops a permission holder before updating", async () => {
  state.rpc.mockResolvedValue({ data: false, error: null });
  expect((await updateClientStatus(id, "meeting_scheduled", null)).ok).toBe(false);
  expect(state.from).not.toHaveBeenCalled();
});
test("unavailable database helper fails visibly without falling back to service access", async () => {
  state.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
  expect(await updateClientStatus(id, "meeting_scheduled", null)).toMatchObject({ ok: false, error: expect.stringContaining("verify") });
  expect(state.from).not.toHaveBeenCalled();
});
test("signed-out requests cannot call the update helper", async () => {
  state.access.mockResolvedValue({ kind: "signed-out" });
  expect((await updateClientStatus(id, "meeting_scheduled", null)).ok).toBe(false);
  expect(state.rpc).not.toHaveBeenCalled();
});
