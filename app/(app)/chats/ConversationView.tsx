"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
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
} from "@/lib/chat/actions";
import { formatRelativeTime } from "@/lib/dashboard/format";
import { Button } from "@/components/ui/Button";
import {
  SendIcon,
  CheckIcon,
  CheckCheckIcon,
  MoreIcon,
  EditIcon,
  TrashIcon,
  CopyIcon,
  SpeakerIcon,
  PaperclipIcon,
} from "@/components/icons";
import { APPROVED_REACTIONS, MAX_ATTACHMENT_BYTES } from "@/lib/chat/types";
import type { ChatMessage, ConversationKind, ReactionSummary } from "@/lib/chat/types";
import { AttachmentCard, VoicePlayer } from "./AttachmentContent";
import { VoiceRecorder } from "./VoiceRecorder";
import { OfflineBanner } from "./OfflineBanner";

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
  initialMessages,
  canDeleteAny,
  canReadAloud,
}: {
  conversationId: string;
  title: string;
  kind: ConversationKind;
  viewerId: string;
  viewerName: string;
  initialMessages: ChatMessage[];
  canDeleteAny: boolean;
  canReadAloud: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const deliveredMarked = useRef<Set<string>>(new Set());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Spec §39: offline detection, an indication, and automatic reconnect.
  // Lazy initializer rather than an effect: SSR has no `navigator`, but the browser
  // does by the time this component's initial render actually runs client-side, so
  // there is no real "wrong for a frame" state to correct via an effect afterward.
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const fetchedPaths = useRef<Set<string>>(new Set());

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

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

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
  }, [conversationId, supabase, viewerId]);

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

  function submitDraft() {
    const body = draft.trim();
    if (!body || isPending) return;
    setError(null);
    setDraft("");

    // Spec §39: never silently lose a typed message. Offline, or a genuine network
    // failure (not a rejected-by-the-server ActionResult), both queue it for the
    // automatic-reconnect effect above rather than discarding it.
    if (!isOnline) {
      setPending((prev) => [...prev, { tempId: crypto.randomUUID(), body }]);
      return;
    }

    startTransition(async () => {
      try {
        const result = await sendMessage(conversationId, body);
        if (result.ok) {
          appendOptimisticMessage(result.id, body, result.createdAt);
        } else {
          setError(result.error);
          setDraft(body);
        }
      } catch {
        setPending((prev) => [...prev, { tempId: crypto.randomUUID(), body }]);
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
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-panel)] border-2 border-chat-border bg-chat-surface text-chat-surface-fg shadow-[var(--shadow-card)]"
    >
      <header className="border-b border-chat-border px-6 py-4">
        <h1 className="text-xl font-semibold">{title}</h1>
      </header>

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
        {messages.length === 0 && pending.length === 0 ? (
          <p className="text-lg text-chat-surface-muted">
            {kind === "direct" ? `Start a conversation with ${title}` : `Start the conversation in ${title}`}
          </p>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                canDeleteAny={canDeleteAny}
                canReadAloud={canReadAloud}
                onDeleted={handleDeleted}
                attachmentUrls={attachmentUrls}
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
        className="flex items-end gap-3 border-t border-chat-border p-4"
      >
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
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-chat-border text-chat-surface-fg hover:bg-chat-surface-fg/10"
            >
              <PaperclipIcon aria-hidden="true" />
            </button>

            <label className="sr-only" htmlFor="chat-composer">
              Type your message
            </label>
            <textarea
              id="chat-composer"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message…"
              rows={1}
              disabled={isPending}
              className="min-h-12 flex-1 resize-none rounded-[var(--radius-control)] border border-chat-border bg-chat-surface px-4 py-3 text-base text-chat-surface-fg placeholder:text-chat-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chat-surface-fg"
            />
          </>
        )}

        <VoiceRecorder conversationId={conversationId} onActiveChange={setIsRecording} />

        {!isRecording && (
          <Button type="submit" disabled={isPending || draft.trim().length === 0} aria-label="Send">
            <SendIcon aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        )}
      </form>
    </section>
  );
}

/**
 * Spec §6: readable spacing, not coloured bubbles. Spec §14: Read Aloud, Copy, Edit,
 * Delete, React on the selected message — no Reply, since threads were ruled out (§3).
 */
