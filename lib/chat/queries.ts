import { createClient } from "@/lib/supabase/server";
import { formatMessagePreview } from "./format";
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
  SavedDriveDocInfo,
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

/**
 * The latest message per conversation, for whichever conversation ids are passed in —
 * shared by the People and Teams rails for their "last message" preview line. Fetches
 * one page of recent messages across all of them and keeps only the newest per
 * conversation in JS, the same shape as getRecentChats() below (PostgREST has no
 * "distinct on").
 */
async function getLatestMessageByConversation(
  conversationIds: string[],
): Promise<Map<string, { preview: string; at: string }>> {
  const result = new Map<string, { preview: string; at: string }>();
  if (conversationIds.length === 0) return result;

  const supabase = await createClient();
  const { data } = await supabase
    .from("messages")
    .select("conversation_id, body, kind, created_at")
    .in("conversation_id", conversationIds)
    .order("created_at", { ascending: false })
    .limit(Math.max(200, conversationIds.length * 40));

  for (const row of data ?? []) {
    if (result.has(row.conversation_id)) continue; // already have the newest
    const preview = formatMessagePreview(row.body, row.kind);
    result.set(row.conversation_id, { preview, at: row.created_at });
  }
  return result;
}

/** The People rail (spec §2) — every other active member of the org, alphabetical,
 *  with a Messenger-style second line showing the real last message when one exists. */
export async function getChatPeople(orgId: string, viewerId: string): Promise<ChatPerson[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("org_members")
    .select("user_id, profiles(full_name, email, avatar_url)")
    .eq("org_id", orgId)
    .eq("status", "active")
    .is("removed_at", null)
    .neq("user_id", viewerId);

  const people = (data ?? []).map((row) => {
    const profile = row.profiles as unknown as ProfileRow;
    return {
      userId: row.user_id,
      name: profile?.full_name ?? profile?.email ?? "Unknown",
      email: profile?.email ?? "",
      avatarUrl: profile?.avatar_url ?? null,
    };
  });

  // Direct conversations the viewer is already in, so the OTHER participant on each
  // can be matched back to a row in `people` above.
  const { data: ownParticipation } = await supabase
    .from("conversation_participants")
    .select("conversation_id, conversations!inner(kind)")
    .eq("user_id", viewerId);
  const directConversationIds = (ownParticipation ?? [])
    .filter((row) => (row.conversations as unknown as { kind: string }).kind === "direct")
    .map((row) => row.conversation_id);

  const { data: allParticipants } =
    directConversationIds.length > 0
      ? await supabase
          .from("conversation_participants")
          .select("conversation_id, user_id")
          .in("conversation_id", directConversationIds)
      : { data: [] as { conversation_id: string; user_id: string }[] };

  const conversationIdByOtherUser = new Map<string, string>();
  for (const row of allParticipants ?? []) {
    if (row.user_id !== viewerId) conversationIdByOtherUser.set(row.user_id, row.conversation_id);
  }

  const latestByConversation = await getLatestMessageByConversation([...conversationIdByOtherUser.values()]);

  return people
    .map((person) => {
      const conversationId = conversationIdByOtherUser.get(person.userId);
      const latest = conversationId ? latestByConversation.get(conversationId) : undefined;
      return {
        ...person,
        lastMessagePreview: latest?.preview ?? null,
        lastMessageAt: latest?.at ?? null,
        conversationId: conversationId ?? null,
      };
    })
    .sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) {
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return a.name.localeCompare(b.name);
    });
}

/** The Teams rail (spec §2) — active teams the viewer currently belongs to, with the
 *  same real last-message second line as the People rail. */
export async function getChatTeams(viewerId: string): Promise<ChatTeam[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_members")
    .select("teams!inner(id, name, archived_at)")
    .eq("user_id", viewerId)
    .is("removed_at", null);

  const teams = (data ?? [])
    .map((row) => row.teams as unknown as { id: string; name: string; archived_at: string | null })
    .filter((team) => !team.archived_at)
    .map((team) => ({ teamId: team.id, name: team.name }));

  const { data: conversations } =
    teams.length > 0
      ? await supabase
          .from("conversations")
          .select("id, team_id")
          .eq("kind", "team")
          .in(
            "team_id",
            teams.map((t) => t.teamId),
          )
      : { data: [] as { id: string; team_id: string | null }[] };

  const conversationIdByTeam = new Map<string, string>();
  for (const row of conversations ?? []) {
    if (row.team_id) conversationIdByTeam.set(row.team_id, row.id);
  }

  const latestByConversation = await getLatestMessageByConversation([...conversationIdByTeam.values()]);

  return teams
    .map((team) => {
      const conversationId = conversationIdByTeam.get(team.teamId);
      const latest = conversationId ? latestByConversation.get(conversationId) : undefined;
      return {
        ...team,
        lastMessagePreview: latest?.preview ?? null,
        lastMessageAt: latest?.at ?? null,
        conversationId: conversationId ?? null,
      };
    })
    .sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) {
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return a.name.localeCompare(b.name);
    });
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
    return { id: conversation.id, kind: "team", title: team?.name ?? "Team", targetId: conversation.team_id! };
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
    targetId: other?.user_id,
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

  const [
    { data: reactionRows },
    { data: attachmentRows },
    { data: voiceRows },
    { data: deliveryRows },
    { data: savedDriveRows },
  ] = await Promise.all([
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
    supabase
      .from("chat_saved_drive_docs")
      .select("id, message_id, drive_file_id, drive_file_name, drive_folder_name, drive_url, created_at")
      .in("message_id", messageIds)
      .order("created_at", { ascending: false }),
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

  const savedDriveByMessage = new Map<string, SavedDriveDocInfo>();
  for (const row of savedDriveRows ?? []) {
    if (!savedDriveByMessage.has(row.message_id)) {
      savedDriveByMessage.set(row.message_id, {
        id: row.id,
        driveFileId: row.drive_file_id,
        driveFileName: row.drive_file_name,
        driveFolderName: row.drive_folder_name,
        driveUrl: row.drive_url,
        savedAt: row.created_at,
      });
    }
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
      savedDriveDoc: savedDriveByMessage.get(row.id) ?? null,
    };
  });
}
