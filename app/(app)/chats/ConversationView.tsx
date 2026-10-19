"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  sendMessage,
  markDelivered,
  editMessage,
  deleteMessage,
  toggleReaction,
  readAloud,
  sendAttachmentMessage,
  getAttachmentUrls,
  fetchConversation,
} from "@/lib/chat/actions";
import { createCall, createTeamMeeting } from "@/lib/meetings/actions";
import { formatRelativeTime } from "@/lib/dashboard/format";
import {
  SendIcon,
  CheckIcon,
  CheckCheckIcon,
  MoreIcon,
  PaperclipIcon,
  UsersIcon,
  PhoneIcon,
} from "@/components/icons";
import { MAX_ATTACHMENT_BYTES } from "@/lib/chat/types";
import type { ChatMessage, ConversationKind, ReactionSummary } from "@/lib/chat/types";
import { AttachmentCard, VoicePlayer } from "./AttachmentContent";
import { VoiceRecorder } from "./VoiceRecorder";
import { OfflineBanner } from "./OfflineBanner";
import { TeamMeetingNotice } from "@/components/meetings/TeamMeetingNotice";
import { playSendSound, playReceiveSound } from "@/lib/chat/sounds";
import { SaveToDriveModal } from "./SaveToDriveModal";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { useOnlineStatus } from "@/lib/use-online-status";

type BroadcastDeletedPayload = { messageId: string };
type PendingMessage = { tempId: string; body: string };

/**
 * The conversation box (spec §3, §4, §24, §25). Checkpoint 1 covered the chronological
 * stream, sending, ordering and delivery status; this phase adds the per-message actions
 * (spec §14): React, Copy, Edit, Delete, and Read Aloud for whoever holds the permission.
 *
 * A REAL POSTGRES CONSTRAINT SHAPES HOW DELETION IS KEPT LIVE HERE. Deleting a message
 * sets deleted_at, which is the exact column messages_select_participant filters on —
 * so the instant a message is deleted, it fails the SELECT policy for EVERYONE,
 * including the two people already looking at it. That means a plain postgres_changes
 * UPDATE subscription — which Realtime only delivers to a client if the resulting row
 * still passes that client's own SELECT policy — never fires for a deletion at all, to
 * anyone. Editing a message's body is not affected (it never touches deleted_at, so the
 * row keeps passing the policy and the UPDATE event delivers normally); only the delete
 * transition has this gap. The fix is a Realtime BROADCAST on the same channel,
 * sent by whichever client just deleted the message, which every open window
 * (including the deleter's own other tabs) is also listening for — broadcasts are not
 * gated by table RLS the way postgres_changes is.
 */
