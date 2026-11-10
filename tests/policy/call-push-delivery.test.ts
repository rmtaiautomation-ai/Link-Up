import { afterEach, beforeEach, expect, test, vi } from "vitest";
const tasks = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => tasks.push(task) }));
import { deliverCallPush, scheduleCallPush } from "@/lib/push/delivery";
const row = { subscription_id: "device", endpoint: "https://fcm.googleapis.com/fcm/send/device", p256dh: `B${"A".repeat(86)}`, auth_key: "A".repeat(22), signal_id: "66666666-6666-4666-8666-666666666666", expires_at: "" };
let rpc = vi.fn<(...args: unknown[]) => any>();
let send: ReturnType<typeof vi.fn>, from: ReturnType<typeof vi.fn>, deleted: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("CALL_PUSH_ENABLED", "true"); vi.stubEnv("CALL_PUSH_PUBLIC_KEY", row.p256dh);
  vi.stubEnv("CALL_PUSH_PRIVATE_KEY", "A".repeat(43)); vi.stubEnv("CALL_PUSH_SUBJECT", "https://linkup.test");
  tasks.length = 0;
  rpc=vi.fn().mockResolvedValue({ data: [{ ...row, expires_at: new Date(Date.now()+30_000).toISOString() }], error: null });
  send=vi.fn().mockResolvedValue({ statusCode: 201 });
  const query = { eq: vi.fn().mockImplementation(() => query), abortSignal: vi.fn().mockImplementation(() => query), then: (resolve: (v: unknown) => void) => Promise.resolve({ error: null }).then(resolve) };
  const rpcResult = rpc;
  rpc=vi.fn((...args:unknown[])=>({abortSignal:()=>rpcResult(...args)}));
  Object.assign(rpc, { mockResolvedValue: (value:unknown) => { rpcResult.mockResolvedValue(value); return rpc; } });
  deleted=vi.fn().mockReturnValue(query); from=vi.fn().mockReturnValue({ delete: deleted });
  vi.spyOn(console, "info").mockImplementation(() => {}); vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const run = () => deliverCallPush("meeting", "caller", { client: { rpc, from } as any, send: send as any });
test("disabled feature performs no target lookup or delivery", async () => { vi.stubEnv("CALL_PUSH_ENABLED","false"); await run(); expect(rpc).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled(); });
test("scheduling performs no foreground lookup or send", () => { scheduleCallPush("meeting","caller"); expect(tasks).toHaveLength(1); expect(rpc).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled(); });
test("sends only minimal data with short high-priority delivery and bounded timeout", async () => {
  await run(); const [subscription,payload,options]=send.mock.calls[0]!;
  expect(subscription.endpoint).toBe(row.endpoint); expect(JSON.parse(payload)).toEqual({ v: 1, callId: row.signal_id, expiresAt: expect.any(Number) });
  expect(options).toMatchObject({ urgency: "high", timeout: 5000, vapidDetails: { subject: "https://linkup.test" } });
  expect(options.TTL).toBeGreaterThan(0); expect(options.TTL).toBeLessThanOrEqual(30);
});
test.each(["expired", "unsafe", "invalid-date"])("does not send %s target", async kind => {
  rpc.mockResolvedValue({ data: [{ ...row, endpoint: kind === "unsafe" ? "https://localhost/x" : row.endpoint,
    expires_at: kind === "expired" ? new Date(Date.now()-100).toISOString() : kind === "invalid-date" ? "bad" : new Date(Date.now()+30_000).toISOString() }], error: null });
  await run(); expect(send).not.toHaveBeenCalled();
});
test("target lookup failure cannot trigger a send", async () => { rpc.mockResolvedValue({ error: { message: "SECRET_CANARY" } }); await run(); expect(send).not.toHaveBeenCalled(); expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("SECRET_CANARY"); });
test.each([404,410])("expired provider endpoint %s is removed without logging routing secrets", async statusCode => {
  send.mockRejectedValue({ statusCode, body: "SECRET_CANARY" }); await run(); expect(deleted).toHaveBeenCalledOnce();
  const query=deleted.mock.results[0]!.value; expect(query.eq).toHaveBeenCalledWith("auth_key",row.auth_key);
  expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(row.endpoint);
});
test("transient provider failure is not blindly retried or treated as endpoint expiry", async () => {
  send.mockRejectedValue({ statusCode: 503 }); await expect(run()).resolves.toBeUndefined(); expect(send).toHaveBeenCalledOnce(); expect(deleted).not.toHaveBeenCalled();
});
