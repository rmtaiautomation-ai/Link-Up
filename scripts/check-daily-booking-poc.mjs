import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";

config({ path: ".env.local", quiet: true });
const summary = {
  checkedAt: new Date().toISOString(),
  apiKeyPresent: Boolean(process.env.DAILY_API_KEY?.trim()),
  domainPresent: Boolean(process.env.DAILY_DOMAIN?.trim()),
  controlledBookingConfigured: Boolean(process.env.DAILY_BOOKING_POC_UID?.trim() && process.env.DAILY_BOOKING_POC_ORG_ID?.trim()),
  providerRead: "not_run",
  hostedSchema: "not_run",
  sharedTestMeetingsConfigured: Boolean(process.env.DAILY_BACKEND_ORG_ID?.trim() && process.env.DAILY_BACKEND_MEETING_IDS?.trim()),
  tokenEndpointsEnabled: process.env.DAILY_CONFERENCE_TOKENS_ENABLED?.trim() === "true",
  hostedAudioSchema: "not_run",
};
if (summary.apiKeyPresent) {
  try {
    const response = await fetch("https://api.daily.co/v1/rooms?limit=1", {
      headers: { Authorization: `Bearer ${process.env.DAILY_API_KEY.trim()}` },
      redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    summary.providerRead = `HTTP_${response.status}`;
  } catch { summary.providerRead = "request_failed"; }
}
if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await db.from("daily_meeting_rooms").select("meeting_id").limit(0);
    summary.hostedSchema = error ? `not_ready_${error.code || "network_or_transport"}` : "table_available";
    const tokens = await db.from("daily_conference_token_requests").select("meeting_id").limit(0);
    summary.hostedAudioSchema = tokens.error ? `not_ready_${tokens.error.code || "network_or_transport"}` : "table_available";
    if (!tokens.error) {
      const check = await db.rpc("read_daily_conference_room", {
        p_org_id: "00000000-0000-4000-8000-000000000000", p_meeting_id: "00000000-0000-4000-8000-000000000000",
      });
      summary.hostedAudioSchema = check.error ? `rpc_not_ready_${check.error.code || "network_or_transport"}` : "table_and_read_rpc_available";
    }
  } catch { summary.hostedSchema = "request_failed"; }
}
mkdirSync("output/daily-calcom-poc", { recursive: true });
writeFileSync("output/daily-calcom-poc/readiness.json", JSON.stringify(summary, null, 2) + "\n");
mkdirSync("output/daily-migration/phase2", { recursive: true });
writeFileSync("output/daily-migration/phase2/readiness.json", JSON.stringify(summary, null, 2) + "\n");
mkdirSync("output/daily-migration/phase3", { recursive: true });
writeFileSync("output/daily-migration/phase3/readiness.json", JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
