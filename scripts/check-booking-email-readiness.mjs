import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

// Read-only database checks and unsigned HTTP probes. Never claim jobs, send
// email, apply DDL, or print environment values or provider response bodies.
config({ path: ".env.local", quiet: true });
const args = process.argv.slice(2);
const outputIndex = args.indexOf("--output");
const output = outputIndex < 0 ? null : args[outputIndex + 1];
if (outputIndex >= 0 && (!output || output.startsWith("--"))) throw new Error("--output requires a file path.");
const origin = new URL(process.env.BOOKING_EMAIL_SITE_URL || "https://robots-helper-two.vercel.app");
if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error("Use a public HTTPS origin without a path or credentials.");
}
const checks = [];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (url && key) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000) }) } });
  for (const [table, columns] of [
    ["meetings", "booking_version"],
    ["booking_email_jobs", "id,org_id,meeting_id,kind,booking_version,due_at,status,lease_token,payload,provider_id"],
    ["booking_email_provider_events", "event_id,provider_id,event_type,occurred_at"],
  ]) {
    const { error } = await db.from(table).select(columns).limit(0);
    checks.push({ name: `database:${table}`, passed: !error, code: error?.code || null });
  }
} else checks.push({ name: "database:credentials-present", passed: false });

for (const [path, expected] of [["/api/cron/booking-emails", [401]], ["/api/webhooks/resend", [401, 503]]]) {
  try {
    const response = await fetch(new URL(path, origin), { method: "POST", redirect: "manual",
      headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(15000) });
    checks.push({ name: `production:${path}`, passed: expected.includes(response.status), status: response.status });
  } catch (error) {
    checks.push({ name: `production:${path}`, passed: false, code: error.cause?.code || error.name });
  }
}
const configNames = ["RESEND_API_KEY", "BOOKING_EMAIL_FROM", "BOOKING_EMAIL_START_AT", "BOOKING_EMAIL_TEST_TO",
  "BOOKING_EMAIL_CRON_SECRET", "RESEND_WEBHOOK_SECRET"];
const report = { checkedAt: new Date().toISOString(), scope: "Read-only hosted schema and public route protection; configuration presence describes this local process only.",
  checks, localConfiguration: { mode: process.env.BOOKING_EMAIL_MODE || "off",
    organizationConfigured: Boolean(process.env.BOOKING_EMAIL_ORG_ID || process.env.CALCOM_ORG_ID),
    variables: configNames.map(name => ({ name, present: Boolean(process.env[name]) })) },
  limitations: ["Does not verify deployed environment values, SQL function definitions, Cron/Vault, sender-domain verification or email delivery.",
    "A protected unsigned endpoint does not prove that signed provider delivery works."] };
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
if (checks.some(check => !check.passed)) process.exitCode = 1;
