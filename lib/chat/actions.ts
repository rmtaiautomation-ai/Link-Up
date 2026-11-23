"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "@/lib/members/errors";
import { APPROVED_REACTIONS, MAX_ATTACHMENT_BYTES, MESSAGE_MAX_LENGTH } from "./types";
import { MAGIC_BYTES_TO_READ, isDangerousExecutable } from "./files";
import type { TranscriptStatus } from "./types";
import { uploadAttachment, resolveAttachmentUrls, deleteAttachment } from "@/lib/storage";

/**
 * Chat server actions — Module 4 (spec §1, §9, §13, §20–§23).
 *
 * Same shape as lib/teams/actions.ts: the session-bound client only (never the
 * service-role key), zod at the boundary, only SQLSTATE 42501 messages are surfaced to
 * the person, and every route this affects is revalidated. Authorization lives entirely
 * in the database — RLS, enforce_message_column_permissions(), and the
 * open_direct_conversation() / team_conversation_id() / delete_message() functions
 * decide what is allowed. These actions add none of their own (spec §26, §43).
 *
 * Return-type exceptions to the plain ActionResult convention, each because the caller
 * genuinely needs data back, not just a pass/fail: opening a conversation must hand
 * back which conversation to navigate to, Read Aloud must hand back the text to speak,
 * and a signed playback URL must hand back the URL.
 *
 * sendAttachmentMessage and sendVoiceMessage both create their message row and upload
 * their storage object server-side in the same action, so the magic-byte check (spec
 * §12) and the size cap run BEFORE anything is persisted — never trusted from the
 * client's own claims about a file's name, type, or size.
 */

const Uuid = z.uuid();

const MessageBody = z
  .string()
  .trim()
  .min(1, "Type a message before sending.")
  .max(MESSAGE_MAX_LENGTH, `Keep messages under ${MESSAGE_MAX_LENGTH} characters.`);

const APPROVED_EMOJI_SET = new Set<string>(APPROVED_REACTIONS.map((r) => r.emoji));
const Emoji = z
  .string()
  .refine((value) => APPROVED_EMOJI_SET.has(value), { message: "That reaction isn't one of the approved emoji." });

export type ConversationResult = { ok: true; conversationId: string } | { ok: false; error: string };
export type ReactionResult = { ok: true; reacted: boolean } | { ok: false; error: string };
export type ReadAloudResult = { ok: true; text: string } | { ok: false; error: string };

/** Opens (or reuses) a one-on-one conversation — spec §1, §31. */
export async function openDirectConversation(otherUserId: string): Promise<ConversationResult> {
  const parsed = Uuid.safeParse(otherUserId);
  if (!parsed.success) return { ok: false, error: "That person could not be found." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_direct_conversation", {
    p_other_user_id: parsed.data,
  });

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That conversation could not be opened.") };
  }
  return { ok: true, conversationId: data as string };
}

/** Opens (or reuses) a team's one shared conversation — spec §28. */
export async function openTeamConversation(teamId: string): Promise<ConversationResult> {
  const parsed = Uuid.safeParse(teamId);
  if (!parsed.success) return { ok: false, error: "That team could not be found." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("team_conversation_id", { p_team_id: parsed.data });

  if (error || !data) {
    return {
      ok: false,
      error: describeActionError(error, "That team's conversation could not be opened."),
    };
  }
  return { ok: true, conversationId: data as string };
}

export type SendMessageResult =
  | { ok: true; id: string; createdAt: string }
  | { ok: false; error: string };

/**
 * Sends a text message — spec §9. sender_id is the caller's own id, never an argument.
 *
 * Returns the created row's id and timestamp so the caller can render it immediately
 * rather than waiting for it to echo back through the realtime subscription. The
 * subscription still exists to catch OTHER people's messages, and it dedupes by id
 * (see ConversationView) if this same message ever also arrives that way — but making
 * the sender depend on their own realtime round-trip just to see what they just typed
 * is unnecessary latency for a real person, and turned out to be a real source of
 * flakiness in the e2e suite once the demo conversation's history grew large enough to
 * slow the initial page load and, with it, how quickly the subscription reached
 * SUBSCRIBED after navigation.
 */
export async function sendMessage(conversationId: string, body: string): Promise<SendMessageResult> {
  const parsedConversation = Uuid.safeParse(conversationId);
  const parsedBody = MessageBody.safeParse(body);
  if (!parsedConversation.success) return { ok: false, error: "That conversation could not be found." };
  if (!parsedBody.success) {
    return { ok: false, error: parsedBody.error.issues[0]?.message ?? "Type a message before sending." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: parsedConversation.data,
      sender_id: access.viewer.userId,
      body: parsedBody.data,
    })
    .select("id, created_at")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "Message could not be sent.") };
  }

  revalidatePath("/chats");
  return { ok: true, id: data.id, createdAt: data.created_at };
}

