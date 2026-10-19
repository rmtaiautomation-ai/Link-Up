import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

// Authentication and RLS use real hosted database clients. Only the provider
// stream is controlled here, so this file is not a real Drive upload proof.
const state = vi.hoisted(() => ({ client: null as any, stream: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.client }));
vi.mock("@/lib/storage", () => ({ streamDriveFile: state.stream }));
import { GET } from "@/app/api/attachments/[id]/route";

let world: World;
let conversationId: string;
let messageId: string;
let fileId: string;
async function getFile(client: unknown) {
  state.client = client;
  return GET(new NextRequest(`http://localhost/api/attachments/${fileId}`), {
    params: Promise.resolve({ id: fileId }),
  });
}

beforeAll(async () => {
  world = await buildWorld();
  fileId = `qa-provider-stream-${world.runId}`;
  const { data: conv, error: convError } = await admin.from("conversations")
    .insert({ org_id: world.orgAId, kind: "direct" }).select("id").single();
  if (convError || !conv) throw new Error("Could not create QA conversation.");
  conversationId = conv.id;
  const { error: participantError } = await admin.from("conversation_participants").insert([
    { conversation_id: conversationId, user_id: world.teamLeader.userId },
    { conversation_id: conversationId, user_id: world.teamMember.userId },
  ]);
  if (participantError) throw new Error("Could not create QA participants.");
  const { data: msg, error: msgError } = await world.teamLeader.client.from("messages")
    .insert({ conversation_id: conversationId, sender_id: world.teamLeader.userId, body: "QA attachment access" })
    .select("id").single();
  if (msgError || !msg) throw new Error("Could not create QA message.");
  messageId = msg.id;
  const { error: attachmentError } = await world.teamLeader.client.from("message_attachments").insert({
    message_id: messageId, storage_path: `gdrive:${fileId}`, file_name: "qa.txt",
    mime_type: "text/plain", byte_size: 13,
  });
  if (attachmentError) throw new Error("Could not create QA attachment metadata.");
  state.stream.mockImplementation(async () => new Response("QA attachment"));
}, 120_000);
afterAll(async () => { if (world) await tearDownWorld(); }, 120_000);

test("real authenticated participant opens attachment through the route", async () => {
  const res = await getFile(world.teamMember.client);
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("QA attachment");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
});
test("same-org nonparticipant cannot reach provider bytes", async () => {
  state.stream.mockClear();
  expect((await getFile(world.administrator.client)).status).toBe(404);
  expect(state.stream).not.toHaveBeenCalled();
});
test("another organization's authenticated user cannot reach provider bytes", async () => {
  state.stream.mockClear();
  expect((await getFile(world.orgBMember.client)).status).toBe(404);
  expect(state.stream).not.toHaveBeenCalled();
});
test("anonymous caller cannot reach attachment bytes", async () => {
  state.stream.mockClear();
  expect((await getFile(anon)).status).toBe(401);
  expect(state.stream).not.toHaveBeenCalled();
});
test("real Drive rejects an inaccessible file and the authorized route returns a safe error", async () => {
  const { streamFromDrive } = await import("@/lib/storage/drive");
  state.stream.mockImplementationOnce(streamFromDrive);
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const res = await getFile(world.teamLeader.client);
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("Failed to retrieve file from storage.");
    // A real HTTP denial from Google, not the mocked success body used by
    // the authorization cases above. The fake QA file ID has never existed.
    expect(errors).toHaveBeenCalledWith("[drive] stream failed:", expect.any(Number));
  } finally {
    errors.mockRestore();
  }
});
test("revoking actual conversation membership removes subsequent file access", async () => {
  const { error } = await admin.from("conversation_participants").delete()
    .eq("conversation_id", conversationId).eq("user_id", world.teamMember.userId);
  expect(error).toBeNull();
  state.stream.mockClear();
  expect((await getFile(world.teamMember.client)).status).toBe(404);
  expect(state.stream).not.toHaveBeenCalled();
});
test("soft-deleting the real parent message blocks the remaining participant", async () => {
  const { error } = await world.teamLeader.client.rpc("delete_message", { p_message_id: messageId });
  expect(error).toBeNull();
  state.stream.mockClear();
  expect((await getFile(world.teamLeader.client)).status).toBe(404);
  expect(state.stream).not.toHaveBeenCalled();
});
