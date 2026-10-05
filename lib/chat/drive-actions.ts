"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError } from "@/lib/members/errors";
import {
  createGoogleDoc,
  resolveDriveFolder,
} from "./drive-docs";
import {
  detectDocumentTitle,
  sanitizeDocTitle,
} from "./drive-title";
import type { SavedDriveDocInfo } from "./types";

export type SaveMessageInput = {
  messageId: string;
  title?: string;
  folderName?: string;
  forceNewCopy?: boolean;
  includeFooter?: boolean;
};

export type SaveMessageResult =
  | {
      ok: true;
      doc: SavedDriveDocInfo;
    }
  | {
      ok: false;
      alreadySaved?: boolean;
      existingDoc?: SavedDriveDocInfo;
      error: string;
    };

export type DriveSavePreviewResult =
  | {
      ok: true;
      preview: {
        messageId: string;
        title: string;
        confidence: "high" | "low";
        ruleMatched: string;
        folderName: string;
        isFallback: boolean;
        alreadySaved: boolean;
        existingDoc?: SavedDriveDocInfo;
      };
    }
  | {
      ok: false;
      error: string;
    };

const UuidSchema = z.string().uuid("Invalid message ID");

const SaveMessageInputSchema = z.object({
  messageId: z.string().uuid("Invalid message ID"),
  title: z.string().trim().max(200).optional(),
  folderName: z.string().trim().max(150).optional(),
  forceNewCopy: z.boolean().optional(),
  includeFooter: z.boolean().optional(),
});

/**
 * Generates a pre-save preview for a message (§8-§19).
 * Resolves the deterministic title and folder, and checks for prior saves.
 */
export async function getDriveSavePreview(messageId: string): Promise<DriveSavePreviewResult> {
  const parsedId = UuidSchema.safeParse(messageId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid message ID format." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "You must be signed in to access chat documents." };
  }

  const orgId = access.membership.orgId;
  const supabase = await createClient();

  // Fetch message ensuring conversation participant isolation
  const { data: message, error: msgError } = await supabase
    .from("messages")
    .select(`
      id,
      body,
      conversation_id,
      deleted_at,
      conversations!inner (
        org_id
      )
    `)
    .eq("id", parsedId.data)
    .single();

  if (msgError || !message || message.deleted_at) {
    return { ok: false, error: "Message could not be found or has been deleted." };
  }

  // Check if message was already saved
  const { data: existingSaves } = await supabase
    .from("chat_saved_drive_docs")
    .select("id, drive_file_id, drive_file_name, drive_folder_name, drive_url, created_at")
    .eq("message_id", message.id)
    .order("created_at", { ascending: false });

  const firstSave = existingSaves?.[0];
  const alreadySaved = !!firstSave;
  const existingDoc: SavedDriveDocInfo | undefined = firstSave
    ? {
        id: firstSave.id,
        driveFileId: firstSave.drive_file_id,
        driveFileName: firstSave.drive_file_name,
        driveFolderName: firstSave.drive_folder_name,
        driveUrl: firstSave.drive_url,
        savedAt: firstSave.created_at,
      }
    : undefined;

  // Title detection & folder routing preview
  const detected = detectDocumentTitle(message.body);
  const resolvedFolder = await resolveDriveFolder(orgId, detected.title, message.body, supabase);

  return {
    ok: true,
    preview: {
      messageId: message.id,
      title: detected.title,
      confidence: detected.confidence,
      ruleMatched: detected.ruleMatched,
      folderName: resolvedFolder.folderName,
      isFallback: resolvedFolder.isFallback,
      alreadySaved,
      existingDoc,
    },
  };
}

/**
 * Saves a chat message to Google Drive as a native Google Doc (§12, §13, §40).
 * Enforces chat.save_to_drive permission, prevents duplicate saves unless forced,
 * uploads to Drive, logs audit trail, and records the save in PostgreSQL.
 */