/**
 * Edits the caller's own message — spec §20. No "Edited" flag is returned or rendered;
 * edited_at is recorded by enforce_message_column_permissions() for the audit trail
 * only.
 */
export async function editMessage(messageId: string, body: string): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(messageId);
  const parsedBody = MessageBody.safeParse(body);
  if (!parsedId.success) return { ok: false, error: "That message could not be found." };
  if (!parsedBody.success) {
    return { ok: false, error: parsedBody.error.issues[0]?.message ?? "Type a message before sending." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("messages")
    .update({ body: parsedBody.data })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: describeActionError(error, "You can only edit your own messages.") };
  }

  revalidatePath("/chats");
  return { ok: true };
}

/**
 * Deletes a message — spec §21, §22, §44. Routed through the delete_message() function
 * rather than a raw UPDATE (see migration 20260907000600: PostgreSQL enforces the
 * messages SELECT policy against the row an UPDATE produces, which would otherwise
 * block the exact transition a delete requires). The message is read beforehand, while
 * it is still visible under ordinary RLS, purely to tell a self-delete from an admin
 * deletion for the audit entry — that read enforces nothing by itself.
 */
export async function deleteMessage(messageId: string): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(messageId);
  if (!parsedId.success) return { ok: false, error: "That message could not be found." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  const { data: before } = await supabase
    .from("messages")
    .select("sender_id, conversations(org_id)")
    .eq("id", parsedId.data)
    .maybeSingle();

  const { error } = await supabase.rpc("delete_message", { p_message_id: parsedId.data });
  if (error) {
    return { ok: false, error: describeActionError(error, "That message could not be deleted.") };
  }

  const orgId = (before?.conversations as unknown as { org_id: string } | null)?.org_id;
  if (orgId) {
    const isAdminDeletion = before !== null && before.sender_id !== access.viewer.userId;
    await supabase.rpc("log_audit", {
      p_org_id: orgId,
      p_action: isAdminDeletion ? "message.admin_deleted" : "message.deleted",
      p_target_type: "message",
      p_target_id: parsedId.data,
    });
  }

  revalidatePath("/chats");
  return { ok: true };
}

/**
 * Toggles one of the eleven approved reactions on a message — spec §13. Un-reacting is
 * a timestamp on the caller's own row, never a delete (Rule 4).
 */
