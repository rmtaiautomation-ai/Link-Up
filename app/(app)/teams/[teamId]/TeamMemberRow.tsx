"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { removeTeamMember, setTeamMemberRole } from "@/lib/members/team-actions";

export type TeamMemberData = {
  teamMemberId: string;
  name: string | null;
  email: string;
  teamRole: "leader" | "member";
};

export function TeamMemberRow({
  member,
  teamId,
  canManage,
}: {
  member: TeamMemberData;
  teamId: string;
  canManage: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "That action was not permitted.");
    });
  }

  return (
    <li className="flex flex-col gap-2 border-b border-border px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-base font-medium break-words">
          {member.name ?? member.email}
          {member.teamRole === "leader" && (
            <span className="rounded-full border border-border-strong bg-surface-raised px-2.5 py-0.5 text-base font-normal text-muted">
              Leader
            </span>
          )}
        </span>
        {member.name && <span className="text-base break-all text-muted">{member.email}</span>}
      </div>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run(() =>
                setTeamMemberRole(
                  member.teamMemberId,
                  teamId,
                  member.teamRole === "leader" ? "member" : "leader",
                ),
              )
            }
          >
            {member.teamRole === "leader" ? "Make member" : "Make leader"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => run(() => removeTeamMember(member.teamMemberId, teamId))}
          >
            Remove from team
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="w-full text-base text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
