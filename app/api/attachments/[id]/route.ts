import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { streamDriveFile } from "@/lib/storage";

/**
 * Authenticated attachment streaming route — Module 5 (spec §29).
 *
 * Verifies that the requesting user has an active session and has permission
 * to access the message the attachment belongs to. All permission checking is
 * delegated to database Row Level Security on message_attachments and
 * voice_messages, which invokes can_access_message() — enforcing organization
 * isolation, conversation participation, and soft-delete status.
 *
 * Direct links to Google Drive are never exposed to clients; all access is
 * proxied through this authenticated endpoint.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return new Response("Invalid attachment identifier.", { status: 400 });
  }

  const supabase = await createClient();

  // Verify the user is authenticated
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Attempt to resolve as file attachment (RLS verifies access)
  const gdrivePath = `gdrive:${id}`;

  const { data: attachment } = await supabase
    .from("message_attachments")
    .select("id, file_name, mime_type, byte_size")
    .eq("storage_path", gdrivePath)
    .maybeSingle();

  let fileName = attachment?.file_name;
  let mimeType = attachment?.mime_type;
  const byteSize = attachment?.byte_size;

  if (!attachment) {
    // Attempt to resolve as voice message (RLS verifies access)
    const { data: voice } = await supabase
      .from("voice_messages")
      .select("id")
      .eq("storage_path", gdrivePath)
      .maybeSingle();

    if (!voice) {
      // Either doesn't exist or RLS denied access to non-participant / other org
      return new Response("Attachment not found or access denied.", { status: 404 });
    }

    fileName = "voice-message.webm";
    mimeType = "audio/webm";
  }

  try {
    const driveRes = await streamDriveFile(id);
    const headers = new Headers();

    if (mimeType) {
      headers.set("Content-Type", mimeType);
    }
    if (byteSize) {
      headers.set("Content-Length", String(byteSize));
    }
    // Recheck RLS on every retrieval, including after membership is revoked.
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    if (fileName) {
      headers.set("Content-Disposition", `inline; filename="${encodeURIComponent(fileName)}"`);
    }

    return new Response(driveRes.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[api/attachments] failed to stream drive file:", err);
    return new Response("Failed to retrieve file from storage.", { status: 502 });
  }
}
