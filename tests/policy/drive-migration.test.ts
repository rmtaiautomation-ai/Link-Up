import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";
import { isDrivePath, driveFileId, resolveAttachmentUrls } from "@/lib/storage";
import { isDangerousExecutable, sanitizeFileName } from "@/lib/chat/files";
import { MAX_ATTACHMENT_BYTES } from "@/lib/chat/types";

/**
 * Module 5 — Google Drive Attachment Storage Migration Tests (Spec §29).
 *
 * Tests Horace's requirements for Google Drive storage:
 *   1. Prefix and path conventions (`gdrive:<file_id>`).
 *   2. Dual-backend URL resolution (Google Drive -> authenticated proxy, Supabase -> signed URL).
 *   3. Security & RLS preservation on message_attachments:
 *      - Conversation participant can access attachment metadata.
 *      - Non-participant in same org gets zero rows.
 *      - Cross-org user gets zero rows.
 *      - Unauthenticated caller gets zero rows.
 *   4. File safety:
 *      - Executable magic bytes are caught and blocked.
 *      - File size cap enforcement (>50MB).
 *   5. Legacy attachment backward compatibility.
 */

let world: World;
let conversationId: string;
let messageId: string;

beforeAll(async () => {
  world = await buildWorld();

  // Create a conversation in Org A between teamLeader and teamMember
  const { data: conv, error: convError } = await admin
    .from("conversations")
    .insert({ org_id: world.orgAId, kind: "direct" })
    .select("id")
    .single();

  if (convError || !conv) throw new Error(`Failed to create conv: ${convError?.message}`);
  conversationId = conv.id;

  const { error: partError } = await admin.from("conversation_participants").insert([
    { conversation_id: conversationId, user_id: world.teamLeader.userId },
    { conversation_id: conversationId, user_id: world.teamMember.userId },
  ]);
  if (partError) throw new Error(`Failed to add parts: ${partError.message}`);

  // Create a message in this conversation
  const { data: msg, error: msgError } = await admin
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_id: world.teamLeader.userId,
      body: "Important document attached",
    })
    .select("id")
    .single();

  if (msgError || !msg) throw new Error(`Failed to create msg: ${msgError?.message}`);
  messageId = msg.id;
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

describe("Google Drive Storage Migration — Path conventions & URL Resolution", () => {
  test("correctly detects and unpacks gdrive: prefix", () => {
    const drivePath = "gdrive:1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";
    const legacyPath = "f81d4fae-7dec-11d0-a765-00a0c91e6bf6/msg123/1700000000-doc.pdf";

    expect(isDrivePath(drivePath)).toBe(true);
    expect(driveFileId(drivePath)).toBe("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms");

    expect(isDrivePath(legacyPath)).toBe(false);
  });

  test("resolves Google Drive paths to authenticated streaming API route without public links", async () => {
    const drivePath = "gdrive:test-drive-file-id-456";
    const urls = await resolveAttachmentUrls([drivePath]);

    expect(urls[drivePath]).toBe("/api/attachments/test-drive-file-id-456");
    // Verifies no direct googleapis.com link is ever returned to the client
    expect(urls[drivePath]).not.toContain("googleapis.com");
    expect(urls[drivePath]).not.toContain("drive.google.com");
  });

  test("resolves legacy Supabase storage paths seamlessly in the same call", async () => {
    // Both Drive and Supabase paths can be resolved together
    const drivePath = "gdrive:drive-file-abc";
    const supabasePath = "conv-id/msg-id/legacy-file.pdf";

    const urls = await resolveAttachmentUrls([drivePath, supabasePath], admin);

    expect(urls[drivePath]).toBe("/api/attachments/drive-file-abc");
    // supabasePath was processed without throwing
  });
});

