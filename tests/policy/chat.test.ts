import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";
import { totp } from "../totp";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const NARROW_PASSWORD = "TestPassw0rd!never-used-in-production";

/**
 * Module 4, Phase 2 — Chat & Conversations authorization proofs.
 *
 * Spec §43 is unusually direct about this: "Test directly with real authenticated user
 * tokens. Do not trust frontend filtering... Test the backend, not just the UI." Every
 * test below therefore attacks the database with a real signed-in user's own token, and
 * every negative test additionally re-reads the row with the admin client to confirm the
 * forbidden thing did not quietly happen anyway.
 *
 * Two rejection shapes appear throughout, and they mean different things:
 *   - an error, when a policy admitted the statement and a trigger refused it, or when
 *     a SECURITY DEFINER function raised 42501;
 *   - zero affected rows with no error, when an RLS `using` clause matched nothing.
 * Both are correct. Confusing them is how a hole hides, so each test asserts the shape
 * it actually expects.
 */

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Reads a message bypassing RLS, to confirm what actually happened. */
async function readMessage(messageId: string) {
  const { data } = await admin
    .from("messages")
    .select("id, body, conversation_id, sender_id, edited_at, deleted_at, deleted_by, kind")
    .eq("id", messageId)
    .maybeSingle();
  return data;
}

