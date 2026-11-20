"use client";

import { useCallback, useEffect, useState, useTransition, useRef } from "react";
import { ChatRails } from "./ChatRails";
import { ConversationView } from "./ConversationView";
import {
  openDirectConversation,
  openTeamConversation,
  fetchConversation,
} from "@/lib/chat/actions";
import { getBusyUsers } from "@/lib/meetings/actions";
import { createClient } from "@/lib/supabase/client";
import { formatMessagePreview } from "@/lib/chat/format";
import type { ChatPerson, ChatTeam, ConversationKind, ChatMessage } from "@/lib/chat/types";

type ConversationState = {
  id: string;
  title: string;
  kind: ConversationKind;
  targetId?: string;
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
  canSaveToDrive = false,
  initialConversation,
}: {
  people: ChatPerson[];
  teams: ChatTeam[];
  viewerId: string;
  viewerName: string;
  canDeleteAny: boolean;
  canReadAloud: boolean;
  canSaveToDrive?: boolean;
  initialConversation: ConversationState;
}) {
  const [localPeople, setLocalPeople] = useState<ChatPerson[]>(people);
  const [localTeams, setLocalTeams] = useState<ChatTeam[]>(teams);
  const [prevPeople, setPrevPeople] = useState(people);
  const [prevTeams, setPrevTeams] = useState(teams);

  if (people !== prevPeople) {
    setPrevPeople(people);
    setLocalPeople(people);
  }
  if (teams !== prevTeams) {
    setPrevTeams(teams);
    setLocalTeams(teams);
  }

  // Cache of all conversations that have been loaded in this session
  const [openedConversations, setOpenedConversations] = useState<Map<string, ConversationState>>(() => {
    const map = new Map<string, ConversationState>();
    if (initialConversation) map.set(initialConversation.id, initialConversation);
    return map;
  });
  
  // Mappings to instantly resolve a user/team click to a conversation ID without hitting the server
  const [userToConv, setUserToConv] = useState<Record<string, string>>({});
  const [teamToConv, setTeamToConv] = useState<Record<string, string>>({});
  
  const [activeConversationId, setActiveConversationId] = useState<string | null>(initialConversation?.id ?? null);
  const [activeId, setActiveId] = useState<string | null>(null); // userId or teamId for highlight
  const [busyUserIds, setBusyUserIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const refreshBusyUsers = useCallback(async () => {
    try {
      const res = await getBusyUsers();
      if (res.ok && res.data) {
        setBusyUserIds(res.data);
      }
    } catch (err) {
      console.warn("Failed to fetch busy users:", err);
    }
  }, []);

  // Poll & Realtime listener for busy users on calls
  useEffect(() => {
    refreshBusyUsers();
    const interval = setInterval(refreshBusyUsers, 4000);
    const supabase = createClient();
    const channel = supabase
      .channel(`busy_presence_watch_${viewerId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings" }, () => {
        refreshBusyUsers();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "call_signals" }, () => {
        refreshBusyUsers();
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [refreshBusyUsers, viewerId]);

  // Sync URL with conversation state
  useEffect(() => {
    const url = activeConversationId
      ? `/chats?c=${activeConversationId}`
      : "/chats";
    window.history.replaceState(null, "", url);
  }, [activeConversationId]);

  // Real-time listener for incoming messages to reorder the rails
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("chat_rails_messages")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const newMsg = payload.new as any;
          const convId = newMsg.conversation_id;
          const preview = formatMessagePreview(newMsg.body, newMsg.kind);
          const at = newMsg.created_at;

          const sortFunc = (a: any, b: any) => {
            if (a.lastMessageAt && b.lastMessageAt) {
              return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
            }
            if (a.lastMessageAt) return -1;
            if (b.lastMessageAt) return 1;
            return a.name.localeCompare(b.name);
          };

          setLocalPeople((prev) => {
            const index = prev.findIndex((p) => p.conversationId === convId);
            if (index === -1) return prev;
            const updated = [...prev];
            updated[index] = { ...updated[index], lastMessagePreview: preview, lastMessageAt: at } as ChatPerson;
            return updated.sort(sortFunc);
          });

          setLocalTeams((prev) => {
            const index = prev.findIndex((t) => t.conversationId === convId);
            if (index === -1) return prev;
            const updated = [...prev];
            updated[index] = { ...updated[index], lastMessagePreview: preview, lastMessageAt: at } as ChatTeam;
            return updated.sort(sortFunc);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Background preloader for visible active conversations
  useEffect(() => {
    let mounted = true;
    
    const preload = async () => {
      // Preload all people/teams that actually have active chats
      const activePeople = people.filter(p => p.lastMessagePreview);
      const activeTeams = teams.filter(t => t.lastMessagePreview);
      
      for (const p of activePeople) {
        if (!mounted) return;
        await new Promise(res => setTimeout(res, 200)); // breathe
        try {
          const res = await openDirectConversation(p.userId);
          if (res.ok && mounted) {
            setUserToConv(prev => ({ ...prev, [p.userId]: res.conversationId }));
            const convRes = await fetchConversation(res.conversationId);
            if (convRes.ok && mounted) {
              setOpenedConversations(prev => {
                if (prev.has(convRes.info.id)) return prev;
                const next = new Map(prev);
                next.set(convRes.info.id, {
                  id: convRes.info.id,
                  title: convRes.info.title,
                  kind: convRes.info.kind,
                  targetId: convRes.info.targetId,
                  messages: convRes.messages,
                });
                return next;
              });
            }
          }
        } catch { /* ignore */ }
      }
      
      for (const t of activeTeams) {
        if (!mounted) return;
        await new Promise(res => setTimeout(res, 200));
        try {
          const res = await openTeamConversation(t.teamId);
          if (res.ok && mounted) {
            setTeamToConv(prev => ({ ...prev, [t.teamId]: res.conversationId }));
            const convRes = await fetchConversation(res.conversationId);
            if (convRes.ok && mounted) {
              setOpenedConversations(prev => {
                if (prev.has(convRes.info.id)) return prev;
                const next = new Map(prev);
                next.set(convRes.info.id, {
                  id: convRes.info.id,
                  title: convRes.info.title,
                  kind: convRes.info.kind,
                  targetId: convRes.info.targetId,
                  messages: convRes.messages,
                });
                return next;
              });
            }
          }
        } catch { /* ignore */ }
      }
    };

    const timer = setTimeout(preload, 1500);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [people, teams]);

  const switchDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const switchToCachedConversation = useCallback((conversationId: string) => {
    if (switchDelayRef.current) clearTimeout(switchDelayRef.current);
    setLoading(true);
    switchDelayRef.current = setTimeout(() => {
      startTransition(() => {
        setActiveConversationId(conversationId);
        setLoading(false);
      });
    }, 300);
  }, []);

  const loadConversation = useCallback(async (conversationId: string) => {
    if (openedConversations.has(conversationId)) {
      switchToCachedConversation(conversationId);
      return;
    }

    if (switchDelayRef.current) clearTimeout(switchDelayRef.current);
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await fetchConversation(conversationId);
      if (result.ok) {
        const convState: ConversationState = {
          id: result.info.id,
          title: result.info.title,
          kind: result.info.kind,
          targetId: result.info.targetId,
          messages: result.messages,
        };
        setOpenedConversations(prev => {
          const next = new Map(prev);
          next.set(convState.id, convState);
          return next;
        });
        setActiveConversationId(convState.id);
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
  }, [openedConversations, startTransition, switchToCachedConversation]);

  const handleSelectPerson = useCallback(async (userId: string) => {
    setActiveId(userId);
    
    // Instant switch if we already know the conversation ID and have it loaded
    const knownConvId = userToConv[userId];
    if (knownConvId && openedConversations.has(knownConvId)) {
      switchToCachedConversation(knownConvId);
      return;
    }

    if (switchDelayRef.current) clearTimeout(switchDelayRef.current);
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openDirectConversation(userId);
      if (result.ok) {
        setUserToConv(prev => ({ ...prev, [userId]: result.conversationId }));
        await loadConversation(result.conversationId);
      } else {
        setError(result.error);
        setLoading(false);
      }
    });
  }, [userToConv, openedConversations, loadConversation, startTransition, switchToCachedConversation]);

  const handleSelectTeam = useCallback(async (teamId: string) => {
    setActiveId(teamId);
    
    // Instant switch if we already know the conversation ID and have it loaded
    const knownConvId = teamToConv[teamId];
    if (knownConvId && openedConversations.has(knownConvId)) {
      switchToCachedConversation(knownConvId);
      return;
    }

    if (switchDelayRef.current) clearTimeout(switchDelayRef.current);
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openTeamConversation(teamId);
      if (result.ok) {
        setTeamToConv(prev => ({ ...prev, [teamId]: result.conversationId }));
        await loadConversation(result.conversationId);
      } else {
        setError(result.error);
        setLoading(false);
      }
    });
  }, [teamToConv, openedConversations, loadConversation, startTransition, switchToCachedConversation]);

  return (
    <div className="flex h-full w-full flex-col sm:flex-row overflow-hidden bg-chat-app-bg text-chat-surface-fg">
      {/* Sidebar — always visible on sm+ screens, hidden on phone only when a conversation is open */}
      <div className={`h-full w-full sm:w-[270px] lg:w-[30%] sm:shrink-0 sm:border-r sm:border-chat-border bg-chat-sidebar-bg ${activeConversationId ? "hidden sm:block" : "block"}`}>
        <ChatRails
          people={localPeople}
          teams={localTeams}
          activeId={activeId}
          busyUserIds={busyUserIds}
          onSelectPerson={handleSelectPerson}
          onSelectTeam={handleSelectTeam}
        />
      </div>

      {/* Conversation panel */}
      <div className={`h-full min-w-0 flex-1 flex-col bg-chat-surface ${activeConversationId || loading ? "flex" : "hidden sm:flex"}`}>
        {loading ? (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-chat-surface p-6 text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-chat-surface-muted/30 border-t-chat-bubble-own" />
            <p className="text-base text-chat-surface-muted">Opening conversation…</p>
          </div>
        ) : error ? (
          <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 bg-chat-surface p-6 text-center">
            <p className="text-base text-danger">{error}</p>
          </div>
        ) : openedConversations.size > 0 && activeConversationId ? (
          <>
            {Array.from(openedConversations.values()).map((conv) => {
              if (!conv) return null;
              return (
                <div
                  key={conv.id}
                  className={`h-full w-full flex-col ${conv.id === activeConversationId ? "flex" : "hidden"}`}
                >
                  <ConversationView
                    conversationId={conv.id}
                    title={conv.title}
                    kind={conv.kind}
                    viewerId={viewerId}
                    viewerName={viewerName}
                    targetId={conv.targetId}
                    initialMessages={conv.messages}
                    canDeleteAny={canDeleteAny}
                    canReadAloud={canReadAloud}
                    canSaveToDrive={canSaveToDrive}
                    isBusy={conv.kind === "direct" && conv.targetId ? busyUserIds.includes(conv.targetId) : false}
                  />
                </div>
              );
            })}
          </>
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