export async function saveMessageToGoogleDoc(input: SaveMessageInput): Promise<SaveMessageResult> {
  const parsed = SaveMessageInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input parameters." };
  }

  // 1. Authorization Gate (§3)
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "You must be signed in to save documents." };
  }

  const hasPermission =
    access.membership.role === "primary_admin" ||
    access.membership.permissions.includes("chat.save_to_drive");
  if (!hasPermission) {
    return {
      ok: false,
      error: "You do not have permission to save messages to Google Drive. Contact your Primary Administrator.",
    };
  }

  const orgId = access.membership.orgId;
  const viewer = access.viewer;
  const supabase = await createClient();

  // 2. Fetch message & enforce participant access
  const { data: message, error: msgError } = await supabase
    .from("messages")
    .select(`
      id,
      body,
      conversation_id,
      deleted_at,
      conversations!inner (
        org_id
      )
    `)
    .eq("id", parsed.data.messageId)
    .single();

  if (msgError || !message || message.deleted_at) {
    return { ok: false, error: "Message could not be found or has been deleted." };
  }

  // 3. Duplicate Save Protection (§22, §41)
  const { data: existingSaves } = await supabase
    .from("chat_saved_drive_docs")
    .select("id, drive_file_id, drive_file_name, drive_folder_name, drive_url, created_at")
    .eq("message_id", message.id)
    .order("created_at", { ascending: false });

  const existing = existingSaves?.[0];
  if (existing && !parsed.data.forceNewCopy) {
    return {
      ok: false,
      alreadySaved: true,
      existingDoc: {
        id: existing.id,
        driveFileId: existing.drive_file_id,
        driveFileName: existing.drive_file_name,
        driveFolderName: existing.drive_folder_name,
        driveUrl: existing.drive_url,
        savedAt: existing.created_at,
      },
      error: "This message was already saved to Google Drive.",
    };
  }

  // 4. Resolve Title & Target Folder
  let docTitle = parsed.data.title;
  if (!docTitle || !docTitle.trim()) {
    const detected = detectDocumentTitle(message.body);
    docTitle = detected.title;
  }
  docTitle = sanitizeDocTitle(docTitle) || "Chat Document";

  let targetFolderName = parsed.data.folderName;
  if (!targetFolderName || !targetFolderName.trim()) {
    const resolved = await resolveDriveFolder(orgId, docTitle, message.body, supabase);
    targetFolderName = resolved.folderName;
  }

  // 5. Create native Google Doc in Google Drive (§12, §13, §25)
  const saverName = viewer.fullName || viewer.email || "Robots Helper User";
  let docResult;
  try {
    docResult = await createGoogleDoc({
      title: docTitle,
      body: message.body,
      saverName,
      folderName: targetFolderName,
      savedAt: new Date(),
      includeFooter: parsed.data.includeFooter,
    });
  } catch (err: unknown) {
    console.error("[drive-actions] createGoogleDoc error:", err);
    const msg = err instanceof Error ? err.message : "Failed to create document in Google Drive.";
    return { ok: false, error: msg };
  }

  // 6. Record save in database
  const { data: inserted, error: insertError } = await supabase
    .from("chat_saved_drive_docs")
    .insert({
      org_id: orgId,
      message_id: message.id,
      drive_file_id: docResult.fileId,
      drive_file_name: docResult.name,
      drive_folder_name: docResult.folderName,
      drive_url: docResult.editUrl,
      saved_by: viewer.userId,
    })
    .select("id, drive_file_id, drive_file_name, drive_folder_name, drive_url, created_at")
    .single();

  if (insertError || !inserted) {
    return {
      ok: false,
      error: describeActionError(insertError, "Failed to record saved document in database."),
    };
  }

  // 7. Audit Log (§40)
  await supabase.rpc("log_audit", {
    p_org_id: orgId,
    p_action: "chat.saved_to_drive",
    p_target_type: "message",
    p_target_id: message.id,
    p_metadata: {
      drive_file_id: docResult.fileId,
      drive_url: docResult.editUrl,
      title: docResult.name,
      folder_name: docResult.folderName,
      saved_doc_id: inserted.id,
    },
  });

  revalidatePath("/chats");

  return {
    ok: true,
    doc: {
      id: inserted.id,
      driveFileId: inserted.drive_file_id,
      driveFileName: inserted.drive_file_name,
      driveFolderName: inserted.drive_folder_name,
      driveUrl: inserted.drive_url,
      savedAt: inserted.created_at,
    },
  };
}

/**
 * Checks the saved status for an individual message.
 */
export async function getMessageSavedStatus(messageId: string): Promise<{
  saved: boolean;
  doc?: SavedDriveDocInfo;
}> {
  const parsedId = UuidSchema.safeParse(messageId);
  if (!parsedId.success) return { saved: false };

  const supabase = await createClient();
  const { data } = await supabase
    .from("chat_saved_drive_docs")
    .select("id, drive_file_id, drive_file_name, drive_folder_name, drive_url, created_at")
    .eq("message_id", parsedId.data)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return { saved: false };

  return {
    saved: true,
    doc: {
      id: data.id,
      driveFileId: data.drive_file_id,
      driveFileName: data.drive_file_name,
      driveFolderName: data.drive_folder_name,
      driveUrl: data.drive_url,
      savedAt: data.created_at,
    },
  };
}