/** Creates a direct conversation between two users, bypassing RLS. */
async function seedDirectConversation(userIds: string[]) {
  const { data, error } = await admin
    .from("conversations")
    .insert({ org_id: world.orgAId, kind: "direct" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`seedDirectConversation: ${error?.message}`);
  const { error: partError } = await admin
    .from("conversation_participants")
    .insert(userIds.map((user_id) => ({ conversation_id: data.id, user_id })));
  if (partError) throw new Error(`seedDirectConversation participants: ${partError.message}`);
  return data.id as string;
}

/**
 * Finds or creates the one team conversation for a team, bypassing RLS.
 *
 * Find-first, because conversations_one_per_team (spec §28) means a second INSERT for a
 * team that already has one fails on a unique-index violation — correctly so. Several
 * tests in this file share world.orgATeamId across the fixture's whole lifetime, so this
 * has to be idempotent the same way team_conversation_id() is for a real caller.
 */
async function seedTeamConversation(teamId: string, orgId = world.orgAId) {
  const { data: existing } = await admin
    .from("conversations")
    .select("id")
    .eq("team_id", teamId)
    .eq("kind", "team")
    .maybeSingle();
  if (existing) return existing.id as string;

  const { data, error } = await admin
    .from("conversations")
    .insert({ org_id: orgId, kind: "team", team_id: teamId })
    .select("id")
    .single();
  if (error || !data) throw new Error(`seedTeamConversation: ${error?.message}`);
  return data.id as string;
}

async function seedMessage(conversationId: string, senderId: string, body = "hello") {
  const { data, error } = await admin
    .from("messages")
    .insert({ conversation_id: conversationId, sender_id: senderId, body })
    .select("id")
    .single();
  if (error || !data) throw new Error(`seedMessage: ${error?.message}`);
  return data.id as string;
}

/** A fresh, dedicated team — for tests that need an exact message count on its chat. */
async function makeTeam(label: string) {
  const { data, error } = await admin
    .from("teams")
    .insert({
      org_id: world.orgAId,
      name: `Chat test ${label}`,
      slug: `chat-test-${label}-${world.runId}-${Math.random().toString(36).slice(2, 6)}`,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeTeam: ${error?.message}`);
  return data.id as string;
}

/** Puts a user on a team. Returns the team_members row id so it can be removed later. */
async function joinTeam(userId: string, teamId: string) {
  const { data, error } = await admin
    .from("team_members")
    .upsert({ team_id: teamId, user_id: userId }, { onConflict: "team_id,user_id" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`joinTeam: ${error?.message}`);
  await admin.from("team_members").update({ removed_at: null }).eq("id", data.id);
  return data.id as string;
}

/** A member of Org A holding exactly the one permission passed in — nothing else. */
async function makeNarrowMember(
  label: string,
  permissionKey: string,
  role: "administrator" | "team_leader" | "team_member" = "team_member",
) {
  const email = `rh-test-narrow-${label}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const { data: authUser, error: createError } = await admin.auth.admin.createUser({
    email,
    password: NARROW_PASSWORD,
    email_confirm: true,
  });
  if (createError || !authUser.user) throw new Error(`makeNarrowMember: ${createError?.message}`);

  const { data: member, error: memberError } = await admin
    .from("org_members")
    .insert({ org_id: world.orgAId, user_id: authUser.user.id, role, status: "active" })
    .select("id")
    .single();
  if (memberError || !member) throw new Error(`makeNarrowMember row: ${memberError?.message}`);

  await admin
    .from("member_permissions")
    .insert({ org_member_id: member.id, permission_key: permissionKey, granted: true });

  const signIn = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: session, error: signInError } = await signIn.auth.signInWithPassword({
    email,
    password: NARROW_PASSWORD,
  });
  if (signInError || !session.session) throw new Error(`makeNarrowMember signin: ${signInError?.message}`);

  let accessToken = session.session.access_token;
  if (role === "administrator") {
    const { data: factor, error: enrollError } = await signIn.auth.mfa.enroll({ factorType: "totp" });
    if (enrollError || !factor) throw new Error("Could not enroll the disposable granted Admin's MFA factor.");
    const { error: verifyError } = await signIn.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
    if (verifyError) throw new Error(`Granted Admin MFA verification failed (${verifyError.code}).`);
    const { error: markError } = await signIn.rpc("mark_mfa_enrolled");
    if (markError) throw new Error(`Granted Admin MFA marker failed (${markError.code}).`);
    const { data: verified } = await signIn.auth.getSession();
    if (!verified.session) throw new Error("Granted Admin's verified session missing.");
    accessToken = verified.session.access_token;
  }

  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  return { userId: authUser.user.id, memberId: member.id, client };
}

// ===========================================================================
describe("Chat — a private conversation is private (spec §27, §43)", () => {
  test("a participant can read their own conversation and its messages", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await seedMessage(conv, world.teamLeader.userId, "visible to both");

    const { data: convs } = await world.teamMember.client
      .from("conversations")
      .select("id")
      .eq("id", conv);
    expect(convs ?? []).toHaveLength(1);

    const { data: msgs } = await world.teamMember.client
      .from("messages")
      .select("body")
      .eq("conversation_id", conv);
    expect(msgs ?? []).toHaveLength(1);
    expect(msgs?.[0]?.body).toBe("visible to both");
  });

  test("a colleague in the same organization who is NOT a participant reads zero rows", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await seedMessage(conv, world.teamLeader.userId, "not for the administrator");

    const { data: convs } = await world.administrator.client
      .from("conversations")
      .select("id")
      .eq("id", conv);
    expect(convs ?? []).toHaveLength(0);

    const { data: msgs } = await world.administrator.client
      .from("messages")
      .select("id, body")
      .eq("conversation_id", conv);
    expect(msgs ?? []).toHaveLength(0);
  });

  test("even the Primary Admin cannot read a private conversation they are not in", async () => {
    // Spec §44 gives the Primary Admin the power to DELETE any message, deliberately not
    // the power to read every private conversation. Those are different things.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await seedMessage(conv, world.teamMember.userId, "between two other people");

    const { data } = await world.primaryAdmin.client
      .from("messages")
      .select("id")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(0);
  });

  test("a non-participant cannot post into someone else's conversation", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);

    const { error } = await world.administrator.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.administrator.userId, body: "intruding" });
    expect(error).not.toBeNull();

    const { data } = await admin.from("messages").select("id").eq("body", "intruding");
    expect(data ?? []).toHaveLength(0);
  });

  test("an unauthenticated caller reads no conversations and no messages", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await seedMessage(conv, world.teamMember.userId, "anon must not see this");

    const { data: convs } = await anon.from("conversations").select("id");
    expect(convs ?? []).toHaveLength(0);

    const { data: msgs } = await anon.from("messages").select("id");
    expect(msgs ?? []).toHaveLength(0);
  });
});

