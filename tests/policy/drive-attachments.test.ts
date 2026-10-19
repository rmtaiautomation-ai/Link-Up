import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";

const qa = vi.hoisted(() => ({
  access: vi.fn(), getUser: vi.fn(), from: vi.fn(), rpc: vi.fn(),
  upload: vi.fn(), remove: vi.fn(), stream: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("@/lib/auth/access", () => ({ getAccessState: qa.access }));
vi.mock("next/cache", () => ({ revalidatePath: qa.revalidate }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getUser: qa.getUser }, from: qa.from, rpc: qa.rpc,
}) }));
vi.mock("@/lib/storage", () => ({
  uploadAttachment: qa.upload, deleteAttachment: qa.remove,
  streamDriveFile: qa.stream, resolveAttachmentUrls: vi.fn(),
}));
import { GET } from "@/app/api/attachments/[id]/route";
import { sendAttachmentMessage, sendVoiceMessage } from "@/lib/chat/actions";

const conversationId = "00000000-0000-4000-8000-000000000001";
const rows: Record<string, { data: unknown; error: unknown }> = {};
function query(result: { data: unknown; error: unknown }) {
  const builder = {
    select: vi.fn(() => builder), eq: vi.fn(() => builder),
    insert: vi.fn(() => builder), single: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return builder;
}
function fileForm(bytes = "QA attachment", name = "notes.txt") {
  const form = new FormData();
  form.set("file", new File([bytes], name, { type: "text/plain" }));
  return form;
}
const request = () => GET(new NextRequest("http://localhost/api/attachments/qa-file"), {
  params: Promise.resolve({ id: "qa-file" }),
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(rows)) delete rows[key];
  qa.access.mockResolvedValue({ kind: "allowed", viewer: { userId: "qa-user" } });
  qa.getUser.mockResolvedValue({ data: { user: { id: "qa-user" } }, error: null });
  rows.conversations = { data: { id: conversationId }, error: null };
  rows.messages = { data: { id: "qa-message" }, error: null };
  rows.message_attachments = { data: { id: "qa-attachment", file_name: "notes.txt", mime_type: "text/plain", byte_size: 13 }, error: null };
  rows.voice_messages = { data: null, error: null };
  qa.from.mockImplementation((table: string) => query(rows[table] ?? { data: null, error: null }));
  qa.upload.mockResolvedValue({ storagePath: "gdrive:qa-file" });
  qa.remove.mockResolvedValue(undefined);
  qa.rpc.mockResolvedValue({ data: null, error: null });
  qa.stream.mockImplementation(async () => new Response("QA attachment"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test("authorized attachment streams the actual response bytes and safe filename", async () => {
  const res = await request();
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("QA attachment");
  expect(res.headers.get("content-type")).toBe("text/plain");
  expect(res.headers.get("content-disposition")).toBe('inline; filename="notes.txt"');
  expect(qa.stream).toHaveBeenCalledExactlyOnceWith("qa-file");
});
test("private streaming cannot be replayed from browser cache after access revocation", async () => {
  expect((await request()).headers.get("cache-control")).toBe("private, no-store");
});
test("unauthenticated requests do not reach storage", async () => {
  qa.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await request()).status).toBe(401);
  expect(qa.stream).not.toHaveBeenCalled();
});
test.each(["nonparticipant", "other organization", "deleted message", "unknown file"])(
  "%s with no RLS-visible row receives the same non-leaking response", async () => {
    rows.message_attachments = { data: null, error: null };
    const res = await request();
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("Attachment not found or access denied.");
    expect(qa.stream).not.toHaveBeenCalled();
  },
);
test("an authorized voice attachment can stream", async () => {
  rows.message_attachments = { data: null, error: null };
  rows.voice_messages = { data: { id: "qa-voice" }, error: null };
  const res = await request();
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("audio/webm");
});
test.each(["file removed", "permission revoked", "network error"])(
  "provider %s returns a recoverable error without leaking provider data", async () => {
    qa.stream.mockRejectedValue(new Error("private-provider-details"));
    const res = await request();
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("Failed to retrieve file from storage.");
  },
);
test("storage upload failure returns a plain error and creates no message", async () => {
  qa.upload.mockRejectedValue(new Error("private-provider-details"));
  expect(await sendAttachmentMessage(conversationId, fileForm())).toEqual({ ok: false, error: "That file could not be uploaded. Try again." });
  expect(qa.from).not.toHaveBeenCalledWith("messages");
  expect(qa.revalidate).not.toHaveBeenCalled();
});
test("an unauthorized conversation cannot trigger a privileged Drive upload", async () => {
  rows.conversations = { data: null, error: null };
  expect(await sendAttachmentMessage(conversationId, fileForm())).toMatchObject({ ok: false });
  expect(qa.upload).not.toHaveBeenCalled();
});
test("a conversation lookup failure fails closed before upload", async () => {
  rows.conversations = { data: null, error: { code: "08006" } };
  expect(await sendAttachmentMessage(conversationId, fileForm())).toMatchObject({ ok: false });
  expect(qa.upload).not.toHaveBeenCalled();
});
test("an unauthorized voice conversation is rejected before privileged upload", async () => {
  rows.conversations = { data: null, error: null };
  const form = new FormData();
  form.set("audio", new File(["QA audio bytes"], "voice.webm", { type: "audio/webm" }));
  expect(await sendVoiceMessage(conversationId, form)).toMatchObject({ ok: false });
  expect(qa.upload).not.toHaveBeenCalled();
});
test("message insert failure rolls back the newly uploaded file", async () => {
  rows.messages = { data: null, error: { code: "42501" } };
  expect(await sendAttachmentMessage(conversationId, fileForm())).toMatchObject({ ok: false });
  expect(qa.remove).toHaveBeenCalledExactlyOnceWith("gdrive:qa-file");
  expect(qa.revalidate).not.toHaveBeenCalled();
});
test("metadata insert failure rolls back the file and message", async () => {
  rows.message_attachments = { data: null, error: { code: "42501" } };
  expect(await sendAttachmentMessage(conversationId, fileForm())).toMatchObject({ ok: false });
  expect(qa.remove).toHaveBeenCalledExactlyOnceWith("gdrive:qa-file");
  expect(qa.rpc).toHaveBeenCalledWith("delete_message", { p_message_id: "qa-message" });
});
test("successful upload persists attachment metadata and refreshes chat", async () => {
  expect(await sendAttachmentMessage(conversationId, fileForm())).toEqual({ ok: true });
  expect(qa.from).toHaveBeenCalledWith("message_attachments");
  expect(qa.revalidate).toHaveBeenCalledWith("/chats");
  expect(qa.remove).not.toHaveBeenCalled();
});
test("signed out send is rejected before storage", async () => {
  qa.access.mockResolvedValue({ kind: "signed_out" });
  expect(await sendAttachmentMessage(conversationId, fileForm())).toMatchObject({ ok: false });
  expect(qa.upload).not.toHaveBeenCalled();
});
test("a disguised executable cannot reach storage", async () => {
  expect(await sendAttachmentMessage(conversationId, fileForm("MZ" + "x".repeat(80), "invoice.pdf"))).toMatchObject({ ok: false });
  expect(qa.upload).not.toHaveBeenCalled();
});
