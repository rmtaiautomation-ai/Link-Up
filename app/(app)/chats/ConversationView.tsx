"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { sendMessage, markDelivered } from "@/lib/chat/actions";
import { formatRelativeTime } from "@/lib/dashboard/format";
import { Button } from "@/components/ui/Button";
import { SendIcon, CheckIcon, CheckCheckIcon } from "@/components/icons";
import type { ChatMessage, ConversationKind } from "@/lib/chat/types";

/**
 * The conversation box (spec §3, §4, §24, §25) — a distinct bordered panel, near-black
 * background, white text, the composer pinned at the bottom. This is the piece that
 * makes Module 4's Checkpoint 1 real: a message sent here shows up in a second signed-in
 * browser without a reload, because both windows are subscribed to the same Postgres
 * changes stream and RLS decides what each of them is allowed to receive.
 *
 * Deliberately NOT built here yet (arriving in later phases of this same module):
 * reactions, edit, delete, Read Aloud, attachments, voice messages, offline handling.
 * This phase is the chronological stream, sending, ordering, and delivery status only.
 */
export function ConversationView({
  conversationId,
  title,
  kind,
  viewerId,
  initialMessages,
}: {
  conversationId: string;
  title: string;
  kind: ConversationKind;
  viewerId: string;
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const deliveredMarked = useRef<Set<string>>(new Set());

  // No effect needed to reset `messages` on a new conversation: the parent keys this
  // component by conversationId, so React remounts a fresh instance (and a fresh
  // useState(initialMessages)) rather than reusing this one across conversations.

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  // Spec §24: real-time, both directions, no refresh. RLS applies to this subscription
  // exactly as it applies to a query — a non-participant subscribed to this table
  // receives nothing for a conversation they cannot read (proven in
  // tests/policy/chat.test.ts), so no participation filter is needed client-side.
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
            void markDelivered(row.id);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "message_deliveries" },
        (payload) => {
          const row = payload.new as { message_id: string; user_id: string };
          if (row.user_id === viewerId) return; // Our own device's own delivery record.
          setMessages((prev) =>
            prev.map((m) => (m.id === row.message_id ? { ...m, delivery: "delivered" } : m)),
          );
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, supabase, viewerId]);

  // Mark anything already on screen as delivered to this device, once per message.
  useEffect(() => {
    for (const message of messages) {
      if (message.isOwn) continue;
      if (deliveredMarked.current.has(message.id)) continue;
      deliveredMarked.current.add(message.id);
      void markDelivered(message.id);
    }
  }, [messages]);

  function submitDraft() {
    const body = draft.trim();
    if (!body || isPending) return;
    setError(null);
    setDraft("");
    startTransition(async () => {
      const result = await sendMessage(conversationId, body);
      if (!result.ok) {
        setError(result.error);
        setDraft(body); // Spec §39/§40: a failed send must not silently lose the text.
      }
    });
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitDraft();
    }
    // Shift+Enter falls through to the textarea's own default newline behaviour.
  }

  return (
    <section
      aria-label={title}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-panel)] border-2 border-chat-border bg-chat-surface text-chat-surface-fg shadow-[var(--shadow-card)]"
    >
      <header className="border-b border-chat-border px-6 py-4">
        <h1 className="text-xl font-semibold">{title}</h1>
      </header>

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-6">
        {messages.length === 0 ? (
          <p className="text-lg text-chat-surface-muted">
            {kind === "direct" ? `Start a conversation with ${title}` : `Start the conversation in ${title}`}
          </p>
        ) : (
          messages.map((message) => <MessageBubble key={message.id} message={message} />)
        )}
      </div>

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
        <Button type="submit" disabled={isPending || draft.trim().length === 0} aria-label="Send">
          <SendIcon aria-hidden="true" />
          <span className="hidden sm:inline">Send</span>
        </Button>
      </form>
    </section>
  );
}

/**
 * Spec §6: "keep message presentation simple... do not use color alone to identify who
 * sent the message... use readable spacing rather than complicated bubble designs."
 * No coloured bubble, no per-sender colour coding — just the sender's name, always
 * shown, and alignment (own messages to the right) doing the visual grouping.
 */
function MessageBubble({ message }: { message: ChatMessage }) {
  return (
    <div className={`flex max-w-[85%] flex-col gap-1 ${message.isOwn ? "self-end items-end" : "self-start items-start"}`}>
      <div className="flex items-baseline gap-2 text-sm">
        <span className="font-semibold text-chat-surface-fg">{message.senderName}</span>
        <span className="text-chat-surface-muted">{formatRelativeTime(message.createdAt)}</span>
      </div>
      <p className="text-base whitespace-pre-wrap break-words text-chat-surface-fg">{message.body}</p>
      {message.isOwn && (
        <span className="flex items-center gap-1 text-xs text-chat-surface-muted">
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
    </div>
  );
}
