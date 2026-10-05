"use client";

import { useState, useTransition } from "react";
import { PersonAvatar } from "@/components/PersonAvatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/Button";
import { changeMemberRole, removeMember, setMemberStatus } from "@/lib/members/actions";
import { ROLE_LABELS, type OrgRole, type MemberStatus } from "@/lib/auth/roles";
import { PermissionModal } from "./PermissionModal";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

/** Never offered as a target: control moves only through transfer_primary_admin(). */
const ASSIGNABLE_ROLES: OrgRole[] = ["administrator", "team_leader", "team_member"];

const STATUS_LABELS: Record<MemberStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  invited: "Invited",
};

export type PersonRowData = {
  memberId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  role: OrgRole;
  status: MemberStatus;
  teams: string[];
};

export function PersonRow({
  person,
  canChangeRole,
  canSuspend,
  canRemove,
  isViewer,
}: {
  person: PersonRowData;
  canChangeRole: boolean;
  canSuspend: boolean;
  canRemove: boolean;
  isViewer: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState(person.role);
  const [showPermissions, setShowPermissions] = useState(false);

  // The Primary Admin row and the viewer's own row never show action controls: the
  // database refuses most of them anyway (protect_primary_admin, no self-removal path),
  // and a control that always fails is a dead end dressed up as a choice.
  const showActions = person.role !== "primary_admin" && !isViewer;

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "That action was not permitted.");
    });
  }

  return (
    <li className="group flex flex-col gap-3 border-b border-border px-5 py-4 last:border-b-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <PersonAvatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-base font-medium break-words">{person.name ?? person.email}</span>
            {person.name && <span className="text-base break-all text-muted">{person.email}</span>}
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {person.teams.length === 0 ? (
                <span className="text-base text-muted">No teams</span>
              ) : (
                person.teams.map((team) => (
                  <span
                    key={team}
                    className="rounded-full border border-border-strong bg-surface-raised px-3 py-1 text-base break-words"
                  >
                    {team}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={
              "rounded-full px-3 py-1 text-base " +
              (person.status === "active"
                ? "border border-border-strong bg-surface-raised text-muted"
                : "border border-border-strong bg-surface-raised text-text")
            }
          >
            {STATUS_LABELS[person.status]}
          </span>

          <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center">
            <ReadAloudButton 
              textToRead={`${person.name ?? person.email}. Role: ${ROLE_LABELS[person.role]}. Teams: ${person.teams.length > 0 ? person.teams.join(', ') : 'none'}. Status: ${STATUS_LABELS[person.status]}.`} 
              size={36} 
            />
          </div>

          {canChangeRole && showActions ? (
            <div className="flex items-center gap-2">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as OrgRole)}
                disabled={pending}
                className="min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-2 text-base"
                aria-label={`Role for ${person.name ?? person.email}`}
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              {role !== person.role && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => run(() => changeMemberRole(person.memberId, role))}
                >
                  Save
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => setShowPermissions(true)}
              >
                Permissions
              </Button>
            </div>
          ) : (
            <RoleBadge role={person.role} />
          )}

          {canSuspend && showActions && (
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() =>
                run(() =>
                  setMemberStatus(person.memberId, person.status === "active" ? "suspended" : "active"),
                )
              }
            >
              {person.status === "active" ? "Suspend" : "Activate"}
            </Button>
          )}

          {canRemove && showActions && (
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => run(() => removeMember(person.memberId))}
            >
              Remove
            </Button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}

      {showPermissions && (
        <PermissionModal
          isOpen={showPermissions}
          onClose={() => setShowPermissions(false)}
          memberId={person.memberId}
          memberName={person.name ?? person.email}
        />
      )}
    </li>
  );
}
