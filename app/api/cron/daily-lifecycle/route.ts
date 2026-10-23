import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDailyLifecycleWorker } from "@/lib/daily/lifecycle";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.DAILY_LIFECYCLE_CRON_SECRET;
  const expected = secret && secret.length >= 32 ? Buffer.from(`Bearer ${secret}`) : null;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (!expected || received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    return Response.json(await runDailyLifecycleWorker(createAdminClient()), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Meeting cleanup is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
