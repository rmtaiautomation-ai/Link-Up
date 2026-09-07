"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "@/lib/members/errors";
import { APPROVED_REACTIONS, MESSAGE_MAX_LENGTH } from "./types";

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
 * Two return-type exceptions to the plain ActionResult convention, both because the
 * caller genuinely needs data back, not just a pass/fail: opening a conversation must
 * hand back which conversation to navigate to, and Read Aloud must hand back the text
 * to speak.
 *
 * Attachment upload and voice-message actions arrive in Phase 6, alongside the storage
 * upload flow (signed URLs, magic-byte validation) they depend on. This file covers
 * text messaging, reactions, delivery, and Read Aloud.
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

/** Sends a text message — spec §9. sender_id is the caller's own id, never an argument. */
export async function sendMessage(conversationId: string, body: string): Promise<ActionResult> {
  const parsedConversation = Uuid.safeParse(conversationId);
  const parsedBody = MessageBody.safeParse(body);
  if (!parsedConversation.success) return { ok: false, error: "That conversation could not be found." };
  if (!parsedBody.success) {
    return { ok: false, error: parsedBody.error.issues[0]?.message ?? "Type a message before sending." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { error } = await supabase.from("messages").insert({
    conversation_id: parsedConversation.data,
    sender_id: access.viewer.userId,
    body: parsedBody.data,
  });

  if (error) {
    return { ok: false, error: describeActionError(error, "Message could not be sent.") };
  }

  revalidatePath("/chats");
  return { ok: true };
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
 * Records that a message reached the caller's device — spec §23. Deliberately not a
 * read receipt: it says nothing about whether the message was opened, and no "Seen"
 * state is ever derived from it. Idempotent, so calling it twice for the same message
 * is harmless — the primary key on (message_id, user_id) makes a second call a no-op.
 */
export async function markDelivered(messageId: string): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(messageId);
  if (!parsedId.success) return { ok: false, error: "That message could not be found." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("message_deliveries")
    .upsert(
      { message_id: parsedId.data, user_id: access.viewer.userId },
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
