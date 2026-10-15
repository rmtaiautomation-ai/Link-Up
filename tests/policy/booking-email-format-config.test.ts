import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getBookingEmailConfig } from "../../lib/booking-email/config";
import { buildBookingEmail } from "../../lib/booking-email/template";
import { EmailSendError, sendBookingEmail } from "../../lib/booking-email/resend";

const appointment = { clientName: 'Tina <script>alert("x")</script>', title: "Consultation & planning",
  startsAt: "2026-10-30T08:00:00Z", endsAt: "2026-10-30T09:00:00Z", timezone: "Asia/Manila", bookingUid: "new/uid?test" };
const options = { kind: "confirmation" as const, siteUrl: "https://app.example.com", from: "Team <bookings@example.com>", to: "qa@example.com" };
beforeEach(() => {
  vi.stubEnv("BOOKING_EMAIL_MODE", "test"); vi.stubEnv("RESEND_API_KEY", "re_test_placeholder_key");
  vi.stubEnv("BOOKING_EMAIL_FROM", options.from); vi.stubEnv("BOOKING_EMAIL_SITE_URL", options.siteUrl);
  vi.stubEnv("BOOKING_EMAIL_START_AT", "2026-10-15T00:00:00Z"); vi.stubEnv("BOOKING_EMAIL_TEST_TO", "qa@example.com");
  vi.stubEnv("BOOKING_EMAIL_ORG_ID", "10000000-0000-4000-8000-000000000001");
  vi.stubEnv("BOOKING_EMAIL_REPLY_TO", "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
test("off mode needs no provider credentials", () => {
  vi.stubEnv("BOOKING_EMAIL_MODE", "off"); vi.stubEnv("RESEND_API_KEY", ""); expect(getBookingEmailConfig()).toBeNull();
});
test("validated test configuration routes to the designated recipient", () => {
  expect(getBookingEmailConfig()).toMatchObject({ mode: "test", testTo: "qa@example.com", siteUrl: options.siteUrl });
});
test.each([
  ["BOOKING_EMAIL_MODE", "unknown"], ["RESEND_API_KEY", ""], ["BOOKING_EMAIL_FROM", "invalid"],
  ["BOOKING_EMAIL_FROM", "valid@example.com\r\nBcc: someone@example.com"], ["BOOKING_EMAIL_TEST_TO", ""],
  ["BOOKING_EMAIL_START_AT", ""], ["BOOKING_EMAIL_ORG_ID", "invalid"], ["BOOKING_EMAIL_REPLY_TO", "invalid"],
  ["BOOKING_EMAIL_SITE_URL", "http://localhost:3000"], ["BOOKING_EMAIL_SITE_URL", "https://user:pass@app.example.com"],
  ["BOOKING_EMAIL_SITE_URL", "https://app.example.com/another-path"],
])("invalid configuration fails closed: %s", (key, value) => {
  vi.stubEnv(key, value); expect(() => getBookingEmailConfig()).toThrow();
});
test("template escapes customer input, renders Manila time and encodes the current booking UID", () => {
  const message = buildBookingEmail(appointment, options);
  expect(message.html).not.toContain("<script>"); expect(message.html).toContain("&lt;script&gt;");
  expect(message.text).toContain("4:00 PM"); expect(message.text).toContain("Asia/Manila");
  expect(message.text).toContain("https://app.example.com/guest/meeting/new%2Fuid%3Ftest");
  expect(message.to).toEqual(["qa@example.com"]);
});
test("updated message identifies changed details and invalid timezones fall back to UTC", () => {
  const message = buildBookingEmail({ ...appointment, timezone: "invalid-zone" }, { ...options, kind: "updated" });
  expect(message.subject).toContain("Updated appointment"); expect(message.text).toContain("updated appointment details");
  expect(message.text).toContain("UTC");
});
test("provider retries use a stable idempotency key and JSON payload", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ id: "email-1" })); vi.stubGlobal("fetch", fetcher);
  const message = buildBookingEmail(appointment, options);
  expect(await sendBookingEmail(message, "test-key", "job-1")).toBe("email-1");
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: "POST", redirect: "error",
    headers: { "Idempotency-Key": "booking-email/job-1" }, body: JSON.stringify(message) });
});
test.each([429, 500, 503])("temporary provider response %s is retryable", async status => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Provider internal details", { status })));
  await expect(sendBookingEmail(buildBookingEmail(appointment, options), "test-key", "job")).rejects.toMatchObject({ retryable: true, code: `provider_http_${status}` });
});
test("permanent errors do not retry or expose provider response bodies", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private response", { status: 422 })));
  await expect(sendBookingEmail(buildBookingEmail(appointment, options), "test-key", "job")).rejects.toEqual(new EmailSendError(false, "provider_http_422", false));
});
test("network ambiguity remains retryable with identical provider identity", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private connection details")));
  await expect(sendBookingEmail(buildBookingEmail(appointment, options), "test-key", "job")).rejects.toMatchObject({ retryable: true, ambiguous: true });
});