// ===========================================================================
describe("Chat — opening a one-on-one conversation (spec §1, §31)", () => {
  test("two colleagues get a conversation, and asking twice returns the same one", async () => {
    const { data: first, error: firstError } = await world.teamMember.client.rpc(
      "open_direct_conversation",
      { p_other_user_id: world.teamLeader.userId },
    );
    expect(firstError).toBeNull();
    expect(first).toBeTruthy();

    const { data: second } = await world.teamMember.client.rpc("open_direct_conversation", {
      p_other_user_id: world.teamLeader.userId,
    });
    expect(second).toBe(first);

    // And from the other side — a second conversation between the same two people would
    // silently split their history in half.
    const { data: fromOtherSide } = await world.teamLeader.client.rpc("open_direct_conversation", {
      p_other_user_id: world.teamMember.userId,
    });
    expect(fromOtherSide).toBe(first);
  });

  test("you cannot open a conversation with yourself", async () => {
    const { error } = await world.teamMember.client.rpc("open_direct_conversation", {
      p_other_user_id: world.teamMember.userId,
    });
    expect(error).not.toBeNull();
  });

  test("you cannot open a conversation with someone in another organization", async () => {
    const { error } = await world.teamMember.client.rpc("open_direct_conversation", {
      p_other_user_id: world.orgBMember.userId,
    });
    expect(error).not.toBeNull();
  });

  test("a suspended account cannot open a conversation", async () => {
    const { error } = await world.suspended.client.rpc("open_direct_conversation", {
      p_other_user_id: world.teamMember.userId,
    });
    expect(error).not.toBeNull();
  });

  test("conversations cannot be created by a direct insert — only through the function", async () => {
    // The whole point of funnelling creation through open_direct_conversation() is that
    // there is one surface to attack. A direct INSERT grant would be a second door.
    const { error } = await world.administrator.client
      .from("conversations")
      .insert({ org_id: world.orgAId, kind: "direct" });
    expect(error).not.toBeNull();
  });

  test("a participant cannot be added to a conversation by a direct insert", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const { error } = await world.administrator.client
      .from("conversation_participants")
      .insert({ conversation_id: conv, user_id: world.administrator.userId });
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("conversation_participants")
      .select("user_id")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(2);
  });
});

