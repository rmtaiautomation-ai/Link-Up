import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

let world: World;
let meetingId = "";

beforeAll(async () => {
  world = await buildWorld();
  // Seed the private room with fixture-only service access, so a legitimate
  // creation regression cannot prevent the independent denial assertions.
  // The verified-host insert/RETURNING path is tested separately below.
  const { data: meeting, error: meetingError } = await admin.from("meetings").insert({
    org_id: world.orgAId, host_id: world.primaryAdmin.userId, title: "M12-QA private call",
    meeting_type: "call", status: "active", room_id: `m12-qa-${crypto.randomUUID()}`,
    starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3_600_000).toISOString(),
  }).select("id").single();
  if (meetingError || !meeting) throw new Error(`Could not create the isolated meeting fixture (${meetingError?.code ?? "missing row"}): ${meetingError?.message ?? "No row returned"}`);
  meetingId = meeting.id;
}, 120_000);

afterAll(async () => { if (world) await tearDownWorld(); }, 120_000);

describe("Module 12 direct database security boundaries", () => {
  test("an MFA-verified host can create and receive their own meeting row", async () => {
    const { data: member, error: membershipError } = await world.primaryAdmin.client.rpc("is_org_member", { p_org_id: world.orgAId });
    expect(membershipError).toBeNull();
    expect(member).toBe(true);
    const insertedId = crypto.randomUUID();
    const { error: plainInsertError } = await world.primaryAdmin.client.from("meetings").insert({
      id: insertedId, org_id: world.orgAId, host_id: world.primaryAdmin.userId,
      title: "M12-QA authorized plain insert", meeting_type: "call", status: "active",
      room_id: `m12-qa-${crypto.randomUUID()}`, starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(plainInsertError?.code ?? null, "Verified host insert without RETURNING").toBeNull();
    const { data: visible, error: readError } = await world.primaryAdmin.client.from("meetings")
      .select("id").eq("id", insertedId).single();
    expect(readError?.code ?? null).toBeNull();
    expect(visible?.id).toBe(insertedId);
    const { data, error } = await world.primaryAdmin.client.from("meetings").insert({
      org_id: world.orgAId, host_id: world.primaryAdmin.userId, title: "M12-QA authorized creation",
      meeting_type: "call", status: "active", room_id: `m12-qa-${crypto.randomUUID()}`,
      starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3_600_000).toISOString(),
    }).select("id").single();
    expect(error?.code ?? null, "Verified host insert/RETURNING must remain authorized").toBeNull();
    expect(data?.id).toBeTruthy();
  });
  test("a password-only Administrator session cannot bypass mandatory MFA through REST", async () => {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.auth.signInWithPassword({ email: world.administrator.email, password: "TestPassw0rd!never-used-in-production" });
    expect(error).toBeNull();
    const { data } = await client.from("organizations").select("id").eq("id", world.orgAId);
    expect(data ?? []).toHaveLength(0);
  });
  test("anonymous callers cannot enumerate active invitations", async () => {
    const { data: invitation, error: inviteError } = await admin.from("invitations").insert({
      org_id: world.orgAId, email: `rh-test-invite-${world.runId}@example.com`, token: crypto.randomUUID(),
      role: "team_member", created_by: world.primaryAdmin.userId,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    }).select("id").single();
    if (inviteError || !invitation) throw new Error(`Invitation fixture unavailable (${inviteError?.code ?? "unknown"}).`);
    // Read only the disposable row's ID; never record invitation tokens or real invitations.
    const { data } = await anon.from("invitations").select("id").eq("id", invitation.id);
    expect(data ?? []).toHaveLength(0);
  });
  test("an unrelated organization member cannot retrieve a private call room", async () => {
    const { data, error } = await world.teamMember.client.from("meetings").select("id").eq("id", meetingId);
    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(0);
  });
  test("a call signal cannot target a member of another organization", async () => {
    const { error } = await world.primaryAdmin.client.from("call_signals").insert({
      meeting_id: meetingId, caller_id: world.primaryAdmin.userId,
      callee_id: world.orgBMember.userId, status: "ringing",
    });
    expect(error).not.toBeNull();
  });
});
