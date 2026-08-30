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
      <div className="flex flex-col gap-1">
        <span className="text-base font-medium">{member.name ?? member.email}</span>
        {member.name && <span className="text-base text-muted">{member.email}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canManage ? (
          <>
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
          </>
        ) : (
          <span className="rounded-full border border-border-strong bg-surface-raised px-3 py-1 text-base text-muted">
            {member.teamRole === "leader" ? "Leader" : "Member"}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="w-full text-base text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
