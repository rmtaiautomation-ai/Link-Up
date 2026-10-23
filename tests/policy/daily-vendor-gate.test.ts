import { createHmac } from "node:crypto";
import { expect, test, vi } from "vitest";
import { createDailyVendorGate } from "../support/daily-vendor-gate";

const secret = "disposable-local-test-secret-not-a-credential";
const uid = "qa-booking-a-123456";
function body(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({ triggerEvent: "BOOKING_CREATED", createdAt: new Date().toISOString(), payload: {
    uid, type: "daily-phase4-qa", startTime: "2026-11-01T01:00:00Z", endTime: "2026-11-01T01:30:00Z",
    attendees: [{ email: "qa@example.com" }], ...overrides,
  } });
}
function request(raw = body(), signature = createHmac("sha256", secret).update(raw).digest("hex")) {
  return new Request("http://localhost/api/webhooks/calcom", { method: "POST", body: raw, headers: { "x-cal-signature-256": signature } });
}
function fixture(selectedUid?: string) {
  const select = vi.fn(), capture = vi.fn(), dispatch = vi.fn(async (request: Request) => Response.json({ success: request.method === "POST" }));
  return { select, capture, dispatch, gate: createDailyVendorGate({ secret, email: "qa@example.com", eventSlug: "daily-phase4-qa", selectedUid, select, capture, dispatch }) };
}
test("unsigned or wrongly signed input cannot pin a booking or call the candidate", async () => {
  const f = fixture();
  for (const signature of ["", "a".repeat(64), "z".repeat(64)]) expect((await f.gate(request(body(), signature))).status).toBe(401);
  expect(f.select).not.toHaveBeenCalled(); expect(f.dispatch).not.toHaveBeenCalled();
});
test("signature covers the exact raw body", async () => {
  const f = fixture(), raw = body();
  expect((await f.gate(request(`${raw} `, createHmac("sha256", secret).update(raw).digest("hex")))).status).toBe(401);
  expect(f.select).not.toHaveBeenCalled();
});
test("only the exact attendee and event slug enter the candidate", async () => {
  const f = fixture();
  for (const overrides of [{ type: "business-event" }, { attendees: [{ email: "other@example.com" }] },
    { attendees: [{ email: "qa@example.com" }, { email: "other@example.com" }] }]) {
    expect(await (await f.gate(request(body(overrides)))).json()).toEqual({ ignored: true });
  }
  expect(f.select).not.toHaveBeenCalled(); expect(f.dispatch).not.toHaveBeenCalled();
});
test("simultaneous different first bookings pin only one UID", async () => {
  const f = fixture();
  await Promise.all([f.gate(request()), f.gate(request(body({ uid: "qa-booking-b-123456" })))]);
  expect(f.select).toHaveBeenCalledExactlyOnceWith(uid); expect(f.dispatch).toHaveBeenCalledTimes(1);
});
test("replays preserve the pin and unchanged signed raw body", async () => {
  const f = fixture(), raw = body();
  await f.gate(request(raw)); await f.gate(request(raw));
  expect(f.select).toHaveBeenCalledOnce(); expect(f.dispatch).toHaveBeenCalledTimes(2);
  expect(await f.dispatch.mock.calls[0]?.[0]?.text()).toBe(raw);
});
test("a restored pin rejects a fresh booking", async () => {
  const f = fixture(uid);
  await f.gate(request(body({ uid: "qa-booking-b-123456" }))); await f.gate(request());
  expect(f.select).not.toHaveBeenCalled(); expect(f.dispatch).toHaveBeenCalledOnce();
});
test("failed durable pin does not dispatch; next attempt can retry the same booking", async () => {
  const f = fixture(); f.select.mockImplementationOnce(() => { throw new Error("disk unavailable"); });
  await expect(f.gate(request())).rejects.toThrow("disk unavailable");
  expect(f.dispatch).not.toHaveBeenCalled(); await f.gate(request()); expect(f.dispatch).toHaveBeenCalledOnce();
});
test("cancellation cannot select an unseen UID; the selected cancellation reaches the candidate", async () => {
  const f = fixture(), raw = JSON.stringify({ ...JSON.parse(body()), triggerEvent: "BOOKING_CANCELLED" });
  expect((await f.gate(request(raw))).status).toBe(400); expect(f.select).not.toHaveBeenCalled();
  await f.gate(request()); await f.gate(request(raw)); expect(f.dispatch).toHaveBeenCalledTimes(2);
});
test("PING is signed but never selects a booking", async () => {
  const f = fixture(); await f.gate(request(JSON.stringify({ triggerEvent: "PING" })));
  expect(f.dispatch).toHaveBeenCalledOnce(); expect(f.capture).not.toHaveBeenCalled(); expect(f.select).not.toHaveBeenCalled();
});
test("other paths, methods and malformed JSON never dispatch", async () => {
  const f = fixture();
  expect((await f.gate(new Request("http://localhost/.env.local"))).status).toBe(404);
  expect((await f.gate(new Request("http://localhost/api/webhooks/calcom"))).status).toBe(405);
  for (const raw of ["{", "null", "[]"]) expect((await f.gate(request(raw))).status).toBe(400);
  expect(f.dispatch).not.toHaveBeenCalled();
});
test("oversized requests are rejected before dispatch", async () => {
  const f = fixture(); expect((await f.gate(request("a".repeat(262_145)))).status).toBe(413);
  expect(f.dispatch).not.toHaveBeenCalled();
});
test("signed selected delivery volume is bounded", async () => {
  const f = fixture(); for (let i = 0; i < 100; i++) await f.gate(request());
  expect((await f.gate(request())).status).toBe(429); expect(f.dispatch).toHaveBeenCalledTimes(100);
});