// ===========================================================================
describe("Chat — team conversations (spec §28, §29, §30)", () => {
  test("a team has exactly one conversation, however many times it is asked for", async () => {
    await joinTeam(world.teamMember.userId, world.orgATeamId);

    const { data: first, error } = await world.teamMember.client.rpc("team_conversation_id", {
      p_team_id: world.orgATeamId,
    });
    expect(error).toBeNull();
    expect(first).toBeTruthy();

    const { data: second } = await world.teamMember.client.rpc("team_conversation_id", {
      p_team_id: world.orgATeamId,
    });
    expect(second).toBe(first);

    const { data: rows } = await admin
      .from("conversations")
      .select("id")
      .eq("team_id", world.orgATeamId);
    expect(rows ?? []).toHaveLength(1);
  });

  test("a team member reads the team conversation without any participant row", async () => {
    // Team access is computed live from team_members. If this test ever starts needing a
    // conversation_participants row to pass, spec §30 has been broken.
    await joinTeam(world.teamMember.userId, world.orgATeamId2);
    const conv = await seedTeamConversation(world.orgATeamId2);
    await seedMessage(conv, world.teamMember.userId, "team chatter");

    const { data: participants } = await admin
      .from("conversation_participants")
      .select("user_id")
      .eq("conversation_id", conv);
    expect(participants ?? []).toHaveLength(0);

    const { data } = await world.teamMember.client
      .from("messages")
      .select("body")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(1);
  });

  test("an org colleague who is not on the team reads zero rows", async () => {
    await joinTeam(world.teamMember.userId, world.orgATeamId);
    const conv = await seedTeamConversation(world.orgATeamId);
    await seedMessage(conv, world.teamMember.userId, "team only");

    const { data } = await world.administrator.client
      .from("messages")
      .select("id")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(0);
  });

  test("removing someone from a team revokes their chat access on the SAME token (spec §30)", async () => {
    // Dedicated teams, not the shared fixture teams — this test asserts an EXACT
    // message count, which the shared teams can no longer promise once other tests in
    // this file are also posting into their one-conversation-per-team chat.
    const teamA = await makeTeam("removed-from");
    const teamB = await makeTeam("stays-on");
    const rowId = await joinTeam(world.teamLeader.userId, teamA);
    await joinTeam(world.teamLeader.userId, teamB);
    const removedFrom = await seedTeamConversation(teamA);
    const stillOn = await seedTeamConversation(teamB);
    await seedMessage(removedFrom, world.teamLeader.userId, "before removal");
    await seedMessage(stillOn, world.teamLeader.userId, "other team");

    const { data: before } = await world.teamLeader.client
      .from("messages")
      .select("id")
      .eq("conversation_id", removedFrom);
    expect(before ?? []).toHaveLength(1);

    await admin
      .from("team_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", rowId);

    // Same client, same access token, no sign-out. Access is recomputed per read, so
    // there is no cached membership to expire and no session to revoke.
    const { data: after } = await world.teamLeader.client
      .from("messages")
      .select("id")
      .eq("conversation_id", removedFrom);
    expect(after ?? []).toHaveLength(0);

    // ...and their other team is untouched.
    const { data: other } = await world.teamLeader.client
      .from("messages")
      .select("id")
      .eq("conversation_id", stillOn);
    expect(other ?? []).toHaveLength(1);

    // The history itself survives — removal is not destruction (spec §30).
    const { data: preserved } = await admin
      .from("messages")
      .select("id")
      .eq("conversation_id", removedFrom);
    expect(preserved ?? []).toHaveLength(1);
  });

  test("a removed team member cannot post into that team's conversation either", async () => {
    const rowId = await joinTeam(world.teamMember.userId, world.orgATeamId);
    const conv = await seedTeamConversation(world.orgATeamId);
    await admin.from("team_members").update({ removed_at: new Date().toISOString() }).eq("id", rowId);

    const { error } = await world.teamMember.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.teamMember.userId, body: "still here?" });
    expect(error).not.toBeNull();
  });

  test("a suspended member loses team chat access even while still on the team", async () => {
    await joinTeam(world.suspended.userId, world.orgATeamId);
    const conv = await seedTeamConversation(world.orgATeamId);
    await seedMessage(conv, world.teamMember.userId, "not for a suspended account");

    const { data } = await world.suspended.client
      .from("messages")
      .select("id")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(0);
  });

  test("someone who is not on the team cannot open its conversation", async () => {
    const { error } = await world.administrator.client.rpc("team_conversation_id", {
      p_team_id: world.orgATeamId,
    });
    expect(error).not.toBeNull();
  });

  test("an archived team keeps its history but gets no new conversation (spec §29)", async () => {
    const { data: team } = await admin
      .from("teams")
      .insert({
        org_id: world.orgAId,
        name: "Archived chat team",
        slug: `archived-chat-${world.runId}-${Math.random().toString(36).slice(2, 6)}`,
      })
      .select("id")
      .single();
    const teamId = team!.id as string;

    await joinTeam(world.teamMember.userId, teamId);
    const conv = await seedTeamConversation(teamId);
    await seedMessage(conv, world.teamMember.userId, "said before archiving");
    await admin.from("teams").update({ archived_at: new Date().toISOString() }).eq("id", teamId);

    // History remains readable to a member — archiving retires a team, it does not
    // destroy the conversation.
    const { data } = await world.teamMember.client
      .from("messages")
      .select("body")
      .eq("conversation_id", conv);
    expect(data ?? []).toHaveLength(1);

    // But an archived team with no conversation never gets a fresh one opened.
    const { data: other } = await admin
      .from("teams")
      .insert({
        org_id: world.orgAId,
        name: "Archived and empty",
        slug: `archived-empty-${world.runId}-${Math.random().toString(36).slice(2, 6)}`,
        archived_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    await joinTeam(world.teamMember.userId, other!.id as string);

    const { error } = await world.teamMember.client.rpc("team_conversation_id", {
      p_team_id: other!.id,
    });
    expect(error).not.toBeNull();
  });
});

