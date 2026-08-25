import { ROLE_LABELS, type OrgRole } from "@/lib/auth/access";

/**
 * Roles are data; this is only their presentation.
 *
 * The Primary Admin is the sole role given a distinct treatment, because it is the one
 * role with powers nobody else can override. Every other role reads the same — a badge
 * hierarchy would imply a pecking order the permission model does not have.
 */
export function RoleBadge({ role }: { role: OrgRole }) {
  const isPrimary = role === "primary_admin";

  return (
    <span
      className={
        "inline-flex items-center rounded-full px-3 py-1 text-base font-medium " +
        (isPrimary
          ? "bg-accent text-accent-fg"
          : "border border-border-strong bg-surface-raised text-muted")
      }
    >
      {ROLE_LABELS[role]}
    </span>
  );
}
