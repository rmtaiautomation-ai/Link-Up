import { Webhook } from "svix";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ createAdmin: vi.fn(), rpc: vi.fn(), worker: vi.fn(), config: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: state.createAdmin }));
vi.mock("@/lib/booking-email/config", () => ({ getBookingEmailConfig: state.config }));
vi.mock("@/lib/booking-email/worker", () => ({ runBookingEmailWorker: state.worker }));
import { POST as cron } from "@/app/api/cron/booking-emails/route";
import { POST as delivery } from "@/app/api/webhooks/resend/route";

const cronSecret = "qa-32-character-or-longer-cron-secret";
const webhookSecret = "whsec_" + Buffer.from("qa-webhook-signing-secret-32bytes").toString("base64");
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("BOOKING_EMAIL_CRON_SECRET", cronSecret); vi.stubEnv("RESEND_WEBHOOK_SECRET", webhookSecret);
  state.createAdmin.mockReturnValue({ rpc: state.rpc }); state.rpc.mockResolvedValue({ error: null });
  state.config.mockReturnValue({ mode: "test" }); state.worker.mockResolvedValue({ claimed: 1, accepted: 1 });
});
afterEach(() => vi.unstubAllEnvs());
function cronRequest(value?: string) {
  return new Request("https://app.example.com/api/cron/booking-emails", { method: "POST", headers: value ? { authorization: value } : {} });
}
function deliveryRequest(body = JSON.stringify({ type: "email.delivered", created_at: new Date().toISOString(), data: { email_id: "email-1" } }),
  date = new Date(), signatureValid = true) {
  const signature = new Webhook(webhookSecret).sign("event-1", date, body);
  return new Request("https://app.example.com/api/webhooks/resend", { method: "POST", body,
    headers: { "svix-id": "event-1", "svix-timestamp": `${Math.floor(date.getTime() / 1000)}`,
      "svix-signature": signatureValid ? signature : "v1,invalid" } });
}

test.each([undefined, "Bearer wrong", "Basic abc"])("unauthorized cron request does no work (%s)", async header => {
  expect((await cron(cronRequest(header))).status).toBe(401); expect(state.createAdmin).not.toHaveBeenCalled();
});
test("a missing cron secret fails closed", async () => {
  vi.stubEnv("BOOKING_EMAIL_CRON_SECRET", ""); expect((await cron(cronRequest(`Bearer ${cronSecret}`))).status).toBe(401);
});
test("off mode accepts authenticated cron without claiming any jobs", async () => {
  state.config.mockReturnValue(null);
  expect(await (await cron(cronRequest(`Bearer ${cronSecret}`))).json()).toEqual({ mode: "off", claimed: 0 });
  expect(state.createAdmin).not.toHaveBeenCalled();
});
test("configured authenticated worker returns nonsecret summary counts", async () => {
  expect(await (await cron(cronRequest(`Bearer ${cronSecret}`))).json()).toEqual({ mode: "test", claimed: 1, accepted: 1 });
  expect(state.worker).toHaveBeenCalledOnce();
});
test("worker errors return retryable 503 without exposing credentials or query details", async () => {
  state.worker.mockRejectedValue(new Error("private database details"));
  const result = await cron(cronRequest(`Bearer ${cronSecret}`)); expect(result.status).toBe(503);
  expect(await result.text()).not.toContain("private database");
});
test("real Svix verification accepts a signed event and records only minimal delivery fields", async () => {
  expect((await delivery(deliveryRequest())).status).toBe(200);
  expect(state.rpc).toHaveBeenCalledWith("record_booking_email_provider_event", expect.objectContaining({
    p_event_id: "event-1", p_provider_id: "email-1", p_event_type: "email.delivered" }));
});
test("invalid and stale signatures cannot alter delivery status", async () => {
  expect((await delivery(deliveryRequest(undefined, new Date(), false))).status).toBe(401);
  expect((await delivery(deliveryRequest(undefined, new Date(Date.now() - 3600000)))).status).toBe(401);
  expect(state.createAdmin).not.toHaveBeenCalled();
});
test("missing webhook setup is explicit and does not trust unsigned events", async () => {
  vi.stubEnv("RESEND_WEBHOOK_SECRET", ""); expect((await delivery(deliveryRequest())).status).toBe(503);
});
test.each(["{", JSON.stringify({ type: "email.delivered", data: {} })])("signed malformed event is rejected (%s)", async body => {
  expect((await delivery(deliveryRequest(body))).status).toBe(400); expect(state.createAdmin).not.toHaveBeenCalled();
});
test("verified unrelated events are acknowledged without database writes", async () => {
  const body = JSON.stringify({ type: "email.opened", created_at: new Date().toISOString(), data: { email_id: "email-1" } });
  expect(await (await delivery(deliveryRequest(body))).json()).toEqual({ success: true, ignored: true });
  expect(state.createAdmin).not.toHaveBeenCalled();
});

test.each(["contact.created", "future.event"])("all-events subscriptions acknowledge signed %s payloads without email fields", async type => {
  const body = JSON.stringify({ type, data: { id: "non-email-event" } });
  const result = await delivery(deliveryRequest(body));
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ success: true, ignored: true });
  expect(state.createAdmin).not.toHaveBeenCalled();
});

test("untracked events still require a valid signature", async () => {
  const body = JSON.stringify({ type: "contact.created", data: { id: "non-email-event" } });
  expect((await delivery(deliveryRequest(body, new Date(), false))).status).toBe(401);
  expect(state.createAdmin).not.toHaveBeenCalled();
});
test("delivery storage failure requests provider retry", async () => {
  state.rpc.mockResolvedValue({ error: { code: "storage_unavailable" } });
  expect((await delivery(deliveryRequest())).status).toBe(503);
});
