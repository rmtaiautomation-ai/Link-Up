"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { fetchConversation, getAttachmentUrls } from "./actions";
import type { ChatMessage } from "./types";

/** Hydrate media without overwriting newer text, receipts, edits or optimistic sends. */
export function mergeChatMedia(current: ChatMessage[], incoming: ChatMessage[], conversationId: string, removed: Set<string>) {
  const saved = new Map(incoming.filter(m => m.conversationId === conversationId && !removed.has(m.id)).map(m => [m.id, m]));
  let changed = false;
  const next = current.filter(m => !removed.has(m.id)).map(message => {
    const fresh = saved.get(message.id);
    saved.delete(message.id);
    if (!fresh) return message;
    // Attachment rows are written separately from the message. An early empty
    // snapshot must not remove media that another completed refresh already saw.
    const attachments = fresh.attachments.length ? fresh.attachments : message.attachments;
    const voice = fresh.voice ?? message.voice;
    if (JSON.stringify(attachments) === JSON.stringify(message.attachments) && JSON.stringify(voice) === JSON.stringify(message.voice)) return message;
    changed = true;
    return { ...message, attachments, voice };
  });
  if (saved.size) { changed = true; next.push(...saved.values()); }
  if (!changed && next.length === current.length) return current;
  return next.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/** Notifications are hints only: all media is reloaded through authenticated RLS queries. */
export function useChatMediaSync(conversationId: string, setMessages: Dispatch<SetStateAction<ChatMessage[]>>, isActive = true) {
  const work = useRef<{ request: (followUp?: boolean) => void; removed: Set<string> } | null>(null);
  const refreshMedia = useCallback((followUp = false) => work.current?.request(followUp), []);
  const removeMessage = useCallback((id: string) => {
    work.current?.removed.add(id);
    setMessages(previous => previous.filter(m => m.id !== id));
  }, [setMessages]);
  const messageRemoved = useCallback((id: string) => work.current?.removed.has(id) ?? false, []);

  useEffect(() => {
    if (!isActive) return;
    let disposed = false, inFlight = false, queued = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const followUps = new Map<number, ReturnType<typeof setTimeout>>();
    const removed = new Set<string>();
    const visibleAndOnline = () => document.visibilityState !== "hidden" && navigator.onLine !== false;
    const run = async () => {
      timer = undefined;
      if (disposed || !visibleAndOnline()) return;
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const result = await fetchConversation(conversationId);
        if (!disposed && result.ok) setMessages(current => mergeChatMedia(current, result.messages, conversationId, removed));
      } catch { /* A follow-up, reconnect or recovery tick can retry transient failures. */ }
      finally {
        inFlight = false;
        if (queued && !disposed) { queued = false; request(); }
      }
    };
    function request(followUp = false) {
      if (disposed) return;
      if (inFlight) queued = true;
      else timer ??= setTimeout(() => void run(), 100);
      if (followUp) {
        // Metadata commits after the message INSERT; batch bursts rather than
        // depending on a single best-effort client broadcast.
        for (const delay of [600, 2000]) if (!followUps.has(delay)) {
          followUps.set(delay, setTimeout(() => { followUps.delete(delay); request(); }, delay));
        }
      }
    }
    work.current = { request, removed };
    const recover = () => { if (visibleAndOnline()) request(); };
    const interval = setInterval(recover, 30_000);
    window.addEventListener("focus", recover); window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    return () => {
      disposed = true; if (timer) clearTimeout(timer); clearInterval(interval);
      for (const timeout of followUps.values()) clearTimeout(timeout);
      window.removeEventListener("focus", recover); window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
      work.current = null;
    };
  }, [conversationId, setMessages, isActive]);
  return { refreshMedia, removeMessage, messageRemoved };
}

/** Cache only successful URL results, with bounded retry for missing/failed links. */
export function useChatAttachmentUrls(conversationId: string, messages: ChatMessage[], isActive = true) {
  const pathsKey = useMemo(() => JSON.stringify([...new Set(messages.flatMap(m => [
    ...m.attachments.map(a => a.storagePath), ...(m.voice ? [m.voice.storagePath] : []),
  ]))].sort()), [messages]);
  const cache = useRef<{ conversationId: string; urls: Record<string, string> }>({ conversationId, urls: {} });
  const [resolved, setResolved] = useState<{ conversationId: string; urls: Record<string, string> }>({ conversationId, urls: {} });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!isActive) return;
    const recover = () => setRetry(n => n + 1);
    window.addEventListener("focus", recover); window.addEventListener("online", recover);
    return () => { window.removeEventListener("focus", recover); window.removeEventListener("online", recover); };
  }, [isActive]);
  useEffect(() => {
    if (!isActive) return;
    let disposed = false, timer: ReturnType<typeof setTimeout> | undefined;
    if (cache.current.conversationId !== conversationId) cache.current = { conversationId, urls: {} };
    const paths = JSON.parse(pathsKey) as string[];
    const hydrate = async (attempt: number) => {
      const missing = paths.filter(path => !cache.current.urls[path]);
      if (disposed || !missing.length) return;
      try {
        const result = await getAttachmentUrls(missing);
        if (disposed) return;
        if (result.ok) {
          const urls = { ...cache.current.urls };
          for (const path of missing) if (typeof result.urls[path] === "string" && result.urls[path]) urls[path] = result.urls[path];
          cache.current = { conversationId, urls }; setResolved(cache.current);
        }
      } catch { /* Retry below; a rejected request never becomes a cached success. */ }
      if (!disposed && attempt < 2 && paths.some(path => !cache.current.urls[path])) timer = setTimeout(() => void hydrate(attempt + 1), [500, 2000][attempt]);
    };
    void hydrate(0);
    return () => { disposed = true; if (timer) clearTimeout(timer); };
  }, [conversationId, pathsKey, retry, isActive]);
  return resolved.conversationId === conversationId ? resolved.urls : {};
}