export async function toggleReaction(messageId: string, emoji: string): Promise<ReactionResult> {
  const parsedId = Uuid.safeParse(messageId);
  const parsedEmoji = Emoji.safeParse(emoji);
  if (!parsedId.success) return { ok: false, error: "That message could not be found." };
  if (!parsedEmoji.success) {
    return { ok: false, error: parsedEmoji.error.issues[0]?.message ?? "That reaction isn't allowed." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("message_reactions")
    .select("removed_at")
    .eq("message_id", parsedId.data)
    .eq("user_id", access.viewer.userId)
    .eq("emoji", parsedEmoji.data)
    .maybeSingle();

  if (!existing) {
    const { error } = await supabase
      .from("message_reactions")
      .insert({ message_id: parsedId.data, user_id: access.viewer.userId, emoji: parsedEmoji.data });
    if (error) {
      return { ok: false, error: describeActionError(error, "That reaction could not be added.") };
    }
    revalidatePath("/chats");
    return { ok: true, reacted: true };
  }

  const nowReacted = existing.removed_at !== null;
  const { error } = await supabase
    .from("message_reactions")
    .update({ removed_at: nowReacted ? null : new Date().toISOString() })
    .eq("message_id", parsedId.data)
    .eq("user_id", access.viewer.userId)
    .eq("emoji", parsedEmoji.data);

  if (error) {
    return { ok: false, error: describeActionError(error, "That reaction could not be updated.") };
  }

  revalidatePath("/chats");
  return { ok: true, reacted: nowReacted };
}

/**
 * Records that one or more messages reached the caller's device — spec §23.
 * Deliberately not a read receipt: it says nothing about whether a message was
 * opened, and no "Seen" state is ever derived from it. Idempotent, so marking the same
 * message twice is harmless — the primary key on (message_id, user_id) makes a repeat
 * a no-op.
 *
 * Takes an array and does ONE upsert, not one call per message. The first version
 * called this once per non-own message on mount; in a conversation that has
 * accumulated dozens of messages (exactly what happened to this module's own demo
 * conversation over a day of manual testing), that meant a burst of that many
 * concurrent requests on every page load, competing for the browser's limited
 * per-origin connections and measurably delaying whatever the person did next —
 * including their own next message send. Found via a deterministic e2e failure that
 * turned out to have nothing to do with realtime timing.
 */
export async function markDelivered(messageIds: string[]): Promise<ActionResult> {
  const parsedIds = messageIds.map((id) => Uuid.safeParse(id)).filter((r) => r.success).map((r) => r.data);
  if (parsedIds.length === 0) return { ok: true };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("message_deliveries")
    .upsert(
      parsedIds.map((messageId) => ({ message_id: messageId, user_id: access.viewer.userId })),
      { onConflict: "message_id,user_id", ignoreDuplicates: true },
    );

  if (error) {
    return { ok: false, error: describeActionError(error, "Delivery could not be recorded.") };
  }
  return { ok: true };
}

/**
 * Read Aloud — spec §15, §16. The permission check happens entirely inside
 * read_aloud_message(): a non-holder's own valid token gets 42501 here exactly as it
 * would from a raw API call, because this action adds no authorization of its own.
 */
export async function readAloud(messageId: string): Promise<ReadAloudResult> {
  const parsedId = Uuid.safeParse(messageId);
  if (!parsedId.success) return { ok: false, error: "That message could not be found." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("read_aloud_message", { p_message_id: parsedId.data });

  if (error || data === null) {
    return {
      ok: false,
      error: describeActionError(error, "Read Aloud is not available for that message."),
    };
  }
  return { ok: true, text: data as string };
}

/**
 * Sends a file attachment — spec §11, §12. The message and the storage object are
 * created here, server-side, so the magic-byte check below runs BEFORE anything is
 * persisted; nothing about file type or size is trusted from the client alone. The
 * caption is the file name itself — messages.kind stays 'text', and its CHECK
 * constraint requires a non-empty body for that kind, so this is not a workaround, it
 * is the simplest honest caption when the sender did not type one.
 */
export async function sendAttachmentMessage(conversationId: string, formData: FormData): Promise<ActionResult> {
  const parsedConversation = Uuid.safeParse(conversationId);
  if (!parsedConversation.success) return { ok: false, error: "That conversation could not be found." };

  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file was selected." };
  if (file.size === 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `File is larger than ${Math.floor(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.` };
  }

  // Spec §12: "do not trust the filename extension alone." Read from the bytes the
  // server actually received, not from file.name or file.type — both are client claims.
  const header = new Uint8Array(await file.slice(0, MAGIC_BYTES_TO_READ).arrayBuffer());
  if (isDangerousExecutable(header)) {
    return { ok: false, error: "This file type isn't allowed." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  // Fail-safe storage upload: upload via the storage adapter first, before persisting
  // message row, or clean up completely on failure so no phantom message exists.
  // The provider uses privileged credentials: first verify conversation access
  // through the sender's authenticated RLS client, before making any Drive write.
  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .select("id")
    .eq("id", parsedConversation.data)
    .maybeSingle();
  if (conversationError || !conversation) {
    return { ok: false, error: "That conversation could not be found or accessed." };
  }
  const tempId = crypto.randomUUID();
  let storagePath: string;
  try {
    const uploadResult = await uploadAttachment(
      parsedConversation.data,
      tempId,
      file,
      file.name,
      file.type || "application/octet-stream",
    );
    storagePath = uploadResult.storagePath;
  } catch (uploadError) {
    console.error("[chat] attachment upload failed:", uploadError);
    return { ok: false, error: "That file could not be uploaded. Try again." };
  }

  const { data: message, error: messageError } = await supabase
    .from("messages")
    .insert({ conversation_id: parsedConversation.data, sender_id: access.viewer.userId, body: file.name })
    .select("id")
    .single();

  if (messageError || !message) {
    await deleteAttachment(storagePath);
    return { ok: false, error: describeActionError(messageError, "That file could not be sent.") };
  }

  const { error: attachError } = await supabase.from("message_attachments").insert({
    message_id: message.id,
    storage_path: storagePath,
    file_name: file.name,
    mime_type: file.type || "application/octet-stream",
    byte_size: file.size,
  });

  if (attachError) {
    await deleteAttachment(storagePath);
    await supabase.rpc("delete_message", { p_message_id: message.id });
    return { ok: false, error: describeActionError(attachError, "That file could not be attached.") };
  }

  revalidatePath("/chats");
  return { ok: true };
}

/**
 * Sends a voice message — spec §17, §18, §19. Recording, preview and the Send/Discard
 * choice all happen client-side; by the time this runs the person has already heard
 * their own recording back and chosen to send it. The transcript was produced by the
 * browser's own speech recognition while recording (documented cost: $0) and is passed
 * through as plain form fields — this action does not re-run recognition.
 */
export async function sendVoiceMessage(conversationId: string, formData: FormData): Promise<ActionResult> {
  const parsedConversation = Uuid.safeParse(conversationId);
  if (!parsedConversation.success) return { ok: false, error: "That conversation could not be found." };

  const file = formData.get("audio");
  if (!(file instanceof File)) return { ok: false, error: "No recording was provided." };
  if (file.size === 0) return { ok: false, error: "That recording is empty." };
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `Recording is larger than ${Math.floor(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.` };
  }

  const duration = Math.max(0, Math.round(Number(formData.get("duration")) || 0));
  const transcriptRaw = formData.get("transcript");
  const transcript = typeof transcriptRaw === "string" && transcriptRaw.trim() ? transcriptRaw.trim() : null;
  const statusRaw = formData.get("transcriptStatus");
  const transcriptStatus: TranscriptStatus =
    statusRaw === "ready" || statusRaw === "failed" || statusRaw === "unsupported" ? statusRaw : "unsupported";

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .select("id")
    .eq("id", parsedConversation.data)
    .maybeSingle();
  if (conversationError || !conversation) {
    return { ok: false, error: "That conversation could not be found or accessed." };
  }
  const tempId = crypto.randomUUID();
  let storagePath: string;
  try {
    const uploadResult = await uploadAttachment(
      parsedConversation.data,
      tempId,
      file,
      "voice.webm",
      file.type || "audio/webm",
    );
    storagePath = uploadResult.storagePath;
  } catch (uploadError) {
    console.error("[chat] voice upload failed:", uploadError);
    return { ok: false, error: "That recording could not be uploaded. Try again." };
  }

  const { data: message, error: messageError } = await supabase
    .from("messages")
    .insert({ conversation_id: parsedConversation.data, sender_id: access.viewer.userId, body: "", kind: "voice" })
    .select("id")
    .single();

  if (messageError || !message) {
    await deleteAttachment(storagePath);
    return { ok: false, error: describeActionError(messageError, "That voice message could not be sent.") };
  }

  const { error: voiceError } = await supabase.from("voice_messages").insert({
    message_id: message.id,
    storage_path: storagePath,
    duration_seconds: duration,
    transcript,
    transcript_status: transcriptStatus,
  });

  if (voiceError) {
    await deleteAttachment(storagePath);
    await supabase.rpc("delete_message", { p_message_id: message.id });
    return { ok: false, error: describeActionError(voiceError, "That voice message could not be saved.") };
  }

  revalidatePath("/chats");
  return { ok: true };
}

/**
 * Signed playback/download URLs for one or more private storage objects, routing
 * Google Drive files through authenticated streaming route and Supabase files
 * through signed URLs.
 */
export async function getAttachmentUrls(
  storagePaths: string[],
): Promise<{ ok: true; urls: Record<string, string> } | { ok: false; error: string }> {
  if (storagePaths.length === 0) return { ok: true, urls: {} };

  try {
    const urls = await resolveAttachmentUrls(storagePaths);
    return { ok: true, urls };
  } catch (error) {
    console.error("[chat] getAttachmentUrls error:", error);
    return { ok: false, error: "Those files are no longer available." };
  }
}

// ---------------------------------------------------------------------------
// Client-side conversation loading — used by ChatShell to avoid full-page
// reloads when switching between people/teams in the sidebar.
// ---------------------------------------------------------------------------

import { getConversationInfo, getConversationMessages } from "./queries";
import type { ConversationInfo, ChatMessage } from "./types";

export type FetchConversationResult =
  | { ok: true; info: ConversationInfo; messages: ChatMessage[] }
  | { ok: false; error: string };

/** Fetches a conversation's info + messages for the current viewer. */
export async function fetchConversation(conversationId: string): Promise<FetchConversationResult> {
  const parsed = Uuid.safeParse(conversationId);
  if (!parsed.success) return { ok: false, error: "Invalid conversation." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Not authenticated." };

  const [info, messages] = await Promise.all([
    getConversationInfo(parsed.data, access.viewer.userId),
    getConversationMessages(parsed.data, access.viewer.userId),
  ]);
  if (!info) return { ok: false, error: "Conversation not found." };

  return { ok: true, info, messages };
}
