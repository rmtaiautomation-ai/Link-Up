// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ChatMessage } from "@/lib/chat/types";

const qa = vi.hoisted(() => ({ fetch: vi.fn(), urls: vi.fn() }));
vi.mock("@/lib/chat/actions", () => ({ fetchConversation: qa.fetch, getAttachmentUrls: qa.urls }));
import { mergeChatMedia, useChatAttachmentUrls, useChatMediaSync } from "@/lib/chat/use-chat-media";

const conversationId = "conversation-a";
const message = (id = "message-a", media = false): ChatMessage => ({ id, conversationId, senderId: "sender", senderName: "Sender", body: "photo.jpg", kind: "text",
  createdAt: "2026-10-27T00:00:00.000Z", wasEdited: false, isOwn: false, delivery: "sent", reactions: [], voice: null,
  attachments: media ? [{ id: "file-" + id, fileName: "photo.jpg", mimeType: "image/jpeg", byteSize: 12, storagePath: "gdrive:" + id }] : [] });
const response = (messages: ChatMessage[]) => ({ ok: true, messages });
async function tick(ms = 100) { await act(async () => { vi.advanceTimersByTime(ms); }); }
function harness(initial: ChatMessage[] = []) {
  return renderHook(({ id }) => {
    const [messages, setMessages] = useState(initial);
    const sync = useChatMediaSync(id, setMessages);
    const urls = useChatAttachmentUrls(id, messages);
    return { messages, setMessages, urls, ...sync };
  }, { initialProps: { id: conversationId } });
}

beforeEach(() => {
  vi.stubGlobal("React", React); vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  qa.fetch.mockReset().mockResolvedValue(response([]));
  qa.urls.mockReset().mockImplementation(async (paths: string[]) => ({ ok: true, urls: Object.fromEntries(paths.map(p => [p, "/api/attachments/" + p.slice(7)])) }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

test("receiver hydrates metadata committed after INSERT even when ready broadcast is lost", async () => {
  qa.fetch.mockResolvedValueOnce(response([message()])).mockResolvedValue(response([message("message-a", true)]));
  const view = harness([message()]); act(() => view.result.current.refreshMedia(true));
  await tick(); expect(view.result.current.messages[0]!.attachments).toHaveLength(0);
  await tick(600); expect(view.result.current.messages[0]!.attachments).toHaveLength(1);
  expect(view.result.current.urls["gdrive:message-a"]).toBe("/api/attachments/message-a");
});

test("event bursts coalesce and only one request runs at a time", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness(); act(() => { for (let i = 0; i < 10; i++) view.result.current.refreshMedia(); });
  await tick(); expect(qa.fetch).toHaveBeenCalledTimes(1);
  act(() => { for (let i = 0; i < 10; i++) view.result.current.refreshMedia(); });
  await tick(1000); expect(qa.fetch).toHaveBeenCalledTimes(1);
  await act(async () => finish(response([message("message-a", true)])));
  await tick(); expect(qa.fetch).toHaveBeenCalledTimes(2);
  expect(view.result.current.messages).toHaveLength(1);
});

test("in-flight hydration preserves newer text, reactions, delivery and optimistic messages", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness([message()]); act(() => view.result.current.refreshMedia()); await tick();
  act(() => view.result.current.setMessages([{ ...message(), body: "edited locally", wasEdited: true, delivery: "delivered", reactions: [{ emoji: "👍", count: 1, reactedByViewer: true }] }, message("new-optimistic")]));
  await act(async () => finish(response([message("message-a", true)])));
  expect(view.result.current.messages).toHaveLength(2);
  expect(view.result.current.messages[0]).toMatchObject({ body: "edited locally", wasEdited: true, delivery: "delivered", reactions: [{ emoji: "👍" }], attachments: [{ fileName: "photo.jpg" }] });
});

test("stale metadata snapshots cannot resurrect a deleted message", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness([message()]); act(() => view.result.current.refreshMedia()); await tick();
  act(() => view.result.current.removeMessage("message-a"));
  await act(async () => finish(response([message("message-a", true)])));
  expect(view.result.current.messages).toHaveLength(0); expect(view.result.current.messageRemoved("message-a")).toBe(true);
});

test("late refresh from an old conversation is ignored", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness(); act(() => view.result.current.refreshMedia()); await tick(); view.rerender({ id: "conversation-b" });
  await act(async () => finish(response([message("message-a", true)])));
  expect(view.result.current.messages).toHaveLength(0);
});

test("visibility, focus, online and recovery tick load through the authorized action", async () => {
  const view = harness(); qa.fetch.mockResolvedValue(response([message("message-a", true)]));
  act(() => window.dispatchEvent(new Event("focus"))); await tick(); expect(view.result.current.messages[0]!.attachments).toHaveLength(1);
  act(() => window.dispatchEvent(new Event("online"))); await tick();
  act(() => document.dispatchEvent(new Event("visibilitychange"))); await tick();
  await tick(30_000); await tick(); expect(qa.fetch.mock.calls.length).toBe(4);
  expect(qa.fetch.mock.calls.every(args => args[0] === conversationId)).toBe(true);
});

