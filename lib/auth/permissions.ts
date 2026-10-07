import type { OrgRole } from "@/lib/auth/roles";

export const READ_ALOUD_PERMISSION = "accessibility.read_aloud";

type PermissionContext = {
  role: OrgRole;
  permissions: readonly string[];
};

/**
 * Primary Admin capabilities are role-owned. Other capabilities can be delegated
 * through the existing per-member permission system.
 */
export function hasPrimaryAdminOrPermission(
  membership: PermissionContext,
  permission: string,
): boolean {
  return membership.role === "primary_admin" || membership.permissions.includes(permission);
}

/**
 * Read Aloud is narrower than a generic delegated permission: it is available to the
 * Primary Admin automatically, or to an Administrator who has the explicit grant.
 * Team Leaders and Team Members stay ineligible even if a stale grant row exists.
 */
export function canUseReadAloud(membership: PermissionContext): boolean {
  return (
    membership.role === "primary_admin" ||
    (membership.role === "administrator" &&
      membership.permissions.includes(READ_ALOUD_PERMISSION))
  );
}
