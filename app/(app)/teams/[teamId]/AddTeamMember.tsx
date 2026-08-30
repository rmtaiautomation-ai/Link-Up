"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { addTeamMember } from "@/lib/members/team-actions";

/**
 * The parent gives this component a `key` derived from the candidate list (see
 * app/(app)/teams/[teamId]/page.tsx), so React remounts it fresh whenever that list
 * changes. Without that, this component's own `selected` state would keep pointing at
 * whoever was just added after a successful add — the server re-fetches a shorter
 * `candidates` array, but nothing here would ever notice.
 */
export function AddTeamMember({
  teamId,
  candidates,
}: {
  teamId: string;
  candidates: { userId: string; label: string }[];
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(candidates[0]?.userId ?? "");

  if (candidates.length === 0) {
    return <p className="text-base text-muted">Everyone in the organization is already on this team.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={pending}
          className="min-h-10 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-2 text-base"
          aria-label="Person to add to this team"
        >
          {candidates.map((c) => (
            <option key={c.userId} value={c.userId}>
              {c.label}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="secondary"
          disabled={pending || !selected}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await addTeamMember(teamId, selected);
              if (!result.ok) setError(result.error ?? "That was not permitted.");
            });
          }}
        >
          Add to team
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
