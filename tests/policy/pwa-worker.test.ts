import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, expect, test, vi } from "vitest";

const listeners = new Map<string, (event: any) => void>();
const network = vi.fn();
const claim = vi.fn();
const skipWaiting = vi.fn();
beforeEach(() => {
  listeners.clear(); network.mockReset(); claim.mockReset(); skipWaiting.mockReset();
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: { location: { origin: "https://example.test" }, clients: { claim }, skipWaiting,
      addEventListener: (name: string, listener: (event: any) => void) => listeners.set(name, listener) },
    URL, Response, fetch: network,
    get caches() { throw new Error("No cache access is allowed"); },
  });
});

function navigate(overrides: Record<string, unknown> = {}) {
  const respondWith = vi.fn();
  const request = { method: "GET", mode: "navigate", url: "https://example.test/clients", headers: new Headers(), ...overrides };
  listeners.get("fetch")!({ request, respondWith });
  return { request, respondWith };
}

test("online navigation uses the original authorized request with no HTTP cache", async () => {
  const response = new Response("fresh content");
  network.mockResolvedValue(response);
  const { request, respondWith } = navigate();
  expect(network).toHaveBeenCalledWith(request, { cache: "no-store" });
  expect(await respondWith.mock.calls[0]![0]).toBe(response);
});

test("offline navigation returns only a generic no-store fallback", async () => {
  network.mockRejectedValue(new Error("offline"));
  const { respondWith } = navigate({ url: "https://example.test/clients?secret=private-canary" });
  const response: Response = await respondWith.mock.calls[0]![0];
  const body = await response.text();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(body).toContain("LinkUp is offline");
  expect(body).not.toContain("private-canary");
  expect(body).not.toContain("<script");
});

test.each([
  { method: "POST" }, { mode: "cors" }, { url: "https://example.test/api/private" },
  { url: "https://provider.test/meeting" }, { headers: new Headers({ RSC: "1" }) },
])("API, mutations, RSC and external requests are left to the browser: %j", async overrides => {
  const { respondWith } = navigate(overrides);
  expect(respondWith).not.toHaveBeenCalled();
  expect(network).not.toHaveBeenCalled();
});

test("authorization denials remain denials rather than offline or cached success", async () => {
  const denied = new Response("Unauthorized", { status: 401 });
  network.mockResolvedValue(denied);
  const { respondWith } = navigate();
  expect((await respondWith.mock.calls[0]![0]).status).toBe(401);
});

test("activation claims clients without forcibly activating a waiting update", () => {
  const waitUntil = vi.fn();
  listeners.get("activate")!({ waitUntil });
  expect(claim).toHaveBeenCalledOnce();
  expect(skipWaiting).not.toHaveBeenCalled();
});
