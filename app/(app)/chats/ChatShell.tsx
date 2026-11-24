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
  initialPreloadedConversations = [],
}: {
  people: ChatPerson[];
  teams: ChatTeam[];
  viewerId: string;
  viewerName: string;
  canDeleteAny: boolean;
  canReadAloud: boolean;
  canSaveToDrive?: boolean;
  initialConversation: ConversationState;
  initialPreloadedConversations?: NonNullable<ConversationState>[];
}) {
  const [localPeople, setLocalPeople] = useState<ChatPerson[]>(people);
  const [localTeams, setLocalTeams] = useState<ChatTeam[]>(teams);
  const [prevPeople, setPrevPeople] = useState(people);
  const [prevTeams, setPrevTeams] = useState(teams);

  // Cache of all conversations that have been loaded in this session
  const [openedConversations, setOpenedConversations] = useState<Map<string, NonNullable<ConversationState>>>(() => {
    const map = new Map<string, NonNullable<ConversationState>>();
    for (const conv of initialPreloadedConversations) {
      if (conv) map.set(conv.id, conv);
    }
    if (initialConversation) map.set(initialConversation.id, initialConversation);
    return map;
  });

  // Track which conversations have actually been viewed so we only mount DOM/realtime for visited chats
  const [visitedConvIds, setVisitedConvIds] = useState<Set<string>>(() => {
    const set = new Set<string>();
    if (initialConversation) set.add(initialConversation.id);
    return set;
  });
  
  // Mappings to instantly resolve a user/team click to a conversation ID without hitting the server
  const [userToConv, setUserToConv] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of people) {
      if (p.conversationId) map[p.userId] = p.conversationId;
    }
    for (const conv of initialPreloadedConversations) {
      if (conv?.kind === "direct" && conv.targetId) map[conv.targetId] = conv.id;
    }
    if (initialConversation?.kind === "direct" && initialConversation.targetId) {
      map[initialConversation.targetId] = initialConversation.id;
    }
    return map;
  });

  const [teamToConv, setTeamToConv] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const t of teams) {
      if (t.conversationId) map[t.teamId] = t.conversationId;
    }
    for (const conv of initialPreloadedConversations) {
      if (conv?.kind === "team" && conv.targetId) map[conv.targetId] = conv.id;
    }
    if (initialConversation?.kind === "team" && initialConversation.targetId) {
      map[initialConversation.targetId] = initialConversation.id;
    }
    return map;
  });

  if (people !== prevPeople) {
    setPrevPeople(people);
    setLocalPeople(people);
    setUserToConv((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of people) {
        if (p.conversationId && next[p.userId] !== p.conversationId) {
          next[p.userId] = p.conversationId;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }
  if (teams !== prevTeams) {
    setPrevTeams(teams);
    setLocalTeams(teams);
    setTeamToConv((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const t of teams) {
        if (t.conversationId && next[t.teamId] !== t.conversationId) {
          next[t.teamId] = t.conversationId;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }
  
  const [activeConversationId, setActiveConversationId] = useState<string | null>(initialConversation?.id ?? null);
  const [activeId, setActiveId] = useState<string | null>(initialConversation?.targetId ?? null); // userId or teamId for highlight
  const [busyUserIds, setBusyUserIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const loadingRef = useRef(false);
  const openedConvRef = useRef(openedConversations);
  useEffect(() => {
    openedConvRef.current = openedConversations;
  }, [openedConversations]);
  const visitedConvRef = useRef(visitedConvIds);
  useEffect(() => {
    visitedConvRef.current = visitedConvIds;
  }, [visitedConvIds]);
  const latestTargetRef = useRef<string | null>(initialConversation?.targetId ?? null);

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

  // Load once, update immediately via Realtime (debounced), and run a 60s visible-only fallback
  useEffect(() => {
    refreshBusyUsers();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void refreshBusyUsers();
      }, 500);
    };

    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void refreshBusyUsers();
      }
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshBusyUsers();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const supabase = createClient();
    const channel = supabase
      .channel(`busy_presence_watch_${viewerId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "call_signals" }, scheduleRefresh)
      .subscribe();

    return () => {
      clearInterval(interval);
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      supabase.removeChannel(channel);
    };
  }, [refreshBusyUsers, viewerId]);

  // Sync URL with conversation state and mark active conversation as visited
  useEffect(() => {
    if (activeConversationId) {
      setVisitedConvIds((prev) => {
        if (prev.has(activeConversationId)) return prev;
        const next = new Set(prev);
        next.add(activeConversationId);
        return next;
      });
    }
    const url = activeConversationId
      ? `/chats?c=${activeConversationId}`
      : "/chats";
    window.history.replaceState(null, "", url);
  }, [activeConversationId]);

  // Real-time listener for incoming messages to reorder the rails & keep unmounted cache fresh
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

          // If this conversation is preloaded in memory but not yet mounted as a ConversationView,
          // refresh its cached snapshot in the background so opening it shows the newest message immediately.
          if (convId && openedConvRef.current.has(convId) && !visitedConvRef.current.has(convId)) {
            void fetchConversation(convId).then((res) => {
              if (res.ok) {
                setOpenedConversations((prev) => {
                  const next = new Map(prev);
                  next.set(res.info.id, {
                    id: res.info.id,
                    title: res.info.title,
                    kind: res.info.kind,
                    targetId: res.info.targetId,
                    messages: res.messages,
                  });
                  return next;
                });
              }
            }).catch(() => {});
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Ordered idle background preloader: preloads top-to-bottom while yielding to user clicks
  useEffect(() => {
    let mounted = true;

    const waitUntilIdle = async () => {
      while (mounted && loadingRef.current) {
        await new Promise((res) => setTimeout(res, 150));
      }
    };

    const preload = async () => {
      // 1. Preload people in exact top-to-bottom display order
      for (const p of people) {
        if (!mounted) return;
        await waitUntilIdle();
        if (!mounted) return;

        try {
          let convId = p.conversationId;
          if (!convId) {
            const res = await openDirectConversation(p.userId);
            if (!res.ok || !mounted) continue;
            convId = res.conversationId;
          }
          setUserToConv((prev) => (prev[p.userId] === convId ? prev : { ...prev, [p.userId]: convId! }));

          if (openedConvRef.current.has(convId)) continue;

          await waitUntilIdle();
          if (!mounted || openedConvRef.current.has(convId)) continue;

          const convRes = await fetchConversation(convId);
          if (convRes.ok && mounted) {
            setOpenedConversations((prev) => {
              if (prev.has(convRes.info.id)) return prev;
              const next = new Map(prev);
              next.set(convRes.info.id, {
                id: convRes.info.id,
                title: convRes.info.title,
                kind: convRes.info.kind,
                targetId: convRes.info.targetId ?? p.userId,
                messages: convRes.messages,
              });
              return next;
            });
          }
        } catch {
          /* ignore background preload errors */
        }
      }

      // 2. Preload teams in exact top-to-bottom display order
      for (const t of teams) {
        if (!mounted) return;
        await waitUntilIdle();
        if (!mounted) return;

        try {
          let convId = t.conversationId;
          if (!convId) {
            const res = await openTeamConversation(t.teamId);
            if (!res.ok || !mounted) continue;
            convId = res.conversationId;
          }
          setTeamToConv((prev) => (prev[t.teamId] === convId ? prev : { ...prev, [t.teamId]: convId! }));

          if (openedConvRef.current.has(convId)) continue;

          await waitUntilIdle();
          if (!mounted || openedConvRef.current.has(convId)) continue;

          const convRes = await fetchConversation(convId);
          if (convRes.ok && mounted) {
            setOpenedConversations((prev) => {
              if (prev.has(convRes.info.id)) return prev;
              const next = new Map(prev);
              next.set(convRes.info.id, {
                id: convRes.info.id,
                title: convRes.info.title,
                kind: convRes.info.kind,
                targetId: convRes.info.targetId ?? t.teamId,
                messages: convRes.messages,
              });
              return next;
            });
          }
        } catch {
          /* ignore background preload errors */
        }
      }
    };

    const timer = setTimeout(preload, 250);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [people, teams]);

  // 0ms synchronous switch when conversation is already cached in memory
  const switchToCachedConversation = useCallback((conversationId: string) => {
    loadingRef.current = false;
    setLoading(false);
    setError(null);
    setVisitedConvIds((prev) => {
      if (prev.has(conversationId)) return prev;
      const next = new Set(prev);
      next.add(conversationId);
      return next;
    });
    setActiveConversationId(conversationId);
  }, []);

  const loadConversation = useCallback(async (conversationId: string, requestedTargetId: string) => {
    if (openedConvRef.current.has(conversationId)) {
      switchToCachedConversation(conversationId);
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchConversation(conversationId);
      if (result.ok) {
        const convState: NonNullable<ConversationState> = {
          id: result.info.id,
          title: result.info.title,
          kind: result.info.kind,
          targetId: result.info.targetId ?? requestedTargetId,
          messages: result.messages,
        };
        setOpenedConversations((prev) => {
          const next = new Map(prev);
          next.set(convState.id, convState);
          return next;
        });
        if (latestTargetRef.current === requestedTargetId) {
          setVisitedConvIds((prev) => {
            if (prev.has(convState.id)) return prev;
            const next = new Set(prev);
            next.add(convState.id);
            return next;
          });
          setActiveConversationId(convState.id);
        }
      } else if (latestTargetRef.current === requestedTargetId) {
        setError(result.error);
      }
    } finally {
      if (latestTargetRef.current === requestedTargetId) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, [switchToCachedConversation]);

  const handleSelectPerson = useCallback(async (userId: string) => {
    latestTargetRef.current = userId;
    setActiveId(userId);

    const knownConvId =
      userToConv[userId] ?? localPeople.find((p) => p.userId === userId)?.conversationId ?? null;

    // Instant 0ms switch if already cached in memory
    if (knownConvId && openedConvRef.current.has(knownConvId)) {
      switchToCachedConversation(knownConvId);
      return;
    }

    // If we already know the conversation ID from the sidebar, skip openDirectConversation round-trip
    if (knownConvId) {
      setUserToConv((prev) => (prev[userId] === knownConvId ? prev : { ...prev, [userId]: knownConvId }));
      await loadConversation(knownConvId, userId);
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openDirectConversation(userId);
      if (result.ok) {
        setUserToConv((prev) => ({ ...prev, [userId]: result.conversationId }));
        await loadConversation(result.conversationId, userId);
      } else if (latestTargetRef.current === userId) {
        setError(result.error);
        loadingRef.current = false;
        setLoading(false);
      }
    });
  }, [userToConv, localPeople, loadConversation, startTransition, switchToCachedConversation]);

  const handleSelectTeam = useCallback(async (teamId: string) => {
    latestTargetRef.current = teamId;
    setActiveId(teamId);

    const knownConvId =
      teamToConv[teamId] ?? localTeams.find((t) => t.teamId === teamId)?.conversationId ?? null;

    // Instant 0ms switch if already cached in memory
    if (knownConvId && openedConvRef.current.has(knownConvId)) {
      switchToCachedConversation(knownConvId);
      return;
    }

    // If we already know the conversation ID from the sidebar, skip openTeamConversation round-trip
    if (knownConvId) {
      setTeamToConv((prev) => (prev[teamId] === knownConvId ? prev : { ...prev, [teamId]: knownConvId }));
      await loadConversation(knownConvId, teamId);
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await openTeamConversation(teamId);
      if (result.ok) {
        setTeamToConv((prev) => ({ ...prev, [teamId]: result.conversationId }));
        await loadConversation(result.conversationId, teamId);
      } else if (latestTargetRef.current === teamId) {
        setError(result.error);
        loadingRef.current = false;
        setLoading(false);
      }
    });
  }, [teamToConv, localTeams, loadConversation, startTransition, switchToCachedConversation]);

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
              const isCurrent = conv.id === activeConversationId;
              // Only mount the DOM & realtime subscription for conversations the user has actually visited
              if (!isCurrent && !visitedConvIds.has(conv.id)) return null;
              return (
                <div
                  key={conv.id}
                  className={`h-full w-full flex-col ${isCurrent ? "flex" : "hidden"}`}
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
                    isActive={isCurrent}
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
