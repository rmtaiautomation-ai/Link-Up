"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { ChatRails } from "./ChatRails";
import { ConversationView } from "./ConversationView";
import {
  openDirectConversation,
  openTeamConversation,
  fetchConversation,
} from "@/lib/chat/actions";
import type { ChatPerson, ChatTeam, ConversationKind, ChatMessage } from "@/lib/chat/types";

type ConversationState = {
  id: string;
  title: string;
  kind: ConversationKind;
  messages: ChatMessage[];
} | null;

/**
 * Client-side shell for the Chat screen. Holds the selected conversation in
 * React state so switching between people/teams only re-renders the right panel
 * — the sidebar (ChatRails) stays completely untouched, no full-page reload.
 */
export function ChatShell({
  people,
  teams,
  viewerId,
  viewerName,
  canDeleteAny,
  canReadAloud,
  initialConversation,
}: {
  people: ChatPerson[];
  teams: ChatTeam[];
  viewerId: string;
  viewerName: string;
  canDeleteAny: boolean;
  canReadAloud: boolean;
  initialConversation: ConversationState;
}) {
  const [conversation, setConversation] = useState<ConversationState>(initialConversation);
  const [activeId, setActiveId] = useState<string | null>(null); // userId or teamId for highlight
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Sync URL with conversation state (no navigation, just replaceState for bookmarking)
  useEffect(() => {
    const url = conversation
      ? `/chats?c=${conversation.id}`
      : "/chats";
    window.history.replaceState(null, "", url);
  }, [conversation]);

  const loadConversation = useCallback(async (conversationId: string) => {
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await fetchConversation(conversationId);
      if (result.ok) {
        setConversation({
          id: result.info.id,
          title: result.info.title,
          kind: result.info.kind,
          messages: result.messages,
        });
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
  }, [startTransition]);

  const handleSelectPerson = useCallback(async (userId: string) => {
    setActiveId(userId);
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openDirectConversation(userId);
      if (result.ok) {
        await loadConversation(result.conversationId);
      } else {
        setError(result.error);
        setLoading(false);
      }
    });
  }, [loadConversation, startTransition]);

  const handleSelectTeam = useCallback(async (teamId: string) => {
    setActiveId(teamId);
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openTeamConversation(teamId);
      if (result.ok) {
        await loadConversation(result.conversationId);
      } else {
        setError(result.error);
        setLoading(false);
      }
    });
  }, [loadConversation, startTransition]);

  return (
    <div className="flex h-full w-full flex-col sm:flex-row overflow-hidden bg-chat-app-bg text-chat-surface-fg">
      {/* Sidebar — always visible on sm+ screens, hidden on phone only when a conversation is open */}
      <div className={`h-full w-full sm:w-[360px] sm:shrink-0 sm:border-r sm:border-chat-border bg-chat-sidebar-bg ${conversation ? "hidden sm:block" : "block"}`}>
        <ChatRails
          people={people}
          teams={teams}
          activeId={activeId}
          onSelectPerson={handleSelectPerson}
          onSelectTeam={handleSelectTeam}
        />
      </div>

      {/* Conversation panel */}
      <div className={`h-full min-w-0 flex-1 flex-col bg-chat-surface ${conversation || loading ? "flex" : "hidden sm:flex"}`}>
        {loading ? (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-chat-surface p-6 text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-chat-surface-muted/30 border-t-chat-bubble-own" />
            <p className="text-base text-chat-surface-muted">Opening conversation…</p>
          </div>
        ) : error ? (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-chat-surface p-6 text-center">
            <p className="text-base text-danger">{error}</p>
          </div>
        ) : conversation ? (
          <ConversationView
            key={conversation.id}
            conversationId={conversation.id}
            title={conversation.title}
            kind={conversation.kind}
            viewerId={viewerId}
            viewerName={viewerName}
            initialMessages={conversation.messages}
            canDeleteAny={canDeleteAny}
            canReadAloud={canReadAloud}
          />
        ) : (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-chat-surface p-6 text-center">
            <span aria-hidden="true" className="flex h-24 w-24 items-center justify-center rounded-full bg-chat-surface-muted/20 text-6xl">
              💬
            </span>
            <p className="text-xl font-medium text-chat-surface-fg">Your Messages</p>
            <p className="text-base text-chat-surface-muted">Select a person or team from the sidebar to start chatting.</p>
          </div>
        )}
      </div>
    </div>
  );
}
