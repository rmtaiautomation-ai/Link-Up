import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const NARROW_PASSWORD = "TestPassw0rd!never-used-in-production";

/** A member with exactly the one permission passed in — nothing else. */
async function makeNarrowMember(orgId: string, label: string, permissionKey: string) {
  const email = `rh-test-narrow-${label}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const { data: authUser, error: createError } = await admin.auth.admin.createUser({
    email,
    password: NARROW_PASSWORD,
    email_confirm: true,
  });
  if (createError || !authUser.user) throw new Error(`makeNarrowMember: ${createError?.message}`);

  const { data: member, error: memberError } = await admin
    .from("org_members")
    .insert({ org_id: orgId, user_id: authUser.user.id, role: "team_member", status: "active" })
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

  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${session.session.access_token}` } },
  });

  return { userId: authUser.user.id, memberId: member.id, client };
}

/**
 * Phase 3 — security proofs.
 *
 * Every test here attacks the API directly with a real user's own token. Nothing is
 * proven through the interface: hiding a button is not a permission check.
 *
 * A negative test passes when the forbidden action FAILS and the underlying record is
 * unchanged. An error alone is not proof — the state is always re-read with the admin
 * client afterwards.
 */

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

/** Reads a membership row bypassing RLS, to confirm what actually happened. */
async function readMember(memberId: string) {
  const { data } = await admin
    .from("org_members")
    .select("role, status, disabled_at, removed_at")
    .eq("id", memberId)
    .single();
  return data;
}

