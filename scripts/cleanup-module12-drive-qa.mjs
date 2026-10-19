import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

config({ path: ".env.local", quiet: true });
const qa = config({ path: ".env.drive-qa.local", quiet: true }).parsed;
const folderId = qa?.GOOGLE_DRIVE_FOLDER_ID;
if (!folderId) throw new Error("Missing disposable QA folder.");
const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST", body: new URLSearchParams({ grant_type: "refresh_token",
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
    refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? "" }), signal: AbortSignal.timeout(15000),
});
if (!tokenRes.ok) throw new Error(`QA OAuth unavailable (${tokenRes.status}).`);
const { access_token: token } = await tokenRes.json();
const headers = { Authorization: `Bearer ${token}` };
async function request(path, method = "GET") {
  return fetch(`https://www.googleapis.com/drive/v3/files/${path}`, { method, headers, signal: AbortSignal.timeout(15000) });
}
const folderRes = await request(`${encodeURIComponent(folderId)}?fields=appProperties,mimeType,permissions(type)`);
if (!folderRes.ok) throw new Error("QA folder inaccessible.");
const folder = await folderRes.json();
if (folder.appProperties?.purpose !== "rh-module12-qa" || folder.mimeType !== "application/vnd.google-apps.folder") {
  throw new Error("Refusing cleanup outside the app-created QA folder.");
}
const folderRestricted = folder.permissions?.length > 0 && folder.permissions.every(permission => permission.type === "user");
if (!folderRestricted) throw new Error("QA folder permissions are not restricted to users; review before cleanup.");
const files = [];
let nextPageToken;
do {
  const query = new URLSearchParams({ q: `'${folderId}' in parents and trashed = false`, fields: "nextPageToken,files(id,name)", pageSize: "100" });
  if (nextPageToken) query.set("pageToken", nextPageToken);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${query}`, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`QA inventory failed (${res.status}).`);
  const body = await res.json(); files.push(...body.files); nextPageToken = body.nextPageToken;
} while (nextPageToken);

const qaName = /^[\da-f-]{36}\/[\da-f-]{36}\/\d{13}-(?:e2e-[a-z\d]+-notes\.txt|voice\.webm|rh-qa-[a-z\d]+\.txt)$/i;
const result = { checkedAt: new Date().toISOString(), folderRetained: true, folderRestricted, inventoried: files.length,
  providerFilesRemoved: 0, qaMessagesRemoved: 0, unknownFilesRetained: 0, failures: [], publicPermissionFound: false };
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } });
for (const file of files) {
  if (!qaName.test(file.name)) { result.unknownFilesRetained++; continue; }
  const metaRes = await request(`${encodeURIComponent(file.id)}?fields=parents,permissions(type)`);
  if (!metaRes.ok) throw new Error("Cannot verify QA file ownership boundary.");
  const meta = await metaRes.json();
  if (meta.parents?.length !== 1 || meta.parents[0] !== folderId) throw new Error("QA file parent changed; refusing deletion.");
  if (meta.permissions?.some(permission => permission.type !== "user")) result.publicPermissionFound = true;

  // Restrict database cleanup to records linked to this exact generated QA file,
  // and only when the message author is a dedicated example.com test identity.
  const messageIds = new Set();
  for (const table of ["message_attachments", "voice_messages"]) {
    const { data, error } = await db.from(table).select("message_id").eq("storage_path", `gdrive:${file.id}`);
    if (error) throw new Error("QA metadata lookup failed.");
    for (const row of data) messageIds.add(row.message_id);
  }
  for (const messageId of messageIds) {
    const { data: message, error } = await db.from("messages").select("sender_id").eq("id", messageId).single();
    if (error) throw new Error("QA message lookup failed.");
    const { data: author, error: authorError } = await db.from("profiles").select("email").eq("id", message.sender_id).single();
    if (authorError || !/^(?:demo\.[a-z]+|rh-test-[\w-]+)@example\.com$/.test(author.email ?? "")) {
      throw new Error("Refusing cleanup of a non-QA author's message.");
    }
    const { error: deleteError } = await db.from("messages").delete().eq("id", messageId);
    if (deleteError) throw new Error("QA message cleanup failed.");
    result.qaMessagesRemoved++;
  }
  const removed = await request(encodeURIComponent(file.id), "DELETE");
  if ([204, 404].includes(removed.status)) result.providerFilesRemoved++;
  else result.failures.push({ operation: "provider cleanup", status: removed.status });
}
writeFileSync("output/module12/final-corrections/02-oauth-qa-cleanup.json", JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
if (result.failures.length || result.publicPermissionFound) process.exitCode = 1;