export function ConversationView({
  conversationId,
  title,
  kind,
  viewerId,
  viewerName,
  targetId,
  initialMessages,
  canDeleteAny,
  canSaveToDrive = false,
}: {
  conversationId: string;
  title: string;
  kind: ConversationKind;
  viewerId: string;
  viewerName: string;
  targetId?: string;
  initialMessages: ChatMessage[];
  canDeleteAny: boolean;
  canReadAloud: boolean;
  canSaveToDrive?: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saveToDriveTargetMessage, setSaveToDriveTargetMessage] = useState<ChatMessage | null>(null);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [activeMeetingId, setActiveMeetingId] = useState<string | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const [isPending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const deliveredMarked = useRef<Set<string>>(new Set());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Spec §39: offline detection, an indication, and automatic reconnect.
  const isOnline = useOnlineStatus();
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const fetchedPaths = useRef<Set<string>>(new Set());

  // The message INSERT arrives before the separately persisted media row.
  // A ready notification carries no file data: reload through the authenticated
  // server query so RLS still decides which message/attachment can be returned.
  const refreshMedia = useCallback(async () => {
    const result = await fetchConversation(conversationId);
    if (result.ok) setMessages(result.messages);
  }, [conversationId]);

  function handleMediaSent() {
    void refreshMedia();
    void channelRef.current?.send({
      type: "broadcast",
      event: "message-media-ready",
      payload: {},
    });
  }

  // Batches every attachment/voice signed-URL fetch for the messages currently on
  // screen into ONE request, instead of every AttachmentCard/VoicePlayer fetching its
  // own on mount — see the doc comment on getAttachmentUrls() for why that mattered.
  useEffect(() => {
    const paths: string[] = [];
    for (const message of messages) {
      for (const attachment of message.attachments) {
        if (!fetchedPaths.current.has(attachment.storagePath)) paths.push(attachment.storagePath);
      }
      if (message.voice && !fetchedPaths.current.has(message.voice.storagePath)) {
        paths.push(message.voice.storagePath);
      }
    }
    if (paths.length === 0) return;
    for (const path of paths) fetchedPaths.current.add(path);

    void getAttachmentUrls(paths).then((result) => {
      if (result.ok) setAttachmentUrls((prev) => ({ ...prev, ...result.urls }));
    });
  }, [messages]);

  /**
   * Renders a just-sent message immediately rather than waiting for it to echo back
   * through the realtime subscription — see the SendMessageResult doc comment in
   * lib/chat/actions.ts for why. The later realtime INSERT event for this same id is a
   * harmless no-op: the dedupe check below already skips an id already in `messages`.
   */
  function appendOptimisticMessage(id: string, body: string, createdAt: string) {
    setMessages((prev) =>
      prev.some((m) => m.id === id)
        ? prev
        : [
          ...prev,
          {
            id,
            conversationId,
            senderId: viewerId,
            senderName: viewerName,
            body,
            kind: "text",
            createdAt,
            wasEdited: false,
            isOwn: true,
            delivery: "sent",
            reactions: [],
            attachments: [],
            voice: null,
          },
        ],
    );
  }

  // Spec §39: "message can be sent after reconnecting" — retry anything queued the
  // moment connectivity returns, without the person having to do anything themselves.
  useEffect(() => {
    if (!isOnline || pending.length === 0) return;
    for (const item of pending) {
      startTransition(async () => {
        const result = await sendMessage(conversationId, item.body);
        if (result.ok) {
          appendOptimisticMessage(result.id, item.body, result.createdAt);
          setPending((prev) => prev.filter((p) => p.tempId !== item.tempId));
        }
        // On continued failure it simply stays queued and is retried on the next
        // 'online' event or the next successful pending-queue pass.
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  useEffect(() => {
    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        async (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            body: string;
            kind: "text" | "voice";
            created_at: string;
          };

          const { data: senderRow } = await supabase
            .from("profiles")
            .select("full_name, email")
            .eq("id", row.sender_id)
            .maybeSingle();

          const incoming: ChatMessage = {
            id: row.id,
            conversationId,
            senderId: row.sender_id,
            senderName: senderRow?.full_name ?? senderRow?.email ?? "Unknown",
            body: row.body,
            kind: row.kind,
            createdAt: row.created_at,
            wasEdited: false,
            isOwn: row.sender_id === viewerId,
            delivery: "sent",
            reactions: [],
            attachments: [],
            voice: null,
          };

          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));

          if (row.sender_id !== viewerId) {
            void markDelivered([row.id]);
            playReceiveSound();
          }
        },
      )
      // Edits only (see the note above on why deletions cannot use this event).
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const row = payload.new as { id: string; body: string; edited_at: string | null };
          setMessages((prev) =>
            prev.map((m) => (m.id === row.id ? { ...m, body: row.body, wasEdited: row.edited_at !== null } : m)),
          );
        },
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_deliveries" }, (payload) => {
        const row = payload.new as { message_id: string; user_id: string };
        if (row.user_id === viewerId) return;
        setMessages((prev) => prev.map((m) => (m.id === row.message_id ? { ...m, delivery: "delivered" } : m)));
      })
      // message_reactions has no conversation_id column, so this is unfiltered — each
      // event is checked client-side against the messages currently on screen.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, (payload) => {
        void refreshReactionsFor((payload.new as { message_id: string }).message_id);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "message_reactions" }, (payload) => {
        void refreshReactionsFor((payload.new as { message_id: string }).message_id);
      })
      .on("broadcast", { event: "message-deleted" }, (payload) => {
        const { messageId } = payload.payload as BroadcastDeletedPayload;
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      })
      .on("broadcast", { event: "message-media-ready" }, () => {
        void refreshMedia();
      })
      .subscribe();

    channelRef.current = channel;

    async function refreshReactionsFor(messageId: string) {
      const { data } = await supabase
        .from("message_reactions")
        .select("emoji, user_id")
        .eq("message_id", messageId)
        .is("removed_at", null);

      const grouped = new Map<string, ReactionSummary>();
      for (const row of data ?? []) {
        const entry = grouped.get(row.emoji) ?? { emoji: row.emoji, count: 0, reactedByViewer: false };
        entry.count += 1;
        if (row.user_id === viewerId) entry.reactedByViewer = true;
        grouped.set(row.emoji, entry);
      }
      const reactions = [...grouped.values()].sort((a, b) => a.emoji.localeCompare(b.emoji));

      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    }

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, supabase, viewerId, refreshMedia]);

  useEffect(() => {
    const toMark: string[] = [];
    for (const message of messages) {
      if (message.isOwn) continue;
      if (deliveredMarked.current.has(message.id)) continue;
      deliveredMarked.current.add(message.id);
      toMark.push(message.id);
    }
    if (toMark.length > 0) void markDelivered(toMark);
  }, [messages]);

  function handleOptimisticReaction(messageId: string, emoji: string) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const existing = m.reactions.find((r) => r.emoji === emoji);
        const reactedByViewer = existing ? !existing.reactedByViewer : true;
        const count = existing ? existing.count + (reactedByViewer ? 1 : -1) : 1;
        
        const newReactions = m.reactions.filter((r) => r.emoji !== emoji);
        if (count > 0) {
          newReactions.push({ emoji, count, reactedByViewer });
        }
        newReactions.sort((a, b) => a.emoji.localeCompare(b.emoji));
        return { ...m, reactions: newReactions };
      })
    );
  }

  function submitDraft() {
    const body = draft.trim();
    if (!body || isPending) return;
    setError(null);
    setDraft("");
    playSendSound();

    // Spec §39: never silently lose a typed message. Offline, or a genuine network
    // failure (not a rejected-by-the-server ActionResult), both queue it for the
    // automatic-reconnect effect above rather than discarding it.
    if (!isOnline) {
      setPending((prev) => [...prev, { tempId: crypto.randomUUID(), body }]);
      return;
    }

    const tempId = crypto.randomUUID();
    appendOptimisticMessage(tempId, body, new Date().toISOString());

    startTransition(async () => {
      try {
        const result = await sendMessage(conversationId, body);
        if (result.ok) {
          setMessages((prev) => {
            if (prev.some(m => m.id === result.id)) {
              return prev.filter(m => m.id !== tempId);
            }
            return prev.map((m) => (m.id === tempId ? { ...m, id: result.id, createdAt: result.createdAt } : m));
          });
        } else {
          setError(result.error);
          setDraft(body);
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
        }
      } catch {
        setError("Network error.");
        setDraft(body);
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      }
    });
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitDraft();
    }
  }

  function handleAttachmentSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // Allow re-selecting the same file next time.
    if (!file) return;

    setError(null);
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`File is larger than ${Math.floor(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.`);
      return;
    }

    const formData = new FormData();
    formData.set("file", file);

    startTransition(async () => {
      const result = await sendAttachmentMessage(conversationId, formData);
      if (!result.ok) setError(result.error);
      else handleMediaSent();
    });
  }

  /** Removes locally, then tells every other open window (broadcast — see file header). */
  function handleDeleted(messageId: string) {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    void channelRef.current?.send({
      type: "broadcast",
      event: "message-deleted",
      payload: { messageId } satisfies BroadcastDeletedPayload,
    });
  }

  return (
    <section
      aria-label={title}
      className="flex h-full flex-col overflow-hidden bg-chat-surface text-chat-surface-fg relative"
    >

      <header className="flex items-center justify-between px-6 py-4 z-10 bg-chat-surface">
        <div className="flex items-center gap-3 min-w-0">
          {kind === "team" ? (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chat-surface-fg/10 text-chat-surface-fg">
              <UsersIcon width={20} height={20} />
            </span>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chat-bubble-own text-white font-bold">
              {title.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <h1 className="text-lg font-semibold leading-tight truncate">{title}</h1>
            <span className="text-base text-chat-surface-muted leading-tight">Active now</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {kind === "direct" && targetId && (
            <button
              type="button"
              disabled={isCalling}
              onClick={async () => {
                if (isCalling) return;
                if (activeMeetingId) {
                  const returnTo = window.location.pathname + window.location.search;
                  window.open(`/meetings/${activeMeetingId}?returnTo=${encodeURIComponent(returnTo)}`, '_blank');
                  return;
                }
                setIsCalling(true);
                
                const newWindow = window.open('about:blank', '_blank');
                if (newWindow) {
                  newWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head><title>Calling ${title}...</title></head>
                    <body style="background-color: #000; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: system-ui, sans-serif; margin: 0;">
                      <div style="display: flex; flex-direction: column; align-items: center;">
                        <h2 style="font-size: 1.5rem; font-weight: 600; margin-bottom: 1rem;">Calling ${title}...</h2>
                        <p style="color: #94a3b8;">Initializing...</p>
                      </div>
                    </body>
                    </html>
                  `);
                }

                const res = await createCall(targetId);
                setIsCalling(false);
                
                if (res.ok && res.data) {
                  const meetingId = res.data.meetingId;
                  const returnTo = window.location.pathname + window.location.search;
                  const url = `/meetings/${meetingId}?returnTo=${encodeURIComponent(returnTo)}`;
                  if (newWindow) {
                    newWindow.location.href = url;
                  } else {
                    window.open(url, '_blank');
                  }
                } else if (!res.ok) {
                  if (newWindow) newWindow.close();
                  setCallNotice(res.error || "Failed to start call");
                  setTimeout(() => setCallNotice(null), 4000);
                }
              }}
              aria-label={activeMeetingId ? `Rejoin call with ${title}` : `Start call with ${title}`}
              title={activeMeetingId ? `Call in progress — Click to rejoin` : `Start call with ${title}`}
              className={`relative flex h-16 w-16 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                activeMeetingId
                  ? "bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-500 animate-pulse hover:bg-emerald-500/30"
                  : "text-chat-surface-fg hover:bg-chat-surface-fg/10 active:scale-95"
              }`}
            >
              <PhoneIcon width={36} height={36} fill="currentColor" strokeWidth={2} />
              {activeMeetingId && (
                <span className="absolute top-2 right-2 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
                </span>
              )}
            </button>
          )}
          {kind === "team" && targetId && (
            <button
              type="button"
              disabled={isCalling}
              onClick={async () => {
                if (isCalling) return;
                if (activeMeetingId) {
                  const returnTo = window.location.pathname + window.location.search;
                  window.open(`/meetings/${activeMeetingId}?returnTo=${encodeURIComponent(returnTo)}`, '_blank');
                  return;
                }
                setIsCalling(true);
                
                const newWindow = window.open('about:blank', '_blank');
                if (newWindow) {
                  newWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head><title>Starting team meeting...</title></head>
                    <body style="background-color: #000; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: system-ui, sans-serif; margin: 0;">
                      <div style="display: flex; flex-direction: column; align-items: center;">
                        <h2 style="font-size: 1.5rem; font-weight: 600; margin-bottom: 1rem;">Starting team meeting...</h2>
                        <p style="color: #94a3b8;">Initializing...</p>
                      </div>
                    </body>
                    </html>
                  `);
                }

                const res = await createTeamMeeting(targetId);
                setIsCalling(false);
                
                if (res.ok && res.data) {
                  const meetingId = res.data.meetingId;
                  const returnTo = window.location.pathname + window.location.search;
                  const url = `/meetings/${meetingId}?returnTo=${encodeURIComponent(returnTo)}`;
                  if (newWindow) {
                    newWindow.location.href = url;
                  } else {
                    window.open(url, '_blank');
                  }
                } else if (!res.ok) {
                  if (newWindow) newWindow.close();
                  setCallNotice(res.error || "Failed to start meeting");
                  setTimeout(() => setCallNotice(null), 4000);
                }
              }}
              aria-label={activeMeetingId ? `Rejoin team meeting with ${title}` : `Start team meeting with ${title}`}
              title={activeMeetingId ? `Team meeting in progress — Click to rejoin` : `Start team meeting with ${title}`}
              className={`relative flex h-16 w-16 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                activeMeetingId
                  ? "bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-500 animate-pulse hover:bg-emerald-500/30"
                  : "text-chat-surface-fg hover:bg-chat-surface-fg/10 active:scale-95"
              }`}
            >
              <PhoneIcon width={36} height={36} fill="currentColor" strokeWidth={2} />
              {activeMeetingId && (
                <span className="absolute top-2 right-2 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      {callNotice && (
        <div
          role="status"
          className="flex items-center justify-between border-b border-chat-border bg-chat-surface-fg/5 px-6 py-2.5 text-sm text-chat-surface-fg"
        >
          <span>{callNotice}</span>
          <button
            type="button"
            onClick={() => setCallNotice(null)}
            className="text-xs font-medium text-chat-surface-muted hover:text-chat-surface-fg underline ml-4 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {targetId && (
        <TeamMeetingNotice
          teamId={kind === "team" ? targetId : undefined}
          otherUserId={kind === "direct" ? targetId : undefined}
          onActiveMeetingChange={setActiveMeetingId}
        />
      )}

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-6 scroll-smooth">
        {messages.length === 0 && pending.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-end pb-8">
            {kind === "team" ? (
              <span className="mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-chat-surface-fg/10 text-chat-surface-fg">
                <UsersIcon width={48} height={48} />
              </span>
            ) : (
              <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-chat-bubble-own text-white text-4xl font-bold">
                {title.charAt(0).toUpperCase()}
              </div>
            )}
            <h2 className="text-xl font-bold text-chat-surface-fg">{title}</h2>
            <p className="mt-2 text-base text-chat-surface-muted">
              {kind === "direct" ? "You're connected on Messenger." : "Welcome to the team chat."}
            </p>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                canDeleteAny={canDeleteAny}
                canSaveToDrive={canSaveToDrive}
                onDeleted={handleDeleted}
                attachmentUrls={attachmentUrls}
                onReactionOptimistic={handleOptimisticReaction}
                activeMeetingId={activeMeetingId}
                onSaveToDrive={() => setSaveToDriveTargetMessage(message)}
              />
            ))}
            {pending.map((item) => (
              <div key={item.tempId} className="flex max-w-[85%] flex-col gap-1 self-end items-end opacity-70">
                <p className="text-base whitespace-pre-wrap break-words text-chat-surface-fg">{item.body}</p>
                <span className="text-base text-chat-surface-muted">Message could not be sent. Trying again…</span>
              </div>
            ))}
          </>
        )}
      </div>

      {!isOnline && <OfflineBanner />}

      {error && (
        <p role="alert" className="border-t border-chat-border px-6 py-2 text-base text-danger">
          {error}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitDraft();
        }}
        className="flex justify-center border-t border-chat-border p-4 bg-chat-surface"
      >
        <div className="flex w-full items-center gap-3">
          <div className="flex flex-col items-center justify-center gap-2 shrink-0">
            {!isRecording && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="sr-only"
                  onChange={handleAttachmentSelected}
                  aria-hidden="true"
                  tabIndex={-1}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach a file"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-chat-surface-fg bg-chat-surface-fg/5 hover:bg-chat-surface-fg/15 transition-colors"
                >
                  <PaperclipIcon aria-hidden="true" width={20} height={20} />
                </button>
              </>
            )}
            <VoiceRecorder conversationId={conversationId} onActiveChange={setIsRecording} onSent={handleMediaSent} />
          </div>

          {!isRecording && (
            <>
              <div className="flex min-h-20 flex-1 items-center rounded-[var(--radius-panel)] border-[6px] border-accent bg-transparent px-4 focus-within:ring-2 focus-within:ring-chat-bubble-own">
                <label className="sr-only" htmlFor="chat-composer">
                  Type your message
                </label>
                <textarea
                  id="chat-composer"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Aa"
                  rows={1}
                  disabled={isPending}
                  className="w-full resize-none bg-transparent py-6 text-base text-chat-surface-fg placeholder:text-chat-surface-muted focus:outline-none"
                  style={{ minHeight: "76px" }}
                />
              </div>
              <button
                type="submit"
                disabled={isPending || draft.trim().length === 0}
                aria-label="Send"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-chat-bubble-own text-white shadow-md hover:brightness-110 disabled:opacity-50 transition-all pb-0.5"
              >
                <SendIcon aria-hidden="true" width={28} height={28} />
              </button>
            </>
          )}
        </div>
      </form>

      <SaveToDriveModal
        isOpen={!!saveToDriveTargetMessage}
        onClose={() => setSaveToDriveTargetMessage(null)}
        message={saveToDriveTargetMessage}
        onSavedSuccess={(savedDoc) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === saveToDriveTargetMessage?.id
                ? { ...m, savedDriveDoc: savedDoc }
                : m,
            ),
          );
        }}
      />
    </section>
  );
}