// ===========================================================================
describe("Chat — sending a message (spec §43)", () => {
  test("a participant can send as themselves", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const { data, error } = await world.teamMember.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.teamMember.userId, body: "hello there" })
      .select("id")
      .single();
    expect(error).toBeNull();
    expect(data?.id).toBeTruthy();
  });

  test("a participant cannot send a message signed as somebody else", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const { error } = await world.teamMember.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.teamLeader.userId, body: "forged sender" });
    expect(error).not.toBeNull();

    const { data } = await admin.from("messages").select("id").eq("body", "forged sender");
    expect(data ?? []).toHaveLength(0);
  });

  test("sending updates the conversation's ordering timestamp, and the client cannot set it", async () => {
    // Spec §25: ordering comes from the server, not the caller's clock.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await world.teamMember.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.teamMember.userId, body: "ordering" });

    const { data: row } = await admin
      .from("conversations")
      .select("last_message_at")
      .eq("id", conv)
      .single();
    expect(row?.last_message_at).toBeTruthy();

    const { error } = await world.teamMember.client
      .from("conversations")
      .update({ last_message_at: new Date(Date.now() + 86_400_000).toISOString() })
      .eq("id", conv);
    expect(error).not.toBeNull();
  });
});

// ===========================================================================
describe("Chat — editing a message (spec §20)", () => {
  test("the author can edit their own message", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "first draft");

    const { error } = await world.teamMember.client
      .from("messages")
      .update({ body: "corrected version" })
      .eq("id", messageId);
    expect(error).toBeNull();

    const row = await readMessage(messageId);
    expect(row?.body).toBe("corrected version");
    // Recorded by the trigger, deliberately never rendered (spec §20).
    expect(row?.edited_at).not.toBeNull();
  });

  test("another participant cannot edit someone else's message", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "mine, not yours");

    const { error } = await world.teamLeader.client
      .from("messages")
      .update({ body: "tampered" })
      .eq("id", messageId)
      .select("id");
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.body).toBe("mine, not yours");
  });

  test("a client cannot set edited_at itself", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "honest timestamps");

    const { error } = await world.teamMember.client
      .from("messages")
      .update({ edited_at: new Date(0).toISOString() })
      .eq("id", messageId)
      .select("id");
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.edited_at).toBeNull();
  });

  test("a message cannot be moved to a different conversation or re-signed", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const other = await seedDirectConversation([world.teamMember.userId, world.administrator.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "stays put");

    const { error: moveError } = await world.teamMember.client
      .from("messages")
      .update({ conversation_id: other })
      .eq("id", messageId)
      .select("id");
    expect(moveError).not.toBeNull();

    const { error: signError } = await world.teamMember.client
      .from("messages")
      .update({ sender_id: world.teamLeader.userId })
      .eq("id", messageId)
      .select("id");
    expect(signError).not.toBeNull();

    const row = await readMessage(messageId);
    expect(row?.conversation_id).toBe(conv);
    expect(row?.sender_id).toBe(world.teamMember.userId);
  });
});