test("hidden or offline chats skip recovery work and recover on return", async () => {
  const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const view = harness(); act(() => view.result.current.refreshMedia(true)); await tick(31_000); expect(qa.fetch).not.toHaveBeenCalled();
  visible.mockReturnValue("visible"); online.mockReturnValue(true);
  act(() => window.dispatchEvent(new Event("online"))); await tick(); expect(qa.fetch).toHaveBeenCalledOnce();
});

test("denied or rejected reads expose no broadcast content and remain recoverable", async () => {
  qa.fetch.mockRejectedValueOnce(Error("network")).mockResolvedValueOnce({ ok: false, error: "Access denied" }).mockResolvedValue(response([message("message-a", true)]));
  const view = harness(); act(() => view.result.current.refreshMedia(true));
  await tick(); expect(view.result.current.messages).toHaveLength(0);
  await tick(600); expect(view.result.current.messages).toHaveLength(0);
  await tick(1400); expect(view.result.current.messages[0]!.attachments).toHaveLength(1);
});

test("unmount cancels timers, listeners and late response application", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness(); act(() => view.result.current.refreshMedia(true)); await tick(); view.unmount();
  await act(async () => finish(response([message("message-a", true)]))); await tick(90_000);
  act(() => window.dispatchEvent(new Event("focus"))); await tick(); expect(qa.fetch).toHaveBeenCalledOnce(); expect(qa.urls).not.toHaveBeenCalled();
});

test("empty early snapshots preserve complete media and exclude other conversations", () => {
  const current = [message("message-a", true)];
  const result = mergeChatMedia(current, [message(), { ...message("wrong-thread", true), conversationId: "conversation-b" }], conversationId, new Set());
  expect(result).toBe(current);
});

test("failed download-link request retries instead of permanently caching failure", async () => {
  qa.urls.mockRejectedValueOnce(Error("network")).mockResolvedValueOnce({ ok: false, error: "Unavailable" }).mockResolvedValueOnce({ ok: true, urls: { "gdrive:message-a": "/api/attachments/recovered" } });
  const view = harness([message("message-a", true)]); await tick(0); await tick(500); await tick(2000);
  expect(view.result.current.urls["gdrive:message-a"]).toBe("/api/attachments/recovered"); expect(qa.urls).toHaveBeenCalledTimes(3);
});

test("partial URL batches retry only missing paths, not successful links", async () => {
  qa.urls.mockResolvedValueOnce({ ok: true, urls: { "gdrive:message-a": "/api/attachments/a" } });
  const view = harness([message("message-a", true), message("message-b", true)]); await tick(0); await tick(500);
  expect(qa.urls.mock.calls[1]![0]).toEqual(["gdrive:message-b"]); expect(view.result.current.urls["gdrive:message-a"]).toBe("/api/attachments/a");
  act(() => view.result.current.setMessages(previous => previous.map(m => ({ ...m, body: "edited" })))); await tick(10_000);
  expect(qa.urls).toHaveBeenCalledTimes(2);
});

test("URL retries are bounded and a later online event can retry again", async () => {
  qa.urls.mockResolvedValue({ ok: false, error: "Unavailable" }); const view = harness([message("message-a", true)]);
  await tick(500); await tick(2000); await tick(10_000); expect(qa.urls).toHaveBeenCalledTimes(3);
  qa.urls.mockResolvedValue({ ok: true, urls: { "gdrive:message-a": "/api/attachments/recovered" } });
  act(() => window.dispatchEvent(new Event("online"))); await tick(); expect(view.result.current.urls["gdrive:message-a"]).toBe("/api/attachments/recovered");
});

test("late link results from a different conversation never reach the new chat", async () => {
  let finish!: (value: unknown) => void;
  qa.urls.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = harness([message("message-a", true)]); view.rerender({ id: "conversation-b" });
  await act(async () => finish({ ok: true, urls: { "gdrive:message-a": "/private/old" } }));
  expect(Object.values(view.result.current.urls)).not.toContain("/private/old");
});

test("voice metadata and its authenticated playback URL hydrate on the same path", async () => {
  const voice = { ...message(), kind: "voice" as const, body: "", voice: { storagePath: "gdrive:voice-a", durationSeconds: 3, transcript: null, transcriptStatus: "unsupported" as const } };
  qa.fetch.mockResolvedValue(response([voice])); const view = harness(); act(() => view.result.current.refreshMedia()); await tick();
  expect(view.result.current.messages[0]!.voice).toEqual(voice.voice); expect(view.result.current.urls["gdrive:voice-a"]).toBe("/api/attachments/voice-a");
});
