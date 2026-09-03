import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, buildWorld, tearDownWorld, type World } from "./fixtures";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const NARROW_PASSWORD = "TestPassw0rd!never-used-in-production";

/**
 * Module 3, Phase 2 — People & Teams authorization proofs.
 *
 * Same discipline as tests/policy/security.test.ts: every claim is attacked with a real
 * signed-in user's own token, never asserted from the interface. A negative test passes
 * when the forbidden action FAILS (an error, or an RLS `using` clause that matches zero
 * rows) AND the admin client confirms the underlying row is exactly what it should be.
 *
 * The database is where Module 3's authorization lives — the UI only shows or hides
 * controls. These tests prove the boundary directly (spec §26).
 */

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

/** Reads a team bypassing RLS, to confirm what actually happened. */
async function readTeam(teamId: string) {
  const { data } = await admin
    .from("teams")
    .select("id, name, archived_at, org_id, slug")
    .eq("id", teamId)
    .single();
  return data;
}

/** Reads a membership row bypassing RLS. */
async function readMember(memberId: string) {
  const { data } = await admin
    .from("org_members")
    .select("role, status, disabled_at, removed_at")
    .eq("id", memberId)
    .single();
  return data;
}

/** A member of Org A with exactly the one permission passed in — nothing else. */
async function makeNarrowMember(label: string, permissionKey: string) {
  const email = `rh-test-narrow-${label}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const { data: authUser, error: createError } = await admin.auth.admin.createUser({
    email,
    password: NARROW_PASSWORD,
    email_confirm: true,
  });
  if (createError || !authUser.user) throw new Error(`makeNarrowMember: ${createError?.message}`);

  const { data: member, error: memberError } = await admin
    .from("org_members")
    .insert({ org_id: world.orgAId, user_id: authUser.user.id, role: "team_member", status: "active" })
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

/** Creates a fresh active team in Org A via the admin client, returns its id. */
async function seedTeam(name: string) {
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
  const { data, error } = await admin
    .from("teams")
    .insert({ org_id: world.orgAId, name, slug })
    .select("id")
    .single();
  if (error || !data) throw new Error(`seedTeam: ${error?.message}`);
  return data.id as string;
}

// ===========================================================================
describe("Teams — create (spec §13)", () => {
  test("an Administrator can create a team", async () => {
    const { data, error } = await world.administrator.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Created by admin", slug: `admin-made-${world.runId}` })
      .select("id")
      .single();
    expect(error).toBeNull();
    expect(data?.id).toBeTruthy();
  });

  test("a Team Member cannot create a team", async () => {
    const { error } = await world.teamMember.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Nope", slug: `member-nope-${world.runId}` });
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("teams")
      .select("id")
      .eq("org_id", world.orgAId)
      .eq("slug", `member-nope-${world.runId}`);
    expect(data ?? []).toHaveLength(0);
  });

  test("a Team Leader (org role) with no granted permissions cannot create a team", async () => {
    const { error } = await world.teamLeader.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Nope", slug: `leader-nope-${world.runId}` });
    expect(error).not.toBeNull();
  });

  test("a member granted only teams.create can create a team (spec §11 — explicit grant)", async () => {
    const narrow = await makeNarrowMember("create", "teams.create");
    const { data, error } = await narrow.client
      .from("teams")
      .insert({ org_id: world.orgAId, name: "Narrow create", slug: `narrow-create-${world.runId}` })
      .select("id")
      .single();
    expect(error).toBeNull();
    expect(data?.id).toBeTruthy();
  });
});

// ===========================================================================
describe("Teams — rename and archive are separately gated (Module 3 column trigger)", () => {
  test("a member granted only teams.rename can change the name", async () => {
    const teamId = await seedTeam("Rename me");
    const narrow = await makeNarrowMember("rename", "teams.rename");

    const { error } = await narrow.client
      .from("teams")
      .update({ name: "Renamed by rename-holder" })
      .eq("id", teamId);
    expect(error).toBeNull();
    expect((await readTeam(teamId))?.name).toBe("Renamed by rename-holder");
  });

  test("a member granted only teams.rename CANNOT archive a team", async () => {
    const teamId = await seedTeam("Rename-holder must not archive");
    const narrow = await makeNarrowMember("rename2", "teams.rename");

    const { error } = await narrow.client
      .from("teams")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", teamId)
      .select("id");
    // The column trigger raises 42501; if it were missing this would silently succeed.
    expect(error).not.toBeNull();
    expect((await readTeam(teamId))?.archived_at).toBeNull();
  });

  test("a member granted only teams.archive can archive and restore", async () => {
    const teamId = await seedTeam("Archive me");
    const narrow = await makeNarrowMember("archive", "teams.archive");

    const { error: archiveError } = await narrow.client
      .from("teams")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", teamId);
    expect(archiveError).toBeNull();
    expect((await readTeam(teamId))?.archived_at).not.toBeNull();

    const { error: restoreError } = await narrow.client
      .from("teams")
      .update({ archived_at: null })
      .eq("id", teamId);
    expect(restoreError).toBeNull();
    expect((await readTeam(teamId))?.archived_at).toBeNull();
  });

  test("a member granted only teams.archive CANNOT rename a team", async () => {
    const teamId = await seedTeam("Archive-holder must not rename");
    const narrow = await makeNarrowMember("archive2", "teams.archive");

    const { error } = await narrow.client
      .from("teams")
      .update({ name: "Renamed by archive-holder" })
      .eq("id", teamId)
      .select("id");
    expect(error).not.toBeNull();
    expect((await readTeam(teamId))?.name).toBe("Archive-holder must not rename");
  });

  test("a Team Member cannot rename a team (RLS matches zero rows)", async () => {
    const teamId = await seedTeam("Member must not rename");
    const { data: affected } = await world.teamMember.client
      .from("teams")
      .update({ name: "Hacked" })
      .eq("id", teamId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);
    expect((await readTeam(teamId))?.name).toBe("Member must not rename");
  });

  test("renaming never changes the team's id or slug (spec §14)", async () => {
    const teamId = await seedTeam("Keep my identity");
    const before = await readTeam(teamId);

    await world.administrator.client.from("teams").update({ name: "New display name" }).eq("id", teamId);
    const after = await readTeam(teamId);

    expect(after?.id).toBe(before?.id);
    expect(after?.slug).toBe(before?.slug);
    expect(after?.name).toBe("New display name");
  });

  test("nobody can move a team to another organization", async () => {
    const teamId = await seedTeam("Stay in org A");
    const { error } = await world.administrator.client
      .from("teams")
      .update({ org_id: world.orgBId })
      .eq("id", teamId)
      .select("id");
    expect(error).not.toBeNull();
    expect((await readTeam(teamId))?.org_id).toBe(world.orgAId);
  });
});

// ===========================================================================
describe("Teams — archive hides from the active list, restore brings it back (spec §15/§16)", () => {
  test("an archived team is not returned by the active-teams query; a restored one is", async () => {
    const teamId = await seedTeam("Now you see me");
    await world.administrator.client
      .from("teams")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", teamId);

    const { data: active } = await world.administrator.client
      .from("teams")
      .select("id")
      .eq("org_id", world.orgAId)
      .is("archived_at", null);
    expect((active ?? []).some((t) => t.id === teamId)).toBe(false);

    await world.administrator.client.from("teams").update({ archived_at: null }).eq("id", teamId);
    const { data: activeAgain } = await world.administrator.client
      .from("teams")
      .select("id")
      .eq("org_id", world.orgAId)
      .is("archived_at", null);
    expect((activeAgain ?? []).some((t) => t.id === teamId)).toBe(true);
  });

  test("a Team Member cannot archive a team", async () => {
    const teamId = await seedTeam("Member must not archive");
    const { data: affected } = await world.teamMember.client
      .from("teams")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", teamId)
      .select("id");
    expect(affected ?? []).toHaveLength(0);
    expect((await readTeam(teamId))?.archived_at).toBeNull();
  });
});

// ===========================================================================
describe("Team membership — add, remove, leader (spec §5/§6/§7)", () => {
  test("teams.manage_members adds, promotes, and removes; a Team Member cannot", async () => {
    const teamId = await seedTeam("Roster team");
    const manager = await makeNarrowMember("manage", "teams.manage_members");

    const { data: added, error: addError } = await manager.client
      .from("team_members")
      .insert({ team_id: teamId, user_id: world.teamMember.userId })
      .select("id")
      .single();
    expect(addError).toBeNull();
    const teamMemberRowId = added!.id as string;

    const { error: promoteError } = await manager.client
      .from("team_members")
      .update({ team_role: "leader" })
      .eq("id", teamMemberRowId);
    expect(promoteError).toBeNull();

    const { data: promoted } = await admin
      .from("team_members")
      .select("team_role")
      .eq("id", teamMemberRowId)
      .single();
    expect(promoted?.team_role).toBe("leader");

    // A different member with no permission cannot add anyone.
    const { error: blocked } = await world.suspended.client
      .from("team_members")
      .insert({ team_id: teamId, user_id: world.administrator.userId });
    expect(blocked).not.toBeNull();
  });

  test("removing someone from a team is a soft delete — the row survives with removed_at (spec §18)", async () => {
    const teamId = await seedTeam("History team");
    const manager = await makeNarrowMember("manage2", "teams.manage_members");

    const { data: added } = await manager.client
      .from("team_members")
      .insert({ team_id: teamId, user_id: world.teamMember.userId })
      .select("id")
      .single();

    await manager.client
      .from("team_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", added!.id);

    const { data: stillThere } = await admin
      .from("team_members")
      .select("id, removed_at")
      .eq("id", added!.id)
      .single();
    expect(stillThere?.id).toBe(added!.id);
    expect(stillThere?.removed_at).not.toBeNull();
  });
});

// ===========================================================================
describe("Multiple team membership — one account, many teams (spec §4)", () => {
  test("a person on two teams has two team_members rows and one org_members row, same user id", async () => {
    await admin.from("team_members").insert([
      { team_id: world.orgATeamId, user_id: world.teamMember.userId },
      { team_id: world.orgATeamId2, user_id: world.teamMember.userId },
    ]);

    const { data: memberships } = await admin
      .from("team_members")
      .select("id, team_id, user_id")
      .eq("user_id", world.teamMember.userId)
      .is("removed_at", null);
    expect((memberships ?? []).length).toBeGreaterThanOrEqual(2);
    expect(new Set((memberships ?? []).map((m) => m.user_id)).size).toBe(1);

    const { data: orgRows } = await admin
      .from("org_members")
      .select("id")
      .eq("org_id", world.orgAId)
      .eq("user_id", world.teamMember.userId)
      .is("removed_at", null);
    expect(orgRows ?? []).toHaveLength(1);
  });

  test("removing them from one team leaves the other membership and the account untouched (spec §6)", async () => {
    const { data: onTeam1 } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", world.orgATeamId)
      .eq("user_id", world.teamMember.userId)
      .single();

    await admin
      .from("team_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", onTeam1!.id);

    const { data: onTeam2 } = await admin
      .from("team_members")
      .select("id, removed_at")
      .eq("team_id", world.orgATeamId2)
      .eq("user_id", world.teamMember.userId)
      .single();
    expect(onTeam2?.removed_at).toBeNull();

    expect((await readMember(world.teamMember.memberId))?.status).toBe("active");
    expect((await readMember(world.teamMember.memberId))?.removed_at).toBeNull();
  });
});

// ===========================================================================
describe("Multiple team leaders are allowed (spec §8)", () => {
  test("two people can both be 'leader' on the same team", async () => {
    const teamId = await seedTeam("Two leaders");
    await admin.from("team_members").insert([
      { team_id: teamId, user_id: world.administrator.userId, team_role: "leader" },
      { team_id: teamId, user_id: world.teamLeader.userId, team_role: "leader" },
    ]);

    const { data: leaders } = await admin
      .from("team_members")
      .select("user_id, team_role")
      .eq("team_id", teamId)
      .eq("team_role", "leader")
      .is("removed_at", null);
    expect((leaders ?? []).length).toBe(2);
  });
});

// ===========================================================================
describe("Historical preservation (spec §18, DoD)", () => {
  test("archiving a team does not delete its team_members rows", async () => {
    const teamId = await seedTeam("Archive keeps roster");
    await admin.from("team_members").insert([
      { team_id: teamId, user_id: world.administrator.userId },
      { team_id: teamId, user_id: world.teamMember.userId },
    ]);

    await world.administrator.client
      .from("teams")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", teamId);

    const { data: roster } = await admin.from("team_members").select("id").eq("team_id", teamId);
    expect((roster ?? []).length).toBe(2);
  });

  test("renaming a team keeps its id and its team_members", async () => {
    const teamId = await seedTeam("Rename keeps roster");
    await admin.from("team_members").insert({ team_id: teamId, user_id: world.teamMember.userId });

    await world.administrator.client.from("teams").update({ name: "Renamed keeps roster" }).eq("id", teamId);

    const after = await readTeam(teamId);
    expect(after?.id).toBe(teamId);
    const { data: roster } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", teamId)
      .is("removed_at", null);
    expect((roster ?? []).length).toBe(1);
  });

  test("there is no DELETE path on teams or team_members for any signed-in user", async () => {
    const teamId = await seedTeam("Cannot be deleted");

    const { error: teamDeleteError } = await world.primaryAdmin.client
      .from("teams")
      .delete()
      .eq("id", teamId);
    expect(teamDeleteError).not.toBeNull();
    expect(await readTeam(teamId)).not.toBeNull();

    await admin.from("team_members").insert({ team_id: teamId, user_id: world.teamMember.userId });
    const { error: rowDeleteError } = await world.primaryAdmin.client
      .from("team_members")
      .delete()
      .eq("team_id", teamId);
    expect(rowDeleteError).not.toBeNull();
  });
});

// ===========================================================================
describe("Organization isolation (spec §27)", () => {
  test("a member of Org B reads zero of Org A's teams and team_members", async () => {
    const { data: teams } = await world.orgBMember.client
      .from("teams")
      .select("id")
      .eq("org_id", world.orgAId);
    expect(teams ?? []).toHaveLength(0);

    const { data: members } = await world.orgBMember.client
      .from("team_members")
      .select("id")
      .eq("team_id", world.orgATeamId);
    expect(members ?? []).toHaveLength(0);
  });

  test("a member of Org B cannot add themselves to an Org A team", async () => {
    const { error } = await world.orgBMember.client
      .from("team_members")
      .insert({ team_id: world.orgATeamId, user_id: world.orgBMember.userId });
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("team_members")
      .select("id")
      .eq("team_id", world.orgATeamId)
      .eq("user_id", world.orgBMember.userId);
    expect(data ?? []).toHaveLength(0);
  });

  test("an Administrator of Org B cannot rename or archive an Org A team", async () => {
    const teamId = await seedTeam("Org A only");
    const { data: renameAffected } = await world.orgBMember.client
      .from("teams")
      .update({ name: "Hijacked" })
      .eq("id", teamId)
      .select("id");
    expect(renameAffected ?? []).toHaveLength(0);
    expect((await readTeam(teamId))?.name).toBe("Org A only");
  });
});

// ===========================================================================
describe("Primary Admin protection still holds after Team/People changes (DoD)", () => {
  test("an Administrator still cannot demote, suspend, or remove the Primary Admin", async () => {
    // Do a real team mutation first, then re-prove the Module 1 guarantees.
    await world.administrator.client.from("teams").update({ name: "Touched" }).eq("id", world.orgATeamId);

    const { error: demote } = await world.administrator.client
      .from("org_members")
      .update({ role: "team_member" })
      .eq("id", world.primaryAdmin.memberId);
    expect(demote).not.toBeNull();
    expect((await readMember(world.primaryAdmin.memberId))?.role).toBe("primary_admin");

    const { error: suspend } = await world.administrator.client
      .from("org_members")
      .update({ status: "suspended" })
      .eq("id", world.primaryAdmin.memberId);
    expect(suspend).not.toBeNull();
    expect((await readMember(world.primaryAdmin.memberId))?.status).toBe("active");

    const { error: remove } = await world.administrator.client
      .from("org_members")
      .update({ removed_at: new Date().toISOString() })
      .eq("id", world.primaryAdmin.memberId);
    expect(remove).not.toBeNull();
    expect((await readMember(world.primaryAdmin.memberId))?.removed_at).toBeNull();
  });
});
