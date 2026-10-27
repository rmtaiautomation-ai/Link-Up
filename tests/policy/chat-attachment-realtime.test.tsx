// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ChatMessage } from "@/lib/chat/types";

const qa = vi.hoisted(() => ({
  fetch: vi.fn(), urls: vi.fn(), sendFile: vi.fn(), broadcast: vi.fn(), delivered: vi.fn(),
  handlers: [] as { type: string; filter: Record<string, unknown>; callback: (value: any) => unknown }[],
  subscribe: undefined as undefined | ((status: string) => void),
}));
vi.mock("@/lib/chat/actions", () => ({
  fetchConversation: qa.fetch, getAttachmentUrls: qa.urls, sendAttachmentMessage: qa.sendFile,
  markDelivered: qa.delivered, sendMessage: vi.fn(), editMessage: vi.fn(), deleteMessage: vi.fn(), toggleReaction: vi.fn(), readAloud: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { full_name: "Sender" } }) };
  const channel = {
    on: (type: string, filter: Record<string, unknown>, callback: (value: any) => unknown) => { qa.handlers.push({ type, filter, callback }); return channel; },
    subscribe: (callback: (status: string) => void) => { qa.subscribe = callback; return channel; }, send: qa.broadcast,
  };
  return { from: () => query, channel: () => channel, removeChannel: vi.fn() };
} }));
vi.mock("@/lib/use-online-status", () => ({ useOnlineStatus: () => true }));
vi.mock("@/lib/chat/sounds", () => ({ playReceiveSound: vi.fn(), playSendSound: vi.fn() }));
vi.mock("@/lib/meetings/actions", () => ({ createCall: vi.fn(), createTeamMeeting: vi.fn() }));
vi.mock("@/components/meetings/TeamMeetingNotice", () => ({ TeamMeetingNotice: () => null }));
vi.mock("@/components/accessibility/ReadAloud", () => ({ ReadAloudButton: () => null }));
vi.mock("@/app/(app)/chats/VoiceRecorder", () => ({ VoiceRecorder: () => null }));
vi.mock("@/app/(app)/chats/SaveToDriveModal", () => ({ SaveToDriveModal: () => null }));
import { ConversationView } from "@/app/(app)/chats/ConversationView";

const id = "10000000-0000-4000-8000-000000000001";
const message = (): ChatMessage => ({ id: "file-message", conversationId: id, senderId: "sender", senderName: "Sender", body: "photo.jpg", kind: "text",
  createdAt: new Date().toISOString(), wasEdited: false, isOwn: false, delivery: "sent", reactions: [], voice: null,
  attachments: [{ id: "attachment-a", fileName: "photo.jpg", mimeType: "image/jpeg", byteSize: 12, storagePath: "gdrive:file-a" }] });
const view = (kind: "direct" | "team" = "direct") => render(<ConversationView conversationId={id} title="Sender" kind={kind} viewerId="receiver" viewerName="Receiver" initialMessages={[]} canDeleteAny={false} canReadAloud={false} />);
async function tick(ms = 100) { await act(async () => { vi.advanceTimersByTime(ms); }); }
async function insert() {
  const handler = qa.handlers.find(h => h.type === "postgres_changes" && h.filter.table === "messages" && h.filter.event === "INSERT")!;
  await act(async () => handler.callback({ new: { id: "file-message", sender_id: "sender", body: "photo.jpg", kind: "text", created_at: message().createdAt } }));
}

beforeEach(() => {
  vi.stubGlobal("React", React); vi.useFakeTimers(); qa.handlers.length = 0; qa.subscribe = undefined;
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible"); vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
  qa.fetch.mockReset().mockResolvedValue({ ok: true, messages: [] });
  qa.urls.mockReset().mockResolvedValue({ ok: true, urls: { "gdrive:file-a": "/api/attachments/file-a" } });
  qa.sendFile.mockReset().mockResolvedValue({ ok: true }); qa.broadcast.mockReset().mockResolvedValue("ok"); qa.delivered.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test.each(["direct", "team"] as const)("%s receiver gets a JPG link after late metadata without ready broadcast or reload", async kind => {
  qa.fetch.mockResolvedValueOnce({ ok: true, messages: [{ ...message(), attachments: [] }] }).mockResolvedValue({ ok: true, messages: [message()] });
  view(kind); await insert(); await tick(); expect(screen.queryByRole("link", { name: /photo.jpg/ })).toBeNull();
  await tick(600); expect(screen.getByRole("link", { name: /photo.jpg/ }).getAttribute("href")).toBe("/api/attachments/file-a");
  expect(qa.urls).toHaveBeenCalledWith(["gdrive:file-a"]);
});

test("realtime reconnect recovers a missed file and ignores untrusted broadcast file data", async () => {
  view(); qa.fetch.mockResolvedValue({ ok: true, messages: [message()] });
  act(() => qa.subscribe?.("SUBSCRIBED")); await tick();
  expect(screen.getByRole("link", { name: /photo.jpg/ })).toBeTruthy();
  qa.fetch.mockResolvedValue({ ok: false, error: "Denied" });
  const ready = qa.handlers.find(h => h.type === "broadcast" && h.filter.event === "message-media-ready")!;
  await act(async () => ready.callback({ payload: { fileName: "secret-file.jpg", url: "https://untrusted.example/file" } })); await tick();
  expect(screen.queryByText("secret-file.jpg")).toBeNull();
});

test("sender notification failure does not hide a successfully sent file", async () => {
  const rendered = view(); qa.broadcast.mockRejectedValue(Error("broadcast lost")); qa.fetch.mockResolvedValue({ ok: true, messages: [message()] });
  const input = rendered.container.querySelector('input[type="file"]')!;
  await act(async () => fireEvent.change(input, { target: { files: [new File(["jpg fixture"], "photo.jpg", { type: "image/jpeg" })] } }));
  await tick(); expect(qa.sendFile).toHaveBeenCalledOnce(); expect(screen.getByRole("link", { name: /photo.jpg/ })).toBeTruthy();
});

test("deletion broadcast prevents a delayed ready snapshot from restoring the file", async () => {
  let finish!: (value: unknown) => void;
  qa.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  view(); await insert(); await tick();
  const remove = qa.handlers.find(h => h.type === "broadcast" && h.filter.event === "message-deleted")!;
  await act(async () => remove.callback({ payload: { messageId: "file-message" } }));
  await act(async () => finish({ ok: true, messages: [message()] }));
  expect(screen.queryByRole("link", { name: /photo.jpg/ })).toBeNull(); expect(screen.queryByText("photo.jpg")).toBeNull();
});
