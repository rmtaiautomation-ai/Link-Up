/**
 * Unified storage adapter — Module 5.
 *
 * Abstracts the physical location of chat attachments and voice recordings
 * behind a single interface. Two backends are supported:
 *
 *   1. **Google Drive** — the preferred target (spec §29). Files are stored in
 *      a service-account-owned folder and streamed through an authenticated
 *      API route (`/api/attachments/[id]`). The `storage_path` column stores
 *      `gdrive:<file_id>`.
 *
 *   2. **Supabase Storage** — the legacy backend (Module 4). Existing files
 *      in the `chat-attachments` bucket remain accessible and are served via
 *      Supabase's own signed-URL mechanism, exactly as before. The
 *      `storage_path` column stores `<conversation_id>/<message_id>/<file>`.
 *
 * Backward compatibility is guaranteed: a new upload goes to Drive when
 * credentials are configured, or falls back to Supabase Storage when they are
 * not. Reads detect the backend from the `storage_path` prefix and delegate
 * accordingly. Nothing in the database schema changes — `storage_path` is
 * still a text column, and the caller never needs to know which backend a
 * particular file lives on.
 *
 * This file carries "server-only" because both backends require server
 * credentials (Drive private key, Supabase session cookie).
 */
import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  isDriveConfigured,
  uploadToDrive,
  streamFromDrive,
  getDriveFileMetadata,
  deleteFromDrive,
} from "./drive";
import { sanitizeFileName } from "@/lib/chat/files";

// ---------------------------------------------------------------------------
// Path conventions
// ---------------------------------------------------------------------------

const GDRIVE_PREFIX = "gdrive:";

/** True when a storage_path points to Google Drive rather than Supabase. */
export function isDrivePath(storagePath: string): boolean {
  return storagePath.startsWith(GDRIVE_PREFIX);
}

/** Extracts the Google Drive file ID from a storage path. */
export function driveFileId(storagePath: string): string {
  return storagePath.slice(GDRIVE_PREFIX.length);
}

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

export type UploadResult = {
  storagePath: string;
};

/**
 * Uploads a file to the active storage backend.
 *
 * Returns the `storage_path` to persist in the database. The caller does not
 * choose the backend — this function picks Google Drive when configured, and
 * falls back to Supabase Storage otherwise.
 */
export async function uploadAttachment(
  conversationId: string,
  messageId: string,
  file: File | Blob,
  fileName: string,
  mimeType: string,
): Promise<UploadResult> {
  if (isDriveConfigured()) {
    // Google Drive path — the preferred destination
    const safeName = sanitizeFileName(fileName);
    const driveFileName = `${conversationId}/${messageId}/${Date.now()}-${safeName}`;

    const result = await uploadToDrive(file, driveFileName, mimeType);
    return { storagePath: `${GDRIVE_PREFIX}${result.fileId}` };
  }

  // Supabase Storage fallback — identical to Module 4's original flow
  const supabase = await createClient();
  const safeName = sanitizeFileName(fileName);
  const storagePath = `${conversationId}/${messageId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from("chat-attachments")
    .upload(storagePath, file, { contentType: mimeType });

  if (error) {
    console.error("[storage] Supabase upload failed:", error);
    throw new Error("File could not be uploaded.");
  }

  return { storagePath };
}

// ---------------------------------------------------------------------------
// Download / streaming URLs
// ---------------------------------------------------------------------------

/**
 * Resolves one or more storage paths into URLs the client can use.
 *
 * - **Google Drive paths** (`gdrive:...`) → the authenticated streaming route
 *   `/api/attachments/<fileId>`, which verifies the viewer is a participant
 *   before proxying the file from Drive.
 *
 * - **Supabase paths** → short-lived signed URLs from the `chat-attachments`
 *   bucket, exactly as Module 4 produced them.
 *
 * Returns a map from storage_path to URL. Missing or unresolvable paths are
 * silently omitted — the caller renders "Loading…" for any path not in the
 * map, same as it always did while a signed-URL fetch was in flight.
 */
export async function resolveAttachmentUrls(
  storagePaths: string[],
  client?: import("@supabase/supabase-js").SupabaseClient,
): Promise<Record<string, string>> {
  if (storagePaths.length === 0) return {};

  const urls: Record<string, string> = {};
  const supabasePaths: string[] = [];

  for (const path of storagePaths) {
    if (isDrivePath(path)) {
      const fileId = driveFileId(path);
      urls[path] = `/api/attachments/${fileId}`;
    } else {
      supabasePaths.push(path);
    }
  }

  if (supabasePaths.length > 0) {
    const supabase = client ?? (await createClient());
    const { data } = await supabase.storage
      .from("chat-attachments")
      .createSignedUrls(supabasePaths, 3600);

    if (data) {
      for (const row of data) {
        if (row.signedUrl && row.path) urls[row.path] = row.signedUrl;
      }
    }
  }

  return urls;
}

// ---------------------------------------------------------------------------
// Streaming for the API route
// ---------------------------------------------------------------------------

/**
 * Streams a Google Drive file. Used by the `/api/attachments/[id]` route
 * handler after it has verified that the caller is a conversation participant.
 */
export async function streamDriveFile(fileId: string): Promise<Response> {
  return streamFromDrive(fileId);
}

/**
 * Returns metadata for a Google Drive file.
 */
export async function getDriveMetadata(
  fileId: string,
): Promise<{ name: string; mimeType: string; size: number }> {
  return getDriveFileMetadata(fileId);
}

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------

/**
 * Deletes a file from whatever backend it lives on. Used only for rollback
 * when a database insert fails after the upload succeeded.
 */
export async function deleteAttachment(storagePath: string): Promise<void> {
  if (isDrivePath(storagePath)) {
    await deleteFromDrive(driveFileId(storagePath));
  } else {
    const supabase = await createClient();
    await supabase.storage.from("chat-attachments").remove([storagePath]);
  }
}
