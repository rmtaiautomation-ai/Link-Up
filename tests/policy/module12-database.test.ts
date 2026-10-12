import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../totp";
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
  test("a password-only host can create and receive their own meeting row", async () => {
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
    expect(plainInsertError?.code ?? null, "Authenticated host insert without RETURNING").toBeNull();
    const { data: visible, error: readError } = await world.primaryAdmin.client.from("meetings")
      .select("id").eq("id", insertedId).single();
    expect(readError?.code ?? null).toBeNull();
    expect(visible?.id).toBe(insertedId);
    const { data, error } = await world.primaryAdmin.client.from("meetings").insert({
      org_id: world.orgAId, host_id: world.primaryAdmin.userId, title: "M12-QA authorized creation",
      meeting_type: "call", status: "active", room_id: `m12-qa-${crypto.randomUUID()}`,
      starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3_600_000).toISOString(),
    }).select("id").single();
    expect(error?.code ?? null, "Authenticated host insert/RETURNING must remain authorized").toBeNull();
    expect(data?.id).toBeTruthy();
  });
  test("a password-only Administrator session can access its organization through REST", async () => {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.auth.signInWithPassword({ email: world.administrator.email, password: "TestPassw0rd!never-used-in-production" });
    expect(error).toBeNull();
    const { data } = await client.from("organizations").select("id").eq("id", world.orgAId);
    expect(data).toEqual([{ id: world.orgAId }]);
    const { data: foreign } = await client.from("organizations").select("id").eq("id", world.orgBId);
    expect(foreign ?? []).toHaveLength(0);
  });
  test("a previously enrolled Administrator can use a fresh password-only session", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const email = `rh-test-m12-previous-mfa-${world.runId}@example.com`;
    const password = "TestPassw0rd!never-used-in-production";
    const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    expect(createError).toBeNull();
    if (!created.user) throw new Error("Disposable previously enrolled account unavailable.");
    const enrolled = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: signInError } = await enrolled.auth.signInWithPassword({ email, password });
    expect(signInError).toBeNull();
    const { data: factor, error: enrollError } = await enrolled.auth.mfa.enroll({ factorType: "totp" });
    expect(enrollError).toBeNull();
    if (!factor) throw new Error("Disposable factor unavailable.");
    const { error: verifyError } = await enrolled.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
    expect(verifyError).toBeNull();
    const { error: memberError } = await admin.from("org_members").insert({
      org_id: world.orgAId, user_id: created.user.id, role: "administrator", status: "active",
      mfa_enrolled_at: new Date().toISOString(),
    });
    expect(memberError).toBeNull();
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    const { data: assurance } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    expect(assurance?.currentLevel).toBe("aal1");
    expect(assurance?.nextLevel).toBe("aal2");
    const { data, error: readError } = await client.from("organizations").select("id").eq("id", world.orgAId);
    expect(readError).toBeNull();
    expect(data).toEqual([{ id: world.orgAId }]);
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
