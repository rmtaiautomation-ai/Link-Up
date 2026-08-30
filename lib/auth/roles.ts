/**
 * Role and status vocabulary shared by server and client code.
 *
 * Split out from lib/auth/access.ts specifically because that file imports
 * "server-only" — importing anything from it, even a bare type, poisons a Client
 * Component's build. This file has no such import and is safe on either side.
 */

export type OrgRole = "primary_admin" | "administrator" | "team_leader" | "team_member";
export type MemberStatus = "active" | "invited" | "suspended";

/** Human-readable role names for the interface. Roles are data; labels are presentation. */
export const ROLE_LABELS: Record<OrgRole, string> = {
  primary_admin: "Primary Admin",
  administrator: "Administrator",
  team_leader: "Team Leader",
  team_member: "Team Member",
};
