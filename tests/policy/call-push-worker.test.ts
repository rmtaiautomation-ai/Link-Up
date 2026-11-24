import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, expect, test, vi } from "vitest";
const id = "66666666-6666-4666-8666-666666666666";
const handlers = new Map<string, (e: any) => void>();
const show = vi.fn(), open = vi.fn(), match = vi.fn(), close = vi.fn();
beforeEach(() => {
  handlers.clear(); show.mockReset(); open.mockReset(); match.mockReset().mockResolvedValue([]); close.mockReset();
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: { location: { origin: "https://linkup.test" }, registration: { showNotification: show },
      clients: { matchAll: match, openWindow: open }, addEventListener: (name: string, f: (e: any) => void) => handlers.set(name, f) },
    URL, Response, Date, fetch: vi.fn(),
    get caches() { throw Error("Push cannot cache private data"); },
  });
});
async function push(payload: unknown) {
  let promise: Promise<unknown> = Promise.resolve();
  handlers.get("push")!({ data: { json: () => payload }, waitUntil: (p: Promise<unknown>) => { promise = p; } });
  await promise;
}
test("fresh push shows a generic system notification without private data", async () => {
  const postMessage = vi.fn();
  match.mockResolvedValue([{ url: "https://linkup.test/chats", postMessage }]);
  await push({ v: 1, callId: id, expiresAt: Date.now() + 30_000, callerName: "PRIVATE CANARY" });
  expect(show).toHaveBeenCalledWith("Incoming LinkUp call", expect.objectContaining({
    tag: `linkup-call-${id}`,
    requireInteraction: true,
    renotify: true,
    vibrate: [500, 250, 500, 250, 500, 250, 500],
    data: { callId: id },
  }));
  expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "LINKUP_INCOMING_CALL", callId: id }));
  expect(JSON.stringify(show.mock.calls)).not.toContain("PRIVATE CANARY");
});
test("late push is a neutral visible update, not an answerable incoming call", async () => {
  await push({ v: 1, callId: id, expiresAt: Date.now() - 1 });
  expect(show.mock.calls[0]![0]).toBe("LinkUp call update");
});
test.each([null, { v: 1, callId: "https://attacker.test", expiresAt: Date.now()+20_000 }, { v: 1, callId: id, expiresAt: Date.now()+86400000 }])("invalid payload is never an active call: %j", async payload => {
  await push(payload); expect(show.mock.calls[0]![0]).toBe("LinkUp call update");
  expect(show.mock.calls[0]![1].data).toEqual({ callId: null });
});
test("tap opens a fixed same-origin route and never redirects to payload URL", async () => {
  let done: Promise<unknown> = Promise.resolve();
  handlers.get("notificationclick")!({ notification: { close, data: { callId: id, url: "https://attacker.test" } }, waitUntil: (p: Promise<unknown>) => { done=p; } });
  await done; expect(open).toHaveBeenCalledWith(`https://linkup.test/incoming-call?call=${id}`); expect(close).toHaveBeenCalledOnce();
});
test("an active meeting window is not replaced by an incoming alert", async () => {
  const navigate = vi.fn(); match.mockResolvedValue([{ url: "https://linkup.test/meetings/current", navigate }]);
  let done: Promise<unknown> = Promise.resolve();
  handlers.get("notificationclick")!({ notification: { close, data: { callId: id } }, waitUntil: (p: Promise<unknown>) => { done=p; } });
  await done; expect(navigate).not.toHaveBeenCalled(); expect(open).toHaveBeenCalledOnce();
});
test("worker reports actual push support through a message channel", () => {
  const reply=vi.fn(); handlers.get("message")!({ data: { type: "LINKUP_PUSH_VERSION" }, ports: [{ postMessage: reply }] });
  expect(reply).toHaveBeenCalledWith({ version: 1 });
});