function MessageBubble({
  message,
  canDeleteAny,
  canReadAloud,
  onDeleted,
  attachmentUrls,
}: {
  message: ChatMessage;
  canDeleteAny: boolean;
  canReadAloud: boolean;
  onDeleted: (messageId: string) => void;
  attachmentUrls: Record<string, string>;
}) {
  const [showActions, setShowActions] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.body);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const canDelete = message.isOwn || canDeleteAny;

  function closeMenus() {
    setShowActions(false);
    setShowReactionPicker(false);
  }

  function handleCopy() {
    void navigator.clipboard.writeText(message.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleEditSave() {
    const body = editValue.trim();
    if (!body) return;
    startTransition(async () => {
      const result = await editMessage(message.id, body);
      if (result.ok) {
        setEditing(false);
        closeMenus();
      } else {
        setActionError(result.error);
      }
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteMessage(message.id);
      if (result.ok) {
        onDeleted(message.id);
      } else {
        setActionError(result.error);
        closeMenus();
      }
    });
  }

  function handleToggleReaction(emoji: string) {
    startTransition(async () => {
      const result = await toggleReaction(message.id, emoji);
      if (!result.ok) setActionError(result.error);
    });
  }

  function handleReadAloud() {
    startTransition(async () => {
      const result = await readAloud(message.id);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setActionError("Read Aloud is not supported in this browser.");
        return;
      }
      // Spec §16: only THIS action speaks — a normal click on the message never does.
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(result.text));
      closeMenus();
    });
  }

  return (
    <div className={`flex max-w-[85%] flex-col gap-1 ${message.isOwn ? "self-end items-end" : "self-start items-start"}`}>
      <div className="flex items-baseline gap-2 text-base">
        <span className="font-semibold text-chat-surface-fg">{message.senderName}</span>
        <span className="text-chat-surface-muted">{formatRelativeTime(message.createdAt)}</span>
      </div>

      {editing ? (
        <div className="flex w-full flex-col gap-2">
          <textarea
            value={editValue}
            onChange={(event) => setEditValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                handleEditSave();
              }
              if (event.key === "Escape") setEditing(false);
            }}
            rows={2}
            className="min-h-12 w-full resize-none rounded-[var(--radius-control)] border border-chat-border bg-chat-surface px-3 py-2 text-base text-chat-surface-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chat-surface-fg"
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={handleEditSave} disabled={isPending}>
              Save
            </Button>
            <Button type="button" variant="quiet" onClick={() => setEditing(false)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : message.kind === "voice" && message.voice ? (
        <VoicePlayer voice={message.voice} url={attachmentUrls[message.voice.storagePath]} />
      ) : message.attachments.length > 0 ? (
        <div className="flex flex-col gap-2">
          {message.attachments.map((attachment) => (
            <AttachmentCard key={attachment.id} attachment={attachment} url={attachmentUrls[attachment.storagePath]} />
          ))}
        </div>
      ) : (
        <p className="text-base whitespace-pre-wrap break-words text-chat-surface-fg">{message.body}</p>
      )}

      {message.reactions.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reactions">
          {message.reactions.map((reaction) => (
            <button
              key={reaction.emoji}
              type="button"
              onClick={() => handleToggleReaction(reaction.emoji)}
              aria-pressed={reaction.reactedByViewer}
              className={`flex min-h-11 items-center gap-1 rounded-full border px-2 text-base ${
                reaction.reactedByViewer
                  ? "border-chat-surface-fg bg-chat-surface-fg/15"
                  : "border-chat-border"
              }`}
            >
              <span aria-hidden="true">{reaction.emoji}</span>
              <span>{reaction.count}</span>
            </button>
          ))}
        </div>
      )}

      {actionError && (
        <p role="alert" className="text-base text-danger">
          {actionError}
        </p>
      )}

      <div className="flex items-center gap-2">
        {message.isOwn && (
          <span className="flex items-center gap-1 text-base text-chat-surface-muted">
            {message.delivery === "delivered" ? (
              <>
                <CheckCheckIcon width={14} height={14} aria-hidden="true" /> Delivered
              </>
            ) : (
              <>
                <CheckIcon width={14} height={14} aria-hidden="true" /> Sent
              </>
            )}
          </span>
        )}

        <button
          type="button"
          onClick={() => setShowActions((v) => !v)}
          aria-expanded={showActions}
          aria-label="Message actions"
          className="flex h-11 w-11 items-center justify-center rounded-full text-chat-surface-muted hover:bg-chat-surface-fg/10"
        >
          <MoreIcon width={16} height={16} />
        </button>
      </div>

      {showActions && (
        <div role="menu" aria-label="Message actions" className="flex flex-wrap gap-2">
          {canReadAloud && (
            <ActionButton icon={<SpeakerIcon width={16} height={16} />} label="Read Aloud" onClick={handleReadAloud} />
          )}
          <ActionButton
            icon={<CopyIcon width={16} height={16} />}
            label={copied ? "Copied" : "Copy"}
            onClick={handleCopy}
          />
          {message.isOwn && message.kind === "text" && message.attachments.length === 0 && (
            <ActionButton
              icon={<EditIcon width={16} height={16} />}
              label="Edit"
              onClick={() => {
                setEditValue(message.body);
                setEditing(true);
                setShowActions(false);
              }}
            />
          )}
          {canDelete && (
            <ActionButton icon={<TrashIcon width={16} height={16} />} label="Delete" onClick={handleDelete} />
          )}
          <ActionButton
            icon={<span aria-hidden="true">🙂</span>}
            label="React"
            onClick={() => setShowReactionPicker((v) => !v)}
          />
        </div>
      )}

      {showReactionPicker && (
        <div role="menu" aria-label="Pick a reaction" className="flex flex-wrap gap-1">
          {APPROVED_REACTIONS.map(({ emoji, label }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                handleToggleReaction(emoji);
                setShowReactionPicker(false);
              }}
              aria-label={label}
              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-xl hover:bg-chat-surface-fg/10"
            >
              <span aria-hidden="true">{emoji}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-chat-border px-3 text-base text-chat-surface-fg hover:bg-chat-surface-fg/10"
    >
      {icon}
      {label}
    </button>
  );
}