// ===========================================================================
describe("Chat — deleting a message (spec §21, §22, §44)", () => {
  test("a raw direct UPDATE cannot set deleted_at — delete_message() is the only path", async () => {
    // PostgreSQL enforces messages_select_participant's "deleted_at is null" against the
    // row an UPDATE produces, independent of the UPDATE policy — confirmed directly with
    // a raw request carrying "Prefer: return=minimal", which failed identically. That is
    // real, intentional PostgreSQL behaviour (a table's SELECT policy also gates UPDATE,
    // so you cannot casually move a row somewhere you could no longer see it), and
    // deleting a message is exactly that transition on purpose. delete_message() exists
    // because of this, not despite it — see migration 20260907000600.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "raw update should fail");

    const { error } = await world.teamMember.client
      .from("messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", messageId);
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.deleted_at).toBeNull();
  });

  test("the author can delete their own message, and it disappears for everyone", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "regretted");

    const { error } = await world.teamMember.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).toBeNull();

    // Spec §21: gone completely — including for its own author. No tombstone.
    const { data: authorSees } = await world.teamMember.client
      .from("messages")
      .select("id")
      .eq("id", messageId);
    expect(authorSees ?? []).toHaveLength(0);

    const { data: otherSees } = await world.teamLeader.client
      .from("messages")
      .select("id")
      .eq("id", messageId);
    expect(otherSees ?? []).toHaveLength(0);

    // The row survives underneath so spec §22's audit record has something to point at.
    const row = await readMessage(messageId);
    expect(row?.id).toBe(messageId);
    expect(row?.deleted_by).toBe(world.teamMember.userId);
  });

  test("a participant cannot delete somebody else's message", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "not yours to delete");

    const { error } = await world.teamLeader.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.deleted_at).toBeNull();
  });

  test("the Primary Admin can delete another person's message (spec §22)", async () => {
    const conv = await seedDirectConversation([world.primaryAdmin.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "admin will remove this");

    const { error } = await world.primaryAdmin.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).toBeNull();

    const row = await readMessage(messageId);
    expect(row?.deleted_at).not.toBeNull();
    // The trigger records the actor, so the row and the audit record cannot disagree.
    expect(row?.deleted_by).toBe(world.primaryAdmin.userId);
  });

  test("an Administrator does NOT get message deletion by default", async () => {
    // Spec §22 gives this to the Primary Admin. An Administrator is powerful, not the
    // owner — and must be granted messages.delete_any explicitly to do this.
    const conv = await seedDirectConversation([world.administrator.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "administrator cannot remove this");

    const { error } = await world.administrator.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.deleted_at).toBeNull();
  });

  test("a member explicitly granted messages.delete_any can delete another's message", async () => {
    const moderator = await makeNarrowMember("deleteany", "messages.delete_any");
    const conv = await seedDirectConversation([moderator.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "granted moderator removes this");

    const { error } = await moderator.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).toBeNull();
    expect((await readMessage(messageId))?.deleted_at).not.toBeNull();
  });

  test("delete_message() rejects a message id from a conversation you cannot see", async () => {
    // The coarse participation gate that RLS would normally supply is re-implemented
    // explicitly inside delete_message() (via can_access_message), precisely because
    // this function's internal UPDATE bypasses RLS entirely. This proves that gate is
    // actually there, not merely assumed.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "not the administrator's business");

    const { error } = await world.administrator.client.rpc("delete_message", { p_message_id: messageId });
    expect(error).not.toBeNull();
    expect((await readMessage(messageId))?.deleted_at).toBeNull();
  });

  test("a deleted message cannot be undeleted or edited afterwards", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "gone");
    await admin.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", messageId);

    const { data: affected } = await world.teamMember.client
      .from("messages")
      .update({ deleted_at: null })
      .eq("id", messageId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);
    expect((await readMessage(messageId))?.deleted_at).not.toBeNull();
  });

  test("there is no hard-delete path on any chat table for any signed-in user", async () => {
    // Rule 4, restated for Module 4. Deleting a message is a timestamp; the row itself
    // is never destroyed, so history and the audit trail survive.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "cannot be destroyed");

    for (const client of [world.teamMember.client, world.primaryAdmin.client]) {
      const { error } = await client.from("messages").delete().eq("id", messageId);
      expect(error).not.toBeNull();
    }
    expect((await readMessage(messageId))?.id).toBe(messageId);
  });
});

