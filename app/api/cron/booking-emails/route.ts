import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBookingEmailConfig } from "@/lib/booking-email/config";
import { runBookingEmailWorker } from "@/lib/booking-email/worker";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.BOOKING_EMAIL_CRON_SECRET;
  const expected = secret && secret.length >= 32 ? Buffer.from(`Bearer ${secret}`) : null;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (!expected || expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const config = getBookingEmailConfig();
    if (!config) return Response.json({ mode: "off", claimed: 0 });
    const counts = await runBookingEmailWorker(createAdminClient(), config);
    return Response.json({ mode: config.mode, ...counts });
  } catch {
    console.error("[booking-email] Worker configuration, storage or completion failed. Review setup and job leases.");
    return Response.json({ error: "Booking email worker is unavailable. Check setup and email job status." }, { status: 503 });
  }
}
