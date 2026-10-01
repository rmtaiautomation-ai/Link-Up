/**
 * Shared shapes for the Chat data layer (lib/chat/*) — Module 4.
 *
 * No "server-only" import here, matching lib/dashboard/types.ts: these are plain data
 * shapes, safe for a Client Component to import for prop types.
 */

export type ConversationKind = "direct" | "team";
export type MessageKind = "text" | "voice" | "call_log";
export type TranscriptStatus = "pending" | "ready" | "failed" | "unsupported";

/**
 * The eleven emoji Horace approved (spec §13), in the exact order and with the exact
 * code points the database's message_reactions_approved_emoji CHECK constraint pins.
 * This is the single place both the reaction picker and the toggle action read from —
 * neither invents its own list.
 */
export const APPROVED_REACTIONS = [
  { emoji: "👍", label: "Like" },
  { emoji: "❤️", label: "Love" },
  { emoji: "☕", label: "Good morning" },
  { emoji: "🎉", label: "Celebration" },
  { emoji: "🕺", label: "Fun" },
  { emoji: "👏", label: "Well done" },
  { emoji: "😊", label: "Happy" },
  { emoji: "🔥", label: "Excellent" },
  { emoji: "✅", label: "Done" },
  { emoji: "🙏", label: "Thanks" },
  { emoji: "😂", label: "Funny" },
] as const;

export type ApprovedReaction = (typeof APPROVED_REACTIONS)[number]["emoji"];

/**
 * A safety cap, not a spec requirement — nothing in Horace's spec sets a message length
 * limit. Chosen to keep the composer's "large readable text" promise (spec §7) sane and
 * to give the database a bounded value to check, the same way team names are capped in
 * lib/teams/actions.ts.
 */
export const MESSAGE_MAX_LENGTH = 4000;

/**
 * The Supabase Free plan's hard ceiling (confirmed against the pricing page, not
 * assumed) — 50 MB per file, 1 GB total storage. Spec §11 asks for 100 MB. This is the
 * one place that number lives; raising it to 100 MB after a Supabase Pro upgrade is a
 * one-line change here plus the matching bucket limit in
 * supabase/migrations/20260907000400_chat_storage_and_realtime.sql.
 */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

export type ChatPerson = {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  /** The rail's second line — the real last message, when one exists. Neither field is
   *  a placeholder; both come from an actual message row, or are null. */
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  conversationId: string | null;
};

export type ChatTeam = {
  teamId: string;
  name: string;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  conversationId: string | null;
};

export type DeliveryState = "sent" | "delivered";

export type ReactionSummary = {
  emoji: string;
  count: number;
  reactedByViewer: boolean;
};

export type MessageAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  storagePath: string;
};

export type VoiceMessageInfo = {
  storagePath: string;
  durationSeconds: number;
  transcript: string | null;
  transcriptStatus: TranscriptStatus;
};

export type SavedDriveDocInfo = {
  id: string;
  driveFileId: string;
  driveFileName: string;
  driveFolderName: string;
  driveUrl: string;
  savedAt: string;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  kind: MessageKind;
  createdAt: string;
  /** Whether the message has been edited — never rendered as a label (spec §20). */
  wasEdited: boolean;
  isOwn: boolean;
  delivery: DeliveryState;
  reactions: ReactionSummary[];
  attachments: MessageAttachment[];
  voice: VoiceMessageInfo | null;
  savedDriveDoc?: SavedDriveDocInfo | null;
};

export type ConversationInfo = {
  id: string;
  kind: ConversationKind;
  /** The other person's display name (direct) or the team's name (team). */
  title: string;
  /** For direct chats, the other person's user_id. For team chats, the team_id. */
  targetId?: string;
};
