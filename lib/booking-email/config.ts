import "server-only";
import { z } from "zod";

export type BookingEmailConfig = {
  mode: "test" | "live"; apiKey: string; from: string; replyTo?: string;
  siteUrl: string; startAt: string; testTo?: string; orgId: string;
};

/** Optional integration: validate only when running its worker, never on app startup. */
export function getBookingEmailConfig(): BookingEmailConfig | null {
  const mode = process.env.BOOKING_EMAIL_MODE ?? "off";
  if (mode === "off") return null;
  if (mode !== "test" && mode !== "live") throw new Error("BOOKING_EMAIL_MODE must be off, test or live.");
  const apiKey = z.string().min(10).safeParse(process.env.RESEND_API_KEY);
  const from = process.env.BOOKING_EMAIL_FROM?.trim() ?? "";
  const fromAddress = from.match(/<([^<>]+)>$/)?.[1] ?? from;
  const siteUrl = process.env.BOOKING_EMAIL_SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  let origin: URL;
  try { origin = new URL(siteUrl ?? ""); } catch { throw new Error("Set BOOKING_EMAIL_SITE_URL to the production HTTPS origin."); }
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
      ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
    throw new Error("BOOKING_EMAIL_SITE_URL must be a public HTTPS origin.");
  }
  const startAt = z.iso.datetime({ offset: true }).safeParse(process.env.BOOKING_EMAIL_START_AT);
  const orgId = z.uuid().safeParse(process.env.BOOKING_EMAIL_ORG_ID?.trim() || process.env.CALCOM_ORG_ID);
  if (!apiKey.success || !z.email().safeParse(fromAddress).success || /[\r\n]/.test(from)) {
    throw new Error("Configure a Resend API key and verified BOOKING_EMAIL_FROM sender.");
  }
  if (!startAt.success) throw new Error("Set BOOKING_EMAIL_START_AT to the activation time in ISO format.");
  if (!orgId.success) throw new Error("Set BOOKING_EMAIL_ORG_ID to the organization receiving Cal.com bookings.");
  const replyTo = process.env.BOOKING_EMAIL_REPLY_TO?.trim() || undefined;
  if (replyTo && !z.email().safeParse(replyTo).success) throw new Error("Invalid BOOKING_EMAIL_REPLY_TO address.");
  const testTo = process.env.BOOKING_EMAIL_TEST_TO?.trim() || undefined;
  if (mode === "test" && !z.email().safeParse(testTo).success) throw new Error("Test mode requires BOOKING_EMAIL_TEST_TO.");
  return { mode, apiKey: apiKey.data, from, replyTo, siteUrl: origin.origin, startAt: startAt.data, testTo, orgId: orgId.data };
}

export function bookingEmailSetupStatus(orgId?: string) {
  try {
    const config = getBookingEmailConfig();
    if (config && orgId && config.orgId !== orgId) return { ready: false, mode: "off", message: "Email sending is not enabled for this organization." };
    return { ready: Boolean(config), mode: config?.mode ?? "off", message: config ? "Email worker configured." : "Email sending is off." };
  } catch (error) {
    return { ready: false, mode: "incomplete", message: error instanceof Error ? error.message : "Email setup is incomplete." };
  }
}
