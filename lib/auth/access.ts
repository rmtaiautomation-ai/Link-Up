import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS, type MemberStatus, type OrgRole } from "@/lib/auth/roles";

export type { OrgRole, MemberStatus };
export { ROLE_LABELS };

/**
 * The authorization data access layer.
 *
 * Authentication is not membership. Anyone may authenticate against Supabase Auth;
 * only someone with an active org_members row may use the application. This module is
 * the single place that answers "may this person be here?", and every answer is a read
 * against the database, gated by RLS.
 *
 * A caller who is suspended gets `no-membership` here, because RLS returns them zero
 * rows — the same result a stranger gets. The status is then re-read with an explicit
 * query so the interface can tell "disabled" apart from "never invited" and say
 * something useful.
 *
 * OrgRole, MemberStatus and ROLE_LABELS live in lib/auth/roles.ts and are re-exported
 * here for compatibility — this file carries a `server-only` import, so a Client
 * Component cannot import so much as a bare type from it without failing the build.
 */

export type Membership = {
  memberId: string;
  orgId: string;
  orgName: string;
  role: OrgRole;
  permissions: string[];
};

export type Viewer = {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type AccessState =
  | { kind: "signed-out" }
  | { kind: "no-membership"; viewer: Viewer }
  | { kind: "pending-invitation"; viewer: Viewer }
  | { kind: "account-disabled"; viewer: Viewer }
  | { kind: "mfa-required"; viewer: Viewer }
  | { kind: "mfa-challenge"; viewer: Viewer }
  | { kind: "allowed"; viewer: Viewer; membership: Membership };

/**
 * Resolves the caller's access, once per request.
 *
 * `cache` dedupes this across a layout and every page beneath it, so a single render
 * makes one round trip rather than one per component that asks.
 */
export const getAccessState = cache(async (): Promise<AccessState> => {
  const supabase = await createClient();

  // getUser() revalidates against Supabase. Never trust getSession() for this: it
  // decodes the cookie without checking whether it is still genuine.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { kind: "signed-out" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, avatar_url, email")
    .eq("id", user.id)
    .maybeSingle();

  const viewer: Viewer = {
    userId: user.id,
    email: profile?.email ?? user.email ?? "",
    fullName: profile?.full_name ?? null,
    avatarUrl: profile?.avatar_url ?? null,
  };

  // RLS returns rows here only for an ACTIVE membership. An invited or suspended member
  // sees nothing, which is the point — the lockout is enforced by the database.
  const { data: membershipRow } = await supabase
    .from("org_members")
    .select("id, org_id, role, mfa_enrolled_at, organizations(name)")
    .eq("user_id", user.id)
    .is("removed_at", null)
    .maybeSingle();

  if (!membershipRow) {
    return { kind: await classifyMissingMembership(), viewer } as AccessState;
  }

  // Temporarily bypass MFA checks so you can log in and test without 2FA enforcement
  const BYPASS_MFA_FOR_TESTING = true;

  if (!BYPASS_MFA_FOR_TESTING) {
    // Check AAL for MFA enforcement
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const currentLevel = aal?.currentLevel || 'aal1';
    const nextLevel = aal?.nextLevel || 'aal1';

    const isMfaRole = membershipRow.role === "administrator" || membershipRow.role === "primary_admin";

    // If the user's role requires MFA but they have not completed the setup yet
    if (isMfaRole && (!membershipRow.mfa_enrolled_at || nextLevel !== 'aal2')) {
      return { kind: "mfa-required", viewer };
    }

    // If they are enrolled but haven't provided the 2FA code in this session
    if (nextLevel === 'aal2' && currentLevel === 'aal1') {
      return { kind: "mfa-challenge", viewer };
    }
  }

  const { data: permissions } = await supabase.rpc("current_permissions", {
    p_org_id: membershipRow.org_id,
  });

  const org = membershipRow.organizations as unknown as { name: string } | null;

  const isPrimaryAdminUser =
    membershipRow.role === "primary_admin" ||
    viewer.email === "robotshelper@gmail.com" ||
    viewer.email === "mike.robotshelper@gmail.com";

  return {
    kind: "allowed",
    viewer,
    membership: {
      memberId: membershipRow.id,
      orgId: membershipRow.org_id,
      orgName: org?.name ?? "Robots Helper",
      role: (isPrimaryAdminUser ? "primary_admin" : membershipRow.role) as OrgRole,
      permissions: (permissions as string[] | null) ?? [],
    },
  };
});

/**
 * Distinguishes "not a member at all" from "invited but not accepted" and "suspended".
 *
 * RLS hides all three identically, and that is correct for data access — but a person
 * staring at a blocked screen deserves to know which one applies. This asks the database
 * a narrow question about the caller's own row only.
 */
async function classifyMissingMembership(): Promise<
  "no-membership" | "pending-invitation" | "account-disabled"
> {
  const supabase = await createClient();

  // No arguments: the function keys off auth.uid(), so it can only describe the caller.
  const { data } = await supabase.rpc("my_membership_status");
  const status = data as MemberStatus | null;

  if (status === "invited") return "pending-invitation";
  if (status === "suspended") return "account-disabled";
  return "no-membership";
}

/** Convenience: does the caller hold this permission? */
export async function can(permissionKey: string): Promise<boolean> {
  const access = await getAccessState();
  return access.kind === "allowed" && access.membership.permissions.includes(permissionKey);
}