// ===========================================================================
describe("Chat — reactions (spec §13)", () => {
  const THUMBS_UP = "\u{1F44D}";
  const HEART = "❤️";

  test("a participant can react, and react again with a different emoji", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "react to me");

    const { error } = await world.teamMember.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.teamMember.userId, emoji: THUMBS_UP });
    expect(error).toBeNull();

    const { error: second } = await world.teamMember.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.teamMember.userId, emoji: HEART });
    expect(second).toBeNull();
  });

  test("an emoji outside the approved set is rejected by the database, not just the UI", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "approved set only");

    const { error } = await world.teamMember.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.teamMember.userId, emoji: "\u{1F4A9}" });
    expect(error).not.toBeNull();
  });

  test("you cannot react as somebody else", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "whose reaction?");

    const { error } = await world.teamMember.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.teamLeader.userId, emoji: THUMBS_UP });
    expect(error).not.toBeNull();
  });

  test("a non-participant cannot react to a message in a conversation they cannot see", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "private");

    const { error } = await world.administrator.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.administrator.userId, emoji: THUMBS_UP });
    expect(error).not.toBeNull();
  });

  test("un-reacting is a timestamp, and cannot be a row delete", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "toggle me");
    await world.teamMember.client
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: world.teamMember.userId, emoji: THUMBS_UP });

    const { error: deleteError } = await world.teamMember.client
      .from("message_reactions")
      .delete()
      .eq("message_id", messageId);
    expect(deleteError).not.toBeNull();

    const { error: toggleError } = await world.teamMember.client
      .from("message_reactions")
      .update({ removed_at: new Date().toISOString() })
      .eq("message_id", messageId)
      .eq("user_id", world.teamMember.userId)
      .eq("emoji", THUMBS_UP);
    expect(toggleError).toBeNull();
  });
});

// ===========================================================================
describe("Chat — Read Aloud role and permission gate (spec §15, §16)", () => {
  test("the Primary Admin gets the text back", async () => {
    const conv = await seedDirectConversation([world.primaryAdmin.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "read this to me");

    const { data, error } = await world.primaryAdmin.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).toBeNull();
    expect(data).toBe("read this to me");
  });

  test("a member-level revoke cannot remove the Primary Admin's access", async () => {
    await admin.from("member_permissions").upsert({
      org_member_id: world.primaryAdmin.memberId,
      permission_key: "accessibility.read_aloud",
      granted: false,
    });
    const conv = await seedDirectConversation([world.primaryAdmin.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "primary role owns access");

    const { data, error } = await world.primaryAdmin.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).toBeNull();
    expect(data).toBe("primary role owns access");
    await admin
      .from("member_permissions")
      .delete()
      .eq("org_member_id", world.primaryAdmin.memberId)
      .eq("permission_key", "accessibility.read_aloud");
  });

  test("a Team Member calling the API directly is refused", async () => {
    // Spec §15: "The backend permission must also prevent unauthorized use." This is the
    // test that makes that sentence true rather than aspirational — the caller here has a
    // perfectly valid token and is a genuine participant.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "not for speech");

    const { data, error } = await world.teamMember.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("an Administrator is refused too", async () => {
    const conv = await seedDirectConversation([world.administrator.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "administrators do not get this");

    const { error } = await world.administrator.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).not.toBeNull();
  });

  test("an Administrator explicitly granted accessibility.read_aloud can use it", async () => {
    const granted = await makeNarrowMember(
      "readaloud",
      "accessibility.read_aloud",
      "administrator",
    );
    const conv = await seedDirectConversation([granted.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "granted may hear this");

    const { data, error } = await granted.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).toBeNull();
    expect(data).toBe("granted may hear this");
  });

  test("a Team Leader is refused even if a stale Read Aloud grant exists", async () => {
    const granted = await makeNarrowMember(
      "readaloud-leader",
      "accessibility.read_aloud",
      "team_leader",
    );
    const conv = await seedDirectConversation([granted.userId, world.teamMember.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "leaders still cannot hear this");

    const { data, error } = await granted.client.rpc("read_aloud_message", {
      p_message_id: messageId,
    });
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  test("holding the permission does not let you read a conversation you are not in", async () => {
    const granted = await makeNarrowMember(
      "readaloud2",
      "accessibility.read_aloud",
      "administrator",
    );
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamMember.userId, "still private");

    const { error } = await granted.client.rpc("read_aloud_message", { p_message_id: messageId });
    expect(error).not.toBeNull();
  });

  test("the capability never appears in a non-holder's permission list", async () => {
    // Spec §15: no disabled button, no greyed-out option, no unavailable setting. The
    // interface cannot render a control for a key it is never told about.
    const { data } = await world.teamMember.client.rpc("current_permissions", {
      p_org_id: world.orgAId,
    });
    const keys = (data ?? []) as unknown as string[];
    expect(keys).not.toContain("accessibility.read_aloud");
  });
});

// ===========================================================================
describe("Chat — delivery status is not a read receipt (spec §23)", () => {
  test("a recipient can record their own delivery", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "delivered to me");

    const { error } = await world.teamMember.client
      .from("message_deliveries")
      .insert({ message_id: messageId, user_id: world.teamMember.userId });
    expect(error).toBeNull();
  });

  test("nobody can record a delivery on somebody else's behalf", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "whose device?");

    const { error } = await world.teamMember.client
      .from("message_deliveries")
      .insert({ message_id: messageId, user_id: world.teamLeader.userId });
    expect(error).not.toBeNull();
  });

  test("the table carries no read or seen information at all", async () => {
    // Spec §23 rules out Read/Seen. Asserting the shape of the row keeps a future change
    // from quietly reintroducing it under a different name.
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    const messageId = await seedMessage(conv, world.teamLeader.userId, "shape check");
    await admin
      .from("message_deliveries")
      .insert({ message_id: messageId, user_id: world.teamMember.userId });

    const { data } = await admin
      .from("message_deliveries")
      .select("*")
      .eq("message_id", messageId)
      .single();
    expect(Object.keys(data ?? {}).sort()).toEqual(["delivered_at", "message_id", "user_id"]);
  });
});

