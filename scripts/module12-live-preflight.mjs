// Read-only Phase 5 checks. Never execute migrations or record provider tokens.
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

config({ path: ".env.local", quiet: true });
const qa = config({ path: ".env.drive-qa.local", quiet: true }).parsed;
const output = "output/module12/final-corrections/05-live-preflight.json";
const result = { checkedAt: new Date().toISOString(), scope: "Read-only; no customer rows returned, no schema/settings changes", candidate: {}, schema: [], drive: {}, jaas: {} };
const hashes = JSON.parse(readFileSync("output/module12/final-corrections/04-candidate-hashes.json", "utf8"));
result.candidate = { checkedFiles: Object.keys(hashes).length, changedFiles: Object.entries(hashes)
  .filter(([file, expected]) => !existsSync(file) || createHash("sha256").update(readFileSync(file)).digest("hex") !== expected)
  .map(([file]) => file) };
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) }) } });
for (const [table, columns] of [
  ["meetings", "last_activity_at,calcom_last_event_at,calcom_last_event_hash,company_sync_pending"],
  ["clients", "company_booking_event_at"], ["calcom_booking_aliases", "org_id,booking_uid,meeting_id"],
]) {
  try {
    const { error } = await db.from(table).select(columns).limit(0);
    result.schema.push({ table, columns, available: !error, errorCode: error?.code ?? null });
  } catch { result.schema.push({ table, columns, available: false, errorCode: "REQUEST_FAILED" }); }
}
try {
  const oauth = await fetch("https://oauth2.googleapis.com/token", { method: "POST",
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() ?? "",
      client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() ?? "", refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() ?? "" }),
    signal: AbortSignal.timeout(15000) });
  result.drive.oauthStatus = oauth.status;
  if (oauth.ok && qa?.GOOGLE_DRIVE_FOLDER_ID) {
    const { access_token: token } = await oauth.json();
    const folderResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(qa.GOOGLE_DRIVE_FOLDER_ID)}?fields=appProperties,mimeType,permissions(type)`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    result.drive.folderStatus = folderResponse.status;
    if (folderResponse.ok) {
      const folder = await folderResponse.json();
      result.drive.qaPurpose = folder.appProperties?.purpose === "rh-module12-qa";
      result.drive.isFolder = folder.mimeType === "application/vnd.google-apps.folder";
      result.drive.restricted = folder.permissions?.length > 0 && folder.permissions.every(p => p.type === "user");
    }
  }
} catch { result.drive.requestError = "REQUEST_FAILED"; }
result.drive.ready = result.drive.oauthStatus === 200 && result.drive.folderStatus === 200 && result.drive.qaPurpose && result.drive.isFolder && result.drive.restricted;
result.jaas.credentialsPresent = Boolean(process.env.NEXT_PUBLIC_JAAS_APP_ID && process.env.JAAS_API_KEY_ID && (process.env.JAAS_PRIVATE_KEY || existsSync("keys/jaas_private.pk")));
try {
  const response = await fetch("https://8x8.vc/external_api.js", { signal: AbortSignal.timeout(15000) });
  result.jaas.externalApiStatus = response.status;
  await response.body?.cancel();
} catch { result.jaas.requestError = "REQUEST_FAILED"; }
result.meetingAndCrmCandidateReady = result.candidate.changedFiles.length === 0 && result.schema.every(check => check.available);
writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
if (!result.meetingAndCrmCandidateReady || !result.drive.ready) process.exitCode = 1;
