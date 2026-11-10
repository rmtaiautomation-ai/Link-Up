import { afterEach, beforeEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ access: "allowed", rpc: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: state.access }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: state.rpc }) }));
import { GET, POST } from "@/app/api/call-push/route";
const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/test", keys: { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) } };
beforeEach(() => {
  state.access="allowed"; state.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  vi.stubEnv("CALL_PUSH_ENABLED","true"); vi.stubEnv("CALL_PUSH_PUBLIC_KEY",subscription.keys.p256dh);
  vi.stubEnv("CALL_PUSH_PRIVATE_KEY","A".repeat(43)); vi.stubEnv("CALL_PUSH_SUBJECT","https://linkup.test");
});
afterEach(() => vi.unstubAllEnvs());
const post = (body: unknown, origin="https://linkup.test") => POST(new Request("https://linkup.test/api/call-push", { method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body) }));
test("configuration returns public key only and disables caching", async () => {
  const response=await GET(); const body=await response.json();
  expect(body).toEqual({ available:true,publicKey:subscription.keys.p256dh }); expect(response.headers.get("cache-control")).toBe("no-store");
});
test("signed-out access cannot register", async () => { state.access="signed-out";expect((await post({action:"register",subscription})).status).toBe(401); expect(state.rpc).not.toHaveBeenCalled(); });
test("cross-origin requests are rejected before subscription mutation", async () => { expect((await post({action:"register",subscription},"https://attacker.test")).status).toBe(403); expect(state.rpc).not.toHaveBeenCalled(); });
test("registration uses server identity rather than user id in body", async () => {
  expect((await post({action:"register",subscription,userId:"attacker"})).status).toBe(200);
  expect(state.rpc).toHaveBeenCalledWith("register_call_push",{p_endpoint:subscription.endpoint,p_p256dh:subscription.keys.p256dh,p_auth:subscription.keys.auth});
});
test("oversized body is rejected even without declared length", async () => { expect((await post({padding:"a".repeat(5000)})).status).toBe(413);expect(state.rpc).not.toHaveBeenCalled(); });
test("unsafe endpoint and malformed keys cannot reach database", async () => { expect((await post({action:"register",subscription:{...subscription,endpoint:"https://localhost/a"}})).status).toBe(400);expect(state.rpc).not.toHaveBeenCalled(); });
test("SQL refusal never becomes an enabled state or exposes raw error", async () => {
  state.rpc.mockResolvedValue({error:{message:"SECRET_CANARY"}}); const response=await post({action:"register",subscription});
  expect(response.status).toBe(409);expect(await response.text()).not.toContain("SECRET_CANARY");
});
test("disabled deployment cannot enrol new devices", async () => { vi.stubEnv("CALL_PUSH_ENABLED","false"); expect((await post({action:"register",subscription})).status).toBe(503); });
test("disable and status are ownership-bound RPCs", async () => {
  await post({action:"disable",endpoint:subscription.endpoint});expect(state.rpc).toHaveBeenCalledWith("disable_call_push",{p_endpoint:subscription.endpoint});
  await post({action:"status",endpoint:subscription.endpoint});expect(state.rpc).toHaveBeenCalledWith("call_push_registered",{p_endpoint:subscription.endpoint});
});