// ---------------------------------------------------------------------------
describe("unauthenticated access", () => {
  test("an anonymous caller reads no organizations", async () => {
    const { data, error } = await anon.from("organizations").select("id, name");
    expect(error ?? data).toBeTruthy();
    expect(data ?? []).toHaveLength(0);
  });

  test("an anonymous caller reads no memberships", async () => {
    const { data } = await anon.from("org_members").select("id");
    expect(data ?? []).toHaveLength(0);
  });

  test("app_config never exposes the Primary Admin address", async () => {
    const { data } = await anon.from("app_config").select("key, value");
    expect(data ?? []).toHaveLength(0);
  });

  test("an anonymous caller cannot write an audit entry", async () => {
    const { error } = await anon.rpc("log_audit", {
      p_org_id: world.orgAId,
      p_action: "forged.by.anon",
    });
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("audit_log")
      .select("id")
      .eq("org_id", world.orgAId)
      .eq("action", "forged.by.anon");
    expect(data ?? []).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe("cross-organization isolation", () => {
  test("a member of Org B reads zero rows of Org A", async () => {
    const { data } = await world.orgBMember.client
      .from("org_members")
      .select("id, role")
      .eq("org_id", world.orgAId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B cannot see Org A's teams", async () => {
    const { data } = await world.orgBMember.client
      .from("teams")
      .select("id, name")
      .eq("org_id", world.orgAId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B cannot see Org A's organization row", async () => {
    const { data } = await world.orgBMember.client
      .from("organizations")
      .select("id, name")
      .eq("id", world.orgAId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org A cannot write into Org B", async () => {
    const { error } = await world.administrator.client
      .from("teams")
      .insert({ org_id: world.orgBId, name: "Injected", slug: `injected-${world.runId}` });
    expect(error).not.toBeNull();

    const { data } = await admin.from("teams").select("id").eq("org_id", world.orgBId);
    expect(data ?? []).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe("Primary Admin protection", () => {
  test("an Administrator cannot demote the Primary Admin", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .update({ role: "team_member" })
      .eq("id", world.primaryAdmin.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after?.role).toBe("primary_admin");
  });

  test("an Administrator cannot suspend the Primary Admin", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .update({ status: "suspended" })
      .eq("id", world.primaryAdmin.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after?.status).toBe("active");
  });

  test("an Administrator cannot disable the Primary Admin", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .update({ disabled_at: new Date().toISOString() })
      .eq("id", world.primaryAdmin.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after?.disabled_at).toBeNull();
  });

  test("an Administrator cannot remove the Primary Admin", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", world.primaryAdmin.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after?.removed_at).toBeNull();
  });

  test("an Administrator cannot delete the Primary Admin row", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .delete()
      .eq("id", world.primaryAdmin.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after).not.toBeNull();
    expect(after?.role).toBe("primary_admin");
  });

  test("an Administrator cannot promote themselves to Primary Admin", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .update({ role: "primary_admin" })
      .eq("id", world.administrator.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.administrator.memberId);
    expect(after?.role).toBe("administrator");
  });

  test("an Administrator cannot transfer the Primary Admin role to themselves", async () => {
    const { error } = await world.administrator.client.rpc("transfer_primary_admin", {
      p_target_user_id: world.administrator.userId,
    });
    expect(error).not.toBeNull();

    const after = await readMember(world.primaryAdmin.memberId);
    expect(after?.role).toBe("primary_admin");
  });
});

// ---------------------------------------------------------------------------
describe("role separation", () => {
  test("a Team Member cannot invite anyone", async () => {
    const { error } = await world.teamMember.client
      .from("org_members")
      .insert({ org_id: world.orgAId, user_id: world.teamMember.userId, role: "team_member" });
    expect(error).not.toBeNull();
  });

  test("a Team Member cannot change another member's role", async () => {
    // An UPDATE blocked by an RLS USING clause matches zero rows rather than raising:
    // PostgREST reports success with nothing changed. So the proof is the affected-row
    // count and the unchanged record, not the presence of an error.
    const { data: affected } = await world.teamMember.client
      .from("org_members")
      .update({ role: "administrator" })
      .eq("id", world.teamLeader.memberId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);

    const after = await readMember(world.teamLeader.memberId);
    expect(after?.role).toBe("team_leader");
  });

  test("a Team Member cannot create a team", async () => {
    const { error } = await world.teamMember.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Nope", slug: `nope-${world.runId}` });
    expect(error).not.toBeNull();
  });

  test("a Team Leader has no permissions beyond what is specifically granted", async () => {
    const { data } = await world.teamLeader.client.rpc("current_permissions", {
      p_org_id: world.orgAId,
    });
    expect(data ?? []).toHaveLength(0);
  });

  test("an Administrator cannot change organization settings by default", async () => {
    const { data: affected } = await world.administrator.client
      .from("organizations")
      .update({ name: "Renamed by an administrator" })
      .eq("id", world.orgAId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);

    const { data } = await admin
      .from("organizations")
      .select("name")
      .eq("id", world.orgAId)
      .single();
    expect(data?.name).toBe(`RH_TEST_A_${world.runId}`);
  });
});

// ---------------------------------------------------------------------------
describe("account state", () => {
  test("a suspended member reads nothing, despite holding a valid session", async () => {
    const { data } = await world.suspended.client.from("org_members").select("id, role");
    expect(data ?? []).toHaveLength(0);
  });

  test("a suspended member cannot act on their former organization", async () => {
    const { error } = await world.suspended.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Ghost", slug: `ghost-${world.runId}` });
    expect(error).not.toBeNull();
  });

  test("a suspended member's records survive intact", async () => {
    const after = await readMember(world.suspended.memberId);
    expect(after).not.toBeNull();
    expect(after?.status).toBe("suspended");

    const { data: profile } = await admin
      .from("profiles")
      .select("id, email")
      .eq("id", world.suspended.userId)
      .single();
    expect(profile?.id).toBe(world.suspended.userId);
  });
});

// ---------------------------------------------------------------------------
describe("no hard deletes", () => {
  test("an Administrator cannot delete a team", async () => {
    const { error } = await world.administrator.client
      .from("teams")
      .delete()
      .eq("id", world.orgATeamId);
    expect(error).not.toBeNull();

    const { data } = await admin.from("teams").select("id").eq("id", world.orgATeamId).single();
    expect(data?.id).toBe(world.orgATeamId);
  });

  test("an Administrator cannot delete an ordinary member", async () => {
    const { error } = await world.administrator.client
      .from("org_members")
      .delete()
      .eq("id", world.teamMember.memberId);
    expect(error).not.toBeNull();

    const after = await readMember(world.teamMember.memberId);
    expect(after).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe("hidden capability", () => {
  test("Read Aloud is absent from a non-holder's permission list", async () => {
    const { data } = await world.administrator.client.rpc("current_permissions", {
      p_org_id: world.orgAId,
    });
    expect(data ?? []).not.toContain("accessibility.read_aloud");
  });

  test("Read Aloud is not discoverable in the permissions catalog", async () => {
    const { data } = await world.administrator.client.from("permissions").select("key");
    const keys = (data ?? []).map((r: { key: string }) => r.key);
    expect(keys).not.toContain("accessibility.read_aloud");
  });

  test("Read Aloud is not discoverable through role defaults", async () => {
    const { data } = await world.administrator.client
      .from("role_permissions")
      .select("role, permission_key");
    const keys = (data ?? []).map((r: { permission_key: string }) => r.permission_key);
    expect(keys).not.toContain("accessibility.read_aloud");
  });

  test("has_permission answers false for a non-holder", async () => {
    const { data } = await world.administrator.client.rpc("has_permission", {
      p_org_id: world.orgAId,
      p_key: "accessibility.read_aloud",
    });
    expect(data).toBe(false);
  });

  test("the Primary Admin does hold Read Aloud", async () => {
    const { data } = await world.primaryAdmin.client.rpc("has_permission", {
      p_org_id: world.orgAId,
      p_key: "accessibility.read_aloud",
    });
    expect(data).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe("audit log integrity", () => {
  test("a member cannot insert directly into the audit log", async () => {
    const { error } = await world.administrator.client
      .from("audit_log")
      .insert({ org_id: world.orgAId, action: "forged.direct.insert" });
    expect(error).not.toBeNull();
  });

  test("a member cannot log against an organization they do not belong to", async () => {
    const { error } = await world.administrator.client.rpc("log_audit", {
      p_org_id: world.orgBId,
      p_action: "forged.cross.org",
    });
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("audit_log")
      .select("id")
      .eq("org_id", world.orgBId)
      .eq("action", "forged.cross.org");
    expect(data ?? []).toHaveLength(0);
  });

  test("a Team Member cannot read the audit log", async () => {
    const { data } = await world.teamMember.client.from("audit_log").select("id");
    expect(data ?? []).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Definition of Done — "A user can belong to more than one team." The schema's unique
// constraint on team_members is (team_id, user_id), not user_id alone, so nothing stops
// a second membership. Proven directly here rather than assumed from the schema shape.
describe("multi-team membership", () => {
  test("a member can hold two team memberships in the same organization", async () => {
    const { error: e1 } = await admin
      .from("team_members")
      .insert({ team_id: world.orgATeamId, user_id: world.teamMember.userId });
    const { error: e2 } = await admin
      .from("team_members")
      .insert({ team_id: world.orgATeamId2, user_id: world.teamMember.userId });
    expect(e1).toBeNull();
    expect(e2).toBeNull();

    const { data } = await admin
      .from("team_members")
      .select("team_id")
      .eq("user_id", world.teamMember.userId);
    expect(data).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// Found while building on top of this surface, not while writing it: the org_members
// UPDATE and INSERT policies check whether the caller holds ANY ONE of the relevant
// permissions, not which permission the specific column change actually needs. Both
// were proven exploitable against the live database before the fix in migration 09
// (enforce_member_column_permissions). These tests hold that fix in place.
describe("column-level member permissions", () => {
  test("holding only members.suspend does not also unlock changing role", async () => {
    const narrow = await makeNarrowMember(world.orgAId, "suspend", "members.suspend");

    const { data: affected } = await narrow.client
      .from("org_members")
      .update({ role: "administrator" })
      .eq("id", world.teamMember.memberId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);

    const after = await readMember(world.teamMember.memberId);
    expect(after?.role).toBe("team_member");

    // The permission it DOES hold still works — this is a scoping fix, not a lockout.
    const { error: suspendError } = await narrow.client
      .from("org_members")
      .update({ status: "suspended" })
      .eq("id", world.teamMember.memberId);
    expect(suspendError).toBeNull();
    await admin.from("org_members").update({ status: "active" }).eq("id", world.teamMember.memberId);

    await admin.from("member_permissions").delete().eq("org_member_id", narrow.memberId);
    await admin.from("org_members").delete().eq("id", narrow.memberId);
    await admin.auth.admin.deleteUser(narrow.userId);
  });

  test("holding only members.remove does not also unlock changing status", async () => {
    const narrow = await makeNarrowMember(world.orgAId, "remove", "members.remove");

    const { data: affected } = await narrow.client
      .from("org_members")
      .update({ status: "suspended" })
      .eq("id", world.teamMember.memberId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);

    const after = await readMember(world.teamMember.memberId);
    expect(after?.status).toBe("active");

    await admin.from("member_permissions").delete().eq("org_member_id", narrow.memberId);
    await admin.from("org_members").delete().eq("id", narrow.memberId);
    await admin.auth.admin.deleteUser(narrow.userId);
  });

  test("holding only members.invite cannot mint a new Administrator", async () => {
    const narrow = await makeNarrowMember(world.orgAId, "invite", "members.invite");

    const { data: victim } = await admin.auth.admin.createUser({
      email: `rh-test-narrow-target-${world.runId}@example.com`,
      password: NARROW_PASSWORD,
      email_confirm: true,
    });

    const { error } = await narrow.client
      .from("org_members")
      .insert({ org_id: world.orgAId, user_id: victim.user!.id, role: "administrator", status: "active" });
    expect(error).not.toBeNull();

    const { data: rows } = await admin
      .from("org_members")
      .select("id")
      .eq("org_id", world.orgAId)
      .eq("user_id", victim.user!.id);
    expect(rows ?? []).toHaveLength(0);

    // The permission it DOES hold still works: inviting as a plain Team Member succeeds.
    const { error: plainInviteError } = await narrow.client
      .from("org_members")
      .insert({ org_id: world.orgAId, user_id: victim.user!.id, role: "team_member", status: "invited" });
    expect(plainInviteError).toBeNull();

    await admin.from("org_members").delete().eq("org_id", world.orgAId).eq("user_id", victim.user!.id);
    await admin.auth.admin.deleteUser(victim.user!.id);
    await admin.from("member_permissions").delete().eq("org_member_id", narrow.memberId);
    await admin.from("org_members").delete().eq("id", narrow.memberId);
    await admin.auth.admin.deleteUser(narrow.userId);
  });

  test("org_id, user_id, and joined_at cannot be changed on an existing row", async () => {
    const { data: otherOrg } = await admin
      .from("organizations")
      .select("id")
      .neq("id", world.orgAId)
      .limit(1)
      .single();

    const { error } = await world.administrator.client
      .from("org_members")
      .update({ org_id: otherOrg!.id })
      .eq("id", world.teamMember.memberId);
    expect(error).not.toBeNull();

    const { data: after } = await admin
      .from("org_members")
      .select("org_id")
      .eq("id", world.teamMember.memberId)
      .single();
    expect(after?.org_id).toBe(world.orgAId);
  });
});

// ---------------------------------------------------------------------------
// Found while building the Module 2 preview: shares_active_org() requires BOTH parties
// to be active, which correctly hides a suspended colleague from ordinary peer
// visibility but also blinds an Administrator managing that exact person — their
// org_members row was visible, their name and email were not. Migration 10
// (can_manage_member) adds a second, narrower path: visible to someone holding an
// administrative members.* permission over that org, regardless of the target's status.
// Purely additive, so it must not open anything beyond that.
describe("member visibility for management", () => {
  test("an Administrator can see a suspended colleague's profile", async () => {
    const { data } = await world.administrator.client
      .from("profiles")
      .select("id, email")
      .eq("id", world.suspended.userId)
      .maybeSingle();
    expect(data?.id).toBe(world.suspended.userId);
  });

  test("a Team Member with no members.* permission still cannot see a suspended colleague's profile", async () => {
    const { data } = await world.teamMember.client
      .from("profiles")
      .select("id")
      .eq("id", world.suspended.userId)
      .maybeSingle();
    expect(data).toBeNull();
  });

  test("holding members.* permission in one org grants no visibility into another org's suspended member", async () => {
    // orgBMember holds administrator in Org B, not Org A. The widened rule is scoped to
    // a shared org_id, same as shares_active_org — this proves that join did its job.
    const { data } = await world.orgBMember.client
      .from("profiles")
      .select("id")
      .eq("id", world.suspended.userId)
      .maybeSingle();
    expect(data).toBeNull();
  });
});
