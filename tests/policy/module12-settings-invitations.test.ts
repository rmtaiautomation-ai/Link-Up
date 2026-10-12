import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { admin, buildWorld, tearDownWorld, type World } from "./fixtures";

let world: World;
const PASSWORD = "TestPassw0rd!never-used-in-production";
beforeAll(async () => { world = await buildWorld(); }, 120_000);
afterAll(async () => { if (world) await tearDownWorld(); }, 120_000);

async function recipient() {
  const email = `rh-test-invited-${crypto.randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error || !data.user) throw new Error(`QA recipient unavailable (${error?.code ?? "missing user"}).`);
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInError) throw new Error(`QA recipient sign-in failed (${signInError.code}).`);
  return { email, userId: data.user.id, client };
}

async function invitation(email: string, overrides: Record<string, unknown> = {}) {
  const token = crypto.randomUUID();
  const { data, error } = await world.primaryAdmin.client.from("invitations").insert({
    org_id: world.orgAId, email, token, role: "team_member", team_id: world.orgATeamId,
    created_by: world.primaryAdmin.userId, expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    ...overrides,
  }).select("id").single();
  if (error || !data) throw new Error(`QA invitation unavailable (${error?.code ?? "missing row"}).`);
  return { id: data.id, token };
}

async function expectUnconsumed(id: string) {
  const { data, error } = await world.primaryAdmin.client.from("invitations").select("accepted_at").eq("id", id).single();
  expect(error).toBeNull();
  expect(data?.accepted_at).toBeNull();
}

describe("Module 12 restored settings and invitation boundaries", () => {
  test("preferences persist for the owner and stay private across organizations", async () => {
    const { error } = await world.teamMember.client.from("user_preferences").upsert({
      user_id: world.teamMember.userId, theme: "dark", notify_messages: false,
    });
    expect(error).toBeNull();
    const { data, error: readError } = await world.teamMember.client.from("user_preferences")
      .select("theme, notify_messages").eq("user_id", world.teamMember.userId).single();
    expect(readError).toBeNull();
    expect(data).toEqual({ theme: "dark", notify_messages: false });
    const { data: foreign, error: foreignError } = await world.orgBMember.client.from("user_preferences")
      .select("user_id").eq("user_id", world.teamMember.userId);
    expect(foreignError).toBeNull();
    expect(foreign).toEqual([]);
  });

  test("integration status is organization-scoped and ordinary members cannot change it", async () => {
    const provider = "module12_qa_status_only"; // No external service is contacted.
    const { error } = await world.primaryAdmin.client.from("org_integrations")
      .upsert({ org_id: world.orgAId, provider, is_connected: false });
    expect(error).toBeNull();
    await world.teamMember.client.from("org_integrations").update({ is_connected: true })
      .eq("org_id", world.orgAId).eq("provider", provider);
    const { data: current, error: readError } = await world.primaryAdmin.client.from("org_integrations")
      .select("is_connected").eq("org_id", world.orgAId).eq("provider", provider).single();
    expect(readError).toBeNull();
    expect(current?.is_connected).toBe(false);
    const { data: foreign, error: foreignError } = await world.orgBMember.client.from("org_integrations")
      .select("org_id").eq("org_id", world.orgAId);
    expect(foreignError).toBeNull();
    expect(foreign).toEqual([]);
  });

  test("verified recipient accepts atomically once with membership, team and audit event", async () => {
    const invited = await recipient();
    const inv = await invitation(invited.email);
    const { data: visible, error: visibilityError } = await invited.client.from("invitations").select("id").eq("id", inv.id);
    expect(visibilityError).toBeNull();
    expect(visible).toHaveLength(1);
    const { error } = await invited.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error).toBeNull();
    const { data: members } = await admin.from("org_members").select("role, status")
      .eq("org_id", world.orgAId).eq("user_id", invited.userId);
    expect(members).toEqual([{ role: "team_member", status: "active" }]);
    const { data: teams } = await admin.from("team_members").select("team_role")
      .eq("team_id", world.orgATeamId).eq("user_id", invited.userId).is("removed_at", null);
    expect(teams).toEqual([{ team_role: "member" }]);
    const { data: consumed } = await admin.from("invitations").select("accepted_at").eq("id", inv.id).single();
    expect(consumed?.accepted_at).toBeTruthy();
    const { data: audit } = await admin.from("audit_log").select("id")
      .eq("org_id", world.orgAId).eq("actor_user_id", invited.userId)
      .eq("action", "invitation.accepted").eq("target_id", inv.id);
    expect(audit).toHaveLength(1);
    const { error: replayError } = await invited.client.rpc("accept_invitation", { p_token: inv.token });
    expect(replayError?.code).toBe("42501");
  });

  test("a different verified email cannot consume an invitation", async () => {
    const invited = await recipient();
    const inv = await invitation(invited.email);
    const { error } = await world.teamMember.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error?.code).toBe("42501");
    await expectUnconsumed(inv.id);
  });

  test.each(["expired", "revoked"])("%s invitation cannot be consumed", async (state) => {
    const inv = await invitation(world.teamMember.email, state === "expired"
      ? { expires_at: new Date(Date.now() - 60_000).toISOString() }
      : { revoked_at: new Date().toISOString() });
    const { error } = await world.teamMember.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error?.code).toBe("42501");
    await expectUnconsumed(inv.id);
  });

  test("invitation cannot grant the protected Primary Admin role", async () => {
    const inv = await invitation(world.teamMember.email, { role: "primary_admin" });
    const { error } = await world.teamMember.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error?.code).toBe("42501");
    await expectUnconsumed(inv.id);
  });

  test("invitation cannot assign a team from another organization", async () => {
    const { data: team, error: teamError } = await admin.from("teams")
      .insert({ org_id: world.orgBId, name: "M12-QA foreign invitation team", slug: `rh-test-invite-${world.runId}` })
      .select("id").single();
    expect(teamError).toBeNull();
    const inv = await invitation(world.teamMember.email, { team_id: team!.id });
    const { error } = await world.teamMember.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error?.code).toBe("42501");
    await expectUnconsumed(inv.id);
  });

  test("invitation cannot restore a suspended membership", async () => {
    const inv = await invitation(world.suspended.email);
    const { error } = await world.suspended.client.rpc("accept_invitation", { p_token: inv.token });
    expect(error?.code).toBe("42501");
    await expectUnconsumed(inv.id);
    const { data: member } = await admin.from("org_members").select("status").eq("id", world.suspended.memberId).single();
    expect(member?.status).toBe("suspended");
  });
});
