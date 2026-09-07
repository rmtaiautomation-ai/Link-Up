import { createClient } from "@/lib/supabase/server";
import type {
  ChatMessage,
  ChatPerson,
  ChatTeam,
  ConversationInfo,
  MessageAttachment,
  MessageKind,
  ReactionSummary,
  TranscriptStatus,
  VoiceMessageInfo,
} from "./types";

/**
 * Chat reads — Module 4.
 *
 * Same rule as lib/dashboard/queries.ts: the session-bound client only, RLS decides
 * what comes back, and every id used to scope a query is read from the caller's own
 * getAccessState() by the page that calls these — never trusted from an argument a
 * browser could have supplied. A query here that "forgets" a filter fails safe (returns
 * less, never more), because is_conversation_participant() is still the one actually
 * deciding (spec §43).
 */

type ProfileRow = { full_name: string | null; email: string; avatar_url: string | null } | null;

/** The People rail (spec §2) — every other active member of the org, alphabetical. */
export async function getChatPeople(orgId: string, viewerId: string): Promise<ChatPerson[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("org_members")
    .select("user_id, profiles(full_name, email, avatar_url)")
    .eq("org_id", orgId)
    .eq("status", "active")
    .is("removed_at", null)
    .neq("user_id", viewerId);

  return (data ?? [])
    .map((row) => {
      const profile = row.profiles as unknown as ProfileRow;
      return {
        userId: row.user_id,
        name: profile?.full_name ?? profile?.email ?? "Unknown",
        email: profile?.email ?? "",
        avatarUrl: profile?.avatar_url ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The Teams rail (spec §2) — active teams the viewer currently belongs to. */
export async function getChatTeams(viewerId: string): Promise<ChatTeam[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_members")
    .select("teams!inner(id, name, archived_at)")
    .eq("user_id", viewerId)
    .is("removed_at", null);

  return (data ?? [])
    .map((row) => row.teams as unknown as { id: string; name: string; archived_at: string | null })
    .filter((team) => !team.archived_at)
    .map((team) => ({ teamId: team.id, name: team.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The conversation header — the other person's name (direct) or the team's name
 * (team). Returns null if the conversation does not exist or RLS hides it, which the
 * caller renders as "not found" rather than guessing.
 */
export async function getConversationInfo(
  conversationId: string,
  viewerId: string,
): Promise<ConversationInfo | null> {
  const supabase = await createClient();
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, kind, team_id")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation) return null;

  if (conversation.kind === "team") {
    const { data: team } = await supabase
      .from("teams")
      .select("name")
      .eq("id", conversation.team_id!)
      .maybeSingle();
    return { id: conversation.id, kind: "team", title: team?.name ?? "Team" };
  }

  const { data: participants } = await supabase
    .from("conversation_participants")
    .select("user_id, profiles(full_name, email)")
    .eq("conversation_id", conversation.id);

  const other = (participants ?? []).find((row) => row.user_id !== viewerId);
  const profile = other?.profiles as unknown as ProfileRow;
  return {
    id: conversation.id,
    kind: "direct",
    title: profile?.full_name ?? profile?.email ?? "Conversation",
  };
}

/**
 * The full chronological stream for one conversation (spec §3, §25), with each
 * message's reactions, attachments, voice content and delivery state attached.
 *
 * Five queries rather than one large embed: message_reactions, message_attachments and
 * voice_messages each need their own grouping/shaping in JS (a raw embed cannot express
 * "reacted by the viewer specifically" or "sent vs delivered"), so this follows the same
 * fetch-then-derive-in-JS shape as getRecentChats and the Teams/People pages rather than
 * fighting PostgREST for a single round trip.
 */
export async function getConversationMessages(
  conversationId: string,
  viewerId: string,
): Promise<ChatMessage[]> {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("messages")
    .select(
      "id, sender_id, body, kind, created_at, edited_at, sender:profiles!messages_sender_id_fkey(full_name, email)",
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (!rows || rows.length === 0) return [];

  const messageIds = rows.map((row) => row.id);

  const [{ data: reactionRows }, { data: attachmentRows }, { data: voiceRows }, { data: deliveryRows }] =
    await Promise.all([
      supabase
        .from("message_reactions")
        .select("message_id, user_id, emoji")
        .in("message_id", messageIds)
        .is("removed_at", null),
      supabase
        .from("message_attachments")
        .select("id, message_id, file_name, mime_type, byte_size, storage_path")
        .in("message_id", messageIds),
      supabase
        .from("voice_messages")
        .select("message_id, storage_path, duration_seconds, transcript, transcript_status")
        .in("message_id", messageIds),
      supabase.from("message_deliveries").select("message_id, user_id").in("message_id", messageIds),
    ]);

  const reactionsByMessage = new Map<string, ReactionSummary[]>();
  for (const row of reactionRows ?? []) {
    const list = reactionsByMessage.get(row.message_id) ?? [];
    let entry = list.find((r) => r.emoji === row.emoji);
    if (!entry) {
      entry = { emoji: row.emoji, count: 0, reactedByViewer: false };
      list.push(entry);
    }
    entry.count += 1;
    if (row.user_id === viewerId) entry.reactedByViewer = true;
    reactionsByMessage.set(row.message_id, list);
  }

  const attachmentsByMessage = new Map<string, MessageAttachment[]>();
  for (const row of attachmentRows ?? []) {
    const list = attachmentsByMessage.get(row.message_id) ?? [];
    list.push({
      id: row.id,
      fileName: row.file_name,
      mimeType: row.mime_type,
      byteSize: row.byte_size,
      storagePath: row.storage_path,
    });
    attachmentsByMessage.set(row.message_id, list);
  }

  const voiceByMessage = new Map<string, VoiceMessageInfo>();
  for (const row of voiceRows ?? []) {
    voiceByMessage.set(row.message_id, {
      storagePath: row.storage_path,
      durationSeconds: row.duration_seconds,
      transcript: row.transcript,
      transcriptStatus: row.transcript_status as TranscriptStatus,
    });
  }

  // Delivered (spec §23) means at least one participant OTHER than the sender has a
  // delivery row for that message. This is not a read receipt — it says nothing about
  // whether anyone opened it, only that it reached another device.
  const deliveredMessageIds = new Set<string>();
  const deliveriesByMessage = new Map<string, Set<string>>();
  for (const row of deliveryRows ?? []) {
    const set = deliveriesByMessage.get(row.message_id) ?? new Set<string>();
    set.add(row.user_id);
    deliveriesByMessage.set(row.message_id, set);
  }

  return rows.map((row) => {
    const sender = row.sender as unknown as ProfileRow;
    const deliveredTo = deliveriesByMessage.get(row.id);
    const delivered = !!deliveredTo && [...deliveredTo].some((userId) => userId !== row.sender_id);
    if (delivered) deliveredMessageIds.add(row.id);

    return {
      id: row.id,
      conversationId,
      senderId: row.sender_id,
      senderName: sender?.full_name ?? sender?.email ?? "Unknown",
      body: row.body,
      kind: row.kind as MessageKind,
      createdAt: row.created_at,
      wasEdited: row.edited_at !== null,
      isOwn: row.sender_id === viewerId,
      delivery: delivered ? "delivered" : "sent",
      reactions: (reactionsByMessage.get(row.id) ?? []).sort((a, b) => a.emoji.localeCompare(b.emoji)),
      attachments: attachmentsByMessage.get(row.id) ?? [],
      voice: voiceByMessage.get(row.id) ?? null,
    };
  });
}
