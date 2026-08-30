"use client";

import { useState, useTransition } from "react";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/Button";
import { changeMemberRole, removeMember, setMemberStatus } from "@/lib/members/actions";
import { ROLE_LABELS, type OrgRole, type MemberStatus } from "@/lib/auth/roles";

/** Never offered as a target: control moves only through transfer_primary_admin(). */
const ASSIGNABLE_ROLES: OrgRole[] = ["administrator", "team_leader", "team_member"];

export type MemberRowData = {
  memberId: string;
  name: string | null;
  email: string;
  role: OrgRole;
  status: MemberStatus;
  removedAt: string | null;
};

export function MemberRow({
  member,
  canChangeRole,
  canSuspend,
  canRemove,
  isViewer,
}: {
  member: MemberRowData;
  canChangeRole: boolean;
  canSuspend: boolean;
  canRemove: boolean;
  isViewer: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState(member.role);

  // The Primary Admin row and the viewer's own row never show action controls here.
  // The database would refuse most of these anyway (protect_primary_admin, and no
  // self-removal path exists), but a control that always fails is not a kindness —
  // it is a dead end dressed up as a choice.
  const showActions = member.role !== "primary_admin" && !isViewer;

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "That action was not permitted.");
    });
  }

  return (
    <li className="flex flex-col gap-3 border-b border-border px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <span className="text-base font-medium">{member.name ?? member.email}</span>
        {member.name && <span className="text-base text-muted">{member.email}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {member.status !== "active" && (
          <span className="rounded-full border border-border-strong bg-surface-raised px-3 py-1 text-base text-muted">
            {member.status === "suspended" ? "Suspended" : "Invited"}
          </span>
        )}

        {canChangeRole && showActions ? (
          <div className="flex items-center gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as OrgRole)}
              disabled={pending}
              className="min-h-10 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-2 text-base"
              aria-label={`Role for ${member.name ?? member.email}`}
            >
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            {role !== member.role && (
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => run(() => changeMemberRole(member.memberId, role))}
              >
                Save
              </Button>
            )}
          </div>
        ) : (
          <RoleBadge role={member.role} />
        )}

        {canSuspend && showActions && (
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run(() =>
                setMemberStatus(member.memberId, member.status === "active" ? "suspended" : "active"),
              )
            }
          >
            {member.status === "active" ? "Suspend" : "Activate"}
          </Button>
        )}

        {canRemove && showActions && (
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => run(() => removeMember(member.memberId))}
          >
            Remove
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="w-full text-base text-danger sm:w-auto">
          {error}
        </p>
      )}
    </li>
  );
}