/** The 3 quick reactions shown in the hover bar (a curated subset of the full approved list). */
const QUICK_REACTIONS = [
  { emoji: "👍", label: "Like" },
  { emoji: "❤️", label: "Love" },
  { emoji: "😂", label: "Funny" },
] as const;

/**
 * Spec §6: readable spacing, not coloured bubbles. Spec §14: React, Read Aloud, Copy,
 * Edit, Delete on hover — no Reply, since threads were ruled out (§3).
 *
 * Hover layout (matches the reference screenshot):
 *   - A floating quick-bar appears above the bubble on group-hover:
 *       👍  ❤️  😂  🔊(Read Aloud if permitted)
 *   - The ⋯ dots button sits beside the bubble and opens a small dropdown
 *     containing ONLY: Copy · Edit (own) · Delete (own/admin)
 *
 * The two surfaces are completely independent — reactions and Read Aloud are
 * never in the dots menu; Copy/Edit/Delete are never in the quick bar.
 */
function MessageBubble({
  message,
  canDeleteAny,
  canSaveToDrive = false,
  onDeleted,
  attachmentUrls,
  onReactionOptimistic,
  activeMeetingId,
  onSaveToDrive,
}: {
  message: ChatMessage;
  canDeleteAny: boolean;
  canSaveToDrive?: boolean;
  onDeleted: (messageId: string) => void;
  attachmentUrls: Record<string, string>;
  onReactionOptimistic: (messageId: string, emoji: string) => void;
  activeMeetingId?: string | null;
  onSaveToDrive?: () => void;
}) {
  const [showDotsMenu, setShowDotsMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.body);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const canDelete = message.isOwn || canDeleteAny;

  function handleCopy() {
    void navigator.clipboard.writeText(message.body);
    setShowDotsMenu(false);
  }

  function handleEditSave() {
    const body = editValue.trim();
    if (!body) return;
    startTransition(async () => {
      const result = await editMessage(message.id, body);
      if (result.ok) {
        setEditing(false);
      } else {
        setActionError(result.error);
      }
    });
  }

  function handleDelete() {
    setShowDotsMenu(false);
    startTransition(async () => {
      const result = await deleteMessage(message.id);
      if (result.ok) {
        onDeleted(message.id);
      } else {
        setActionError(result.error);
      }
    });
  }

  function handleToggleReaction(emoji: string) {
    if (actionError) setActionError(null);
    onReactionOptimistic(message.id, emoji);
    startTransition(async () => {
      const result = await toggleReaction(message.id, emoji);
      if (!result.ok) setActionError(result.error);
    });
  }

  const isOwn = message.isOwn;
  const bubbleBg = "bg-black";
  const bubbleFg = "text-white";
  const bubbleShape = isOwn ? "rounded-[48px] rounded-br-sm" : "rounded-[48px] rounded-bl-sm";

  // Whether this message can have text actions (edit/copy) — voice/attachment messages
  // only support delete and reactions.
  const isTextMessage = message.kind === "text" && message.attachments.length === 0;

  if (message.kind === "call_log") {
    let payload = { event: "unknown", durationSeconds: 0 };
    try {
      payload = JSON.parse(message.body);
    } catch {}

    const isEnded = payload.event === "ended";
    const isMissed = payload.event === "missed";
    const isCancelled = payload.event === "cancelled";
    const isStarted = payload.event === "started";

    let label = "Call";
    if (isEnded && payload.durationSeconds !== undefined) {
      const m = Math.floor(payload.durationSeconds / 60);
      const s = payload.durationSeconds % 60;
      label = m > 0 ? `Call ended ${m}m ${s}s` : `Call ended ${s}s`;
    } else if (isEnded) {
      label = "Call ended";
    } else if (isMissed) {
      label = "Missed call";
    } else if (isCancelled) {
      label = "Cancelled call";
    } else if (isStarted) {
      label = "Call started";
    }

    const timeStr = new Date(message.createdAt).toLocaleString(undefined, { 
      weekday: 'long', hour: 'numeric', minute: '2-digit' 
    });

    return (
      <div className={`flex w-full ${isOwn ? "justify-end" : "justify-start"} py-2`}>
        <div className="flex items-center gap-4 px-4 py-2 w-fit max-w-full text-chat-surface-muted rounded-xl bg-chat-surface-fg/5 hover:bg-chat-surface-fg/10 transition-colors cursor-default">
          <span className="flex shrink-0 items-center justify-center opacity-70">
            <PhoneIcon width={20} height={20} />
          </span>
          <div className="flex gap-3 items-center text-base">
            <span className="text-chat-surface-fg/70 whitespace-nowrap">{timeStr}</span>
            <span className="font-semibold text-chat-surface-fg whitespace-nowrap">{label}</span>
          </div>
          {isStarted && activeMeetingId && (
            <a
              href={`/meetings/${activeMeetingId}`}
              target="_blank"
              rel="noreferrer"
              className="ml-2 inline-flex min-h-11 items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-base font-semibold shadow transition-all active:scale-95 cursor-pointer"
            >
              <span className="flex h-1.5 w-1.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
              </span>
              Rejoin
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group flex w-full flex-col gap-1 ${isOwn ? "self-end items-end" : "self-start items-start"}`}
      onMouseLeave={() => setShowDotsMenu(false)}
    >

      {editing ? (
        /* ── Edit mode ── */
        <div className="flex w-full flex-col gap-2 min-w-[250px]">
          <textarea
            value={editValue}
            onChange={(event) => setEditValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); handleEditSave(); }
              if (event.key === "Escape") setEditing(false);
            }}
            rows={2}
            className={`min-h-12 w-full resize-none ${bubbleShape} border-none ${bubbleBg} ${bubbleFg} px-4 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-white/50`}
            autoFocus
          />
          <div className="flex justify-end gap-2 pr-2">
            <button type="button" className="min-h-11 min-w-11 px-3 text-base font-semibold text-chat-surface-muted hover:text-chat-surface-fg transition-colors" onClick={() => setEditing(false)} disabled={isPending}>
              Cancel
            </button>
            <button type="button" className="min-h-11 min-w-11 px-3 text-base font-semibold text-chat-bubble-own hover:brightness-110 transition-all" onClick={handleEditSave} disabled={isPending}>
              Save
            </button>
          </div>
        </div>
      ) : (
        /* ── Normal view ── */
        <div className="relative flex items-center gap-1.5 w-full">
          {/* ── Dots button (always on the left) ── */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowDotsMenu((v) => !v)}
              aria-expanded={showDotsMenu}
              aria-label="Message options"
              className="flex h-11 w-11 items-center justify-center rounded-full text-chat-surface-muted hover:text-chat-surface-fg hover:bg-chat-surface-fg/10 transition-all"
            >
              <MoreIcon width={16} height={16} />
            </button>
            {showDotsMenu && (
              <DotsMenu
                align="left"
                isOwnTextMessage={isOwn && isTextMessage}
                canDelete={canDelete}
                canSaveToDrive={canSaveToDrive}
                isTextMessage={isTextMessage}
                onCopy={handleCopy}
                onEdit={() => { setEditing(true); setShowDotsMenu(false); }}
                onDelete={handleDelete}
                onSaveToDrive={() => {
                  setShowDotsMenu(false);
                  onSaveToDrive?.();
                }}
              />
            )}
          </div>

          <div className="shrink-0 lg:hidden">
            <ReadAloudButton
              textToRead={async () => {
                const result = await readAloud(message.id);
                if (!result.ok) throw new Error(result.error);
                return result.text;
              }}
              hoverOnly={false}
              className="text-chat-surface-muted hover:bg-chat-surface-fg/10 hover:text-chat-surface-fg"
            />
          </div>

          {/* ── Bubble + inline quick-action bar ── */}
          <div className="relative flex-1 min-w-0">
            {/* Quick-action bar — floats above the bubble on hover */}
            <div
              aria-label="Quick reactions"
              className={`
                absolute -bottom-16 left-1/2 -translate-x-1/2 z-20 hidden items-center gap-0.5 lg:flex
                rounded-2xl border border-chat-border bg-[#1e1e2e] px-2 py-1.5 shadow-xl
                opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-events-none
                group-hover:pointer-events-auto group-focus-within:pointer-events-auto
                transition-all duration-150 ease-out
              `}
            >
              {QUICK_REACTIONS.map(({ emoji, label }) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleToggleReaction(emoji)}
                  aria-label={label}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-xl hover:bg-chat-surface-fg/10 active:scale-90 transition-all"
                >
                  <span aria-hidden="true">{emoji}</span>
                </button>
              ))}
              <span className="mx-0.5 h-5 w-px bg-chat-border opacity-50" aria-hidden="true" />
              <ReadAloudButton
                textToRead={async () => {
                  const result = await readAloud(message.id);
                  if (!result.ok) throw new Error(result.error);
                  return result.text;
                }}
                hoverOnly={false}
                className="flex items-center justify-center rounded-xl text-white hover:bg-white/10 active:scale-90 transition-all"
              />
            </div>

            {/* The bubble itself */}
            <div className={`flex flex-col gap-2 px-5 py-5 border-[4px] border-white shadow-sm ${bubbleBg} ${bubbleFg} ${bubbleShape}`}>
              {message.kind === "voice" && message.voice ? (
                <VoicePlayer voice={message.voice} url={attachmentUrls[message.voice.storagePath]} />
              ) : message.attachments.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {message.attachments.map((attachment) => (
                    <AttachmentCard key={attachment.id} attachment={attachment} url={attachmentUrls[attachment.storagePath]} />
                  ))}
                </div>
              ) : (
                <>
                  <p className="text-base font-bold whitespace-pre-wrap break-words leading-snug">{message.body}</p>
                  {message.savedDriveDoc && (
                    <div className="mt-2 pt-2 border-t border-white/20 flex items-center gap-1.5 text-xs text-white/90">
                      <span aria-hidden="true">📁</span>
                      <span className="font-medium">Saved to Google Drive</span>
                      <span>·</span>
                      <a
                        href={message.savedDriveDoc.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title={`Open ${message.savedDriveDoc.driveFileName} in Google Docs`}
                      >
                        Open Document
                        <span aria-hidden="true">↗</span>
                      </a>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Reaction pills overlapping bottom right border */}
            {message.reactions.length > 0 && (
              <div className="absolute -bottom-5 -right-3 flex flex-row-reverse flex-wrap-reverse gap-2 z-10" role="group" aria-label="Reactions">
                {message.reactions.map((reaction) => (
                  <button
                    key={reaction.emoji}
                    type="button"
                    onClick={() => handleToggleReaction(reaction.emoji)}
                    aria-pressed={reaction.reactedByViewer}
                    className={`flex h-12 min-w-[3rem] items-center justify-center gap-1.5 rounded-full border-4 px-3 shadow-xl transition-transform hover:scale-110 active:scale-95 ${
                      reaction.reactedByViewer
                        ? "border-white bg-chat-bubble-own text-white"
                        : "border-white bg-black text-white"
                      }`}
                  >
                    <span className="text-2xl" aria-hidden="true">{reaction.emoji}</span>
                    <span className="text-lg font-bold">{reaction.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}



      {actionError && (
        <p role="alert" className="text-xs text-danger mt-1">
          {actionError}
        </p>
      )}

      <div className="self-start pl-11 mt-1 flex items-center gap-1 text-base font-medium text-chat-surface-muted">
        {isOwn && (
          <span role="img" aria-label={message.delivery === "delivered" ? "Delivered" : "Sent"}>
          {message.delivery === "delivered" ? (
            <CheckCheckIcon width={12} height={12} aria-hidden="true" />
          ) : (
            <CheckIcon width={12} height={12} aria-hidden="true" />
          )}
          </span>
        )}
        {formatRelativeTime(message.createdAt)}
      </div>
    </div>
  );
}

/**
 * The ⋯ dots dropdown — Copy / Edit / Delete only.
 * Rendered into its own relative-positioned parent so it can use `absolute` without
 * affecting the bubble layout.
 */
function DotsMenu({
  align,
  isOwnTextMessage,
  canDelete,
  canSaveToDrive = false,
  isTextMessage = false,
  onCopy,
  onEdit,
  onDelete,
  onSaveToDrive,
}: {
  align: "left" | "right";
  isOwnTextMessage: boolean;
  canDelete: boolean;
  canSaveToDrive?: boolean;
  isTextMessage?: boolean;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSaveToDrive?: () => void;
}) {
  return (
    <div
      role="menu"
      aria-label="Message options"
      className={`
        absolute top-full mt-1 z-30 min-w-[170px] overflow-hidden
        rounded-xl border border-chat-border bg-[#1e1e2e] py-1 shadow-xl
        ${align === "right" ? "right-0" : "left-0"}
      `}
    >
      <MenuItem label="Copy" onClick={onCopy} />
      {isOwnTextMessage && <MenuItem label="Edit" onClick={onEdit} />}
      {canSaveToDrive && isTextMessage && onSaveToDrive && (
        <MenuItem label="Save to Google Drive" onClick={onSaveToDrive} />
      )}
      {canDelete && <MenuItem label="Delete" onClick={onDelete} danger />}
    </div>
  );
}

function MenuItem({ label, onClick, danger = false }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`w-full px-4 py-2.5 text-left text-base font-medium transition-colors hover:bg-white/10 ${danger ? "text-red-500" : "text-white"
        }`}
    >
      {label}
    </button>
  );
}