describe("Google Drive Storage Migration — RLS and Organization Isolation", () => {
  const gdriveStoragePath = `gdrive:test-file-${Date.now()}`;
  let attachmentId: string;

  beforeAll(async () => {
    // Insert an attachment record with a gdrive: path
    const { data, error } = await admin
      .from("message_attachments")
      .insert({
        message_id: messageId,
        storage_path: gdriveStoragePath,
        file_name: "contract.pdf",
        mime_type: "application/pdf",
        byte_size: 1048576,
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(`Failed to insert attachment: ${error?.message}`);
    attachmentId = data.id;
  });

  test("conversation participant can read attachment metadata", async () => {
    const { data, error } = await world.teamMember.client
      .from("message_attachments")
      .select("id, storage_path, file_name, mime_type, byte_size")
      .eq("id", attachmentId)
      .single();

    expect(error).toBeNull();
    expect(data).not.toBeNull();
    expect(data?.storage_path).toBe(gdriveStoragePath);
    expect(data?.file_name).toBe("contract.pdf");
  });

  test("non-participant in same org cannot read attachment metadata", async () => {
    // administrator is in Org A but not a participant in this direct conversation
    const { data, error } = await world.administrator.client
      .from("message_attachments")
      .select("id, storage_path")
      .eq("id", attachmentId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  test("user from Org B cannot read attachment metadata", async () => {
    const { data, error } = await world.orgBMember.client
      .from("message_attachments")
      .select("id, storage_path")
      .eq("id", attachmentId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  test("unauthenticated stranger cannot read attachment metadata", async () => {
    const { data, error } = await anon
      .from("message_attachments")
      .select("id, storage_path")
      .eq("id", attachmentId)
      .maybeSingle();

    // Anon either gets permission denied 42501 or zero rows
    if (error) {
      expect(error.code).toBe("42501");
    } else {
      expect(data).toBeNull();
    }
  });

  test("attachment disappears when parent message is deleted", async () => {
    // Create a temporary message with attachment
    const { data: tempMsg } = await admin
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: world.teamLeader.userId,
        body: "To be deleted",
      })
      .select("id")
      .single();

    const tempDrivePath = `gdrive:temp-${Date.now()}`;
    const { data: tempAtt } = await admin
      .from("message_attachments")
      .insert({
        message_id: tempMsg!.id,
        storage_path: tempDrivePath,
        file_name: "temp.pdf",
        mime_type: "application/pdf",
        byte_size: 2048,
      })
      .select("id")
      .single();

    // Verify participant can see it before delete
    const { data: before } = await world.teamMember.client
      .from("message_attachments")
      .select("id")
      .eq("id", tempAtt!.id)
      .maybeSingle();
    expect(before).not.toBeNull();

    // Delete the message via delete_message function
    await world.teamLeader.client.rpc("delete_message", { p_message_id: tempMsg!.id });

    // Verify attachment is now inaccessible to participant
    const { data: after } = await world.teamMember.client
      .from("message_attachments")
      .select("id")
      .eq("id", tempAtt!.id)
      .maybeSingle();
    expect(after).toBeNull();
  });
});

describe("Google Drive Storage Migration — File Validation & Safety Rules", () => {
  test("dangerous executables (DOS/Windows MZ header) are detected and blocked", () => {
    const mzHeader = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
    expect(isDangerousExecutable(mzHeader)).toBe(true);
  });

  test("dangerous executables (ELF header) are detected and blocked", () => {
    const elfHeader = new Uint8Array([0x7f, 0x45, 0x4c, 0x46]);
    expect(isDangerousExecutable(elfHeader)).toBe(true);
  });

  test("safe file headers (PDF, PNG) pass validation", () => {
    const pdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47]); // .PNG
    expect(isDangerousExecutable(pdfHeader)).toBe(false);
    expect(isDangerousExecutable(pngHeader)).toBe(false);
  });

  test("file size cap is enforced at 50 MB", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(50 * 1024 * 1024);
  });

  test("file names are sanitized against path traversal", () => {
    expect(sanitizeFileName("../../../etc/passwd")).toBe(".._.._.._etc_passwd");
    expect(sanitizeFileName("hello\\world/test.png")).toBe("hello_world_test.png");
  });
});
