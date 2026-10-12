import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });
const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const tables = ["organizations", "profiles", "org_members", "teams", "team_members", "meetings", "call_signals", "clients", "client_follow_ups", "client_notes", "client_activities", "invitations", "user_preferences", "org_integrations", "chat_saved_drive_docs", "drive_routing_rules", "audit_log"];
const results = [];
for (const table of tables) {
  const column = table === "org_integrations" ? "org_id" : table === "user_preferences" ? "user_id" : "id";
  const { error } = await client.from(table).select(column).limit(1);
  results.push({ table, available: !error, errorCode: error?.code ?? null });
}
console.log(JSON.stringify({ date: "2026-10-12", kind: "Read-only deployed schema availability; only identifier columns requested and no row content recorded", results }, null, 2));
if (results.some((result) => !result.available)) process.exitCode = 1;
