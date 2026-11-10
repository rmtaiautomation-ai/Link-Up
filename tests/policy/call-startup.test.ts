import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { insertReceivedMessage } from "@/lib/chat/message-order";

const state = vi.hoisted(() => ({
  tasks: [] as (() => Promise<void>)[], writes: [] as { table: string; value: Record<string, any> }[],
  access: "allowed", meetingError: false, signalError: false, historyError: false,
  gate: null as null | Promise<void>, rpc: vi.fn(), prepare: vi.fn(),
}));
const caller = "10000000-0000-4000-8000-000000000001";
const callee = "10000000-0000-4000-8000-000000000002";
const meeting = "20000000-0000-4000-8000-000000000001";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => state.tasks.push(task) }));
vi.mock("@/lib/daily/prewarm", () => ({ scheduleDailyRoomPreparation: state.prepare, scheduleDailyRoomCleanup: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => state.access === "allowed"
  ? { kind: "allowed", viewer: { userId: "10000000-0000-4000-8000-000000000001", email: "qa@example.com", fullName: "QA" }, membership: { orgId: "org" } }
  : { kind: state.access } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  rpc: state.rpc,
  from: (table: string) => {
    const q = {
      insert: (value: Record<string, unknown>) => { state.writes.push({ table, value }); return q; },
      select: () => q, delete: () => q, eq: () => q,
      single: async () => ({ data: state.meetingError ? null : { id: "20000000-0000-4000-8000-000000000001" }, error: state.meetingError ? { code: "42501" } : null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: (table === "call_signals" && state.signalError) || (table === "messages" && state.historyError) ? { code: "42501", message: "PRIVATE_ERROR_PAYLOAD" } : null }).then(resolve),
    };
    return q;
  },
}) }));
import { createCall } from "@/lib/meetings/actions";

beforeEach(() => {
  Object.assign(state, { tasks: [], writes: [], access: "allowed", meetingError: false, signalError: false, historyError: false, gate: null });
  state.prepare.mockReset(); state.rpc.mockReset().mockImplementation(async () => { await state.gate; return { data: "conversation", error: null }; });
});
afterEach(() => vi.restoreAllMocks());

test("essential creation and signaling return before deferred conversation/history work", async () => {
  const result = await createCall(callee);
  expect(result.ok).toBe(true); expect(result.data?.meetingId).toBe(meeting);
  expect(state.writes.map(x => x.table)).toEqual(["meetings", "meeting_participants", "call_signals"]);
  expect(state.rpc).not.toHaveBeenCalled(); expect(state.tasks).toHaveLength(1);
  expect(state.prepare).toHaveBeenCalledOnce();
});

test("a stalled history lookup cannot hold the already-completed response", async () => {
  let release!: () => void;
  state.gate = new Promise<void>(resolve => { release = resolve; });
  const result = await createCall(callee);
  expect(result.ok).toBe(true);
  const deferred = state.tasks[0]!();
  await vi.waitFor(() => expect(state.rpc).toHaveBeenCalledOnce());
  expect(state.writes.some(x => x.table === "messages")).toBe(false);
  release(); await deferred;
  expect(state.writes.filter(x => x.table === "messages")).toHaveLength(1);
});

test("started history retains the call event time even if a cancel/answer happens first", async () => {
  await createCall(callee);
  const startedAt = state.writes[0]!.value.starts_at;
  const cancelled = { id: "cancel", createdAt: new Date(Date.parse(startedAt) + 500).toISOString() };
  await state.tasks[0]!();
  const history = state.writes.find(x => x.table === "messages")!.value;
  expect(history.created_at).toBe(startedAt); expect(history.sender_id).toBe(caller);
  expect(JSON.parse(history.body)).toEqual({ event: "started" });
  expect(insertReceivedMessage([cancelled], { id: "start", createdAt: history.created_at }).map(x => x.id)).toEqual(["start", "cancel"]);
});

test("the same scheduled callback cannot duplicate its history insertion", async () => {
  await createCall(callee);
  await state.tasks[0]!(); await state.tasks[0]!();
  expect(state.writes.filter(x => x.table === "messages")).toHaveLength(1);
});

test.each(["lookup", "insert", "throw"])("history %s failure cannot invalidate a placed call or leak a private error", async mode => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  if (mode === "lookup") state.rpc.mockResolvedValue({ data: null, error: { message: "PRIVATE_ERROR_PAYLOAD" } });
  if (mode === "insert") state.historyError = true;
  if (mode === "throw") state.rpc.mockRejectedValue(new Error("PRIVATE_ERROR_PAYLOAD"));
  expect((await createCall(callee)).ok).toBe(true);
  await expect(state.tasks[0]!()).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE_ERROR_PAYLOAD");
});

test.each(["signed-out", "account-disabled", "no-membership"])("%s access cannot create or schedule a call", async kind => {
  state.access = kind;
  expect((await createCall(callee)).ok).toBe(false);
  expect(state.writes).toHaveLength(0); expect(state.tasks).toHaveLength(0);
});

test("self-call and invalid callee fail before creating resources", async () => {
  expect((await createCall(caller)).ok).toBe(false);
  expect((await createCall("invalid")).ok).toBe(false);
  expect(state.writes).toHaveLength(0);
});

test.each(["meeting", "signal"])("%s failure does not schedule history or preparation", async kind => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.meetingError = kind === "meeting"; state.signalError = kind === "signal";
  expect((await createCall(callee)).ok).toBe(false);
  expect(state.tasks).toHaveLength(0); expect(state.prepare).not.toHaveBeenCalled();
});

test("normal message append, duplicate receipt and equal timestamps preserve the existing stream", () => {
  const initial = [{ id: "one", createdAt: "2026-11-10T00:00:00Z" }];
  expect(insertReceivedMessage(initial, initial[0]!)).toBe(initial);
  expect(insertReceivedMessage(initial, { id: "two", createdAt: initial[0]!.createdAt }).map(x => x.id)).toEqual(["one", "two"]);
  expect(initial).toHaveLength(1);
});