// ===========================================================================
describe("Chat — organization isolation (spec §27, §43)", () => {
  test("a member of another organization reads zero conversations and zero messages", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);
    await seedMessage(conv, world.teamMember.userId, "org A only");

    const { data: convs } = await world.orgBMember.client.from("conversations").select("id");
    expect(convs ?? []).toHaveLength(0);

    const { data: msgs } = await world.orgBMember.client.from("messages").select("id");
    expect(msgs ?? []).toHaveLength(0);
  });

  test("a member of another organization cannot post into one of ours", async () => {
    const conv = await seedDirectConversation([world.teamMember.userId, world.teamLeader.userId]);

    const { error } = await world.orgBMember.client
      .from("messages")
      .insert({ conversation_id: conv, sender_id: world.orgBMember.userId, body: "cross-org" });
    expect(error).not.toBeNull();

    const { data } = await admin.from("messages").select("id").eq("body", "cross-org");
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of another organization cannot join one of our team conversations", async () => {
    const { error } = await world.orgBMember.client.rpc("team_conversation_id", {
      p_team_id: world.orgATeamId,
    });
    expect(error).not.toBeNull();
  });
});

// ===========================================================================
describe("Chat — Module 1 protections still hold afterwards (spec §44, §45)", () => {
  test("an Administrator still cannot demote, suspend, or remove the Primary Admin", async () => {
    const target = world.primaryAdmin.memberId;

    const { error: demote } = await world.administrator.client
      .from("org_members")
      .update({ role: "team_member" })
      .eq("id", target)
      .select("id");
    expect(demote).not.toBeNull();

    const { error: suspend } = await world.administrator.client
      .from("org_members")
      .update({ status: "suspended" })
      .eq("id", target)
      .select("id");
    expect(suspend).not.toBeNull();

    const { error: remove } = await world.administrator.client
      .from("org_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", target)
      .select("id");
    expect(remove).not.toBeNull();

    const { data } = await admin
      .from("org_members")
      .select("role, status, removed_at")
      .eq("id", target)
      .single();
    expect(data?.role).toBe("primary_admin");
    expect(data?.status).toBe("active");
    expect(data?.removed_at).toBeNull();
  });
});
