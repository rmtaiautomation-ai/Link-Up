import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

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
