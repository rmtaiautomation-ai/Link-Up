"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { archiveTeam, renameTeam, restoreTeam } from "@/lib/teams/actions";

/**
 * Rename + archive/restore for one team (spec §14–§16). Shown only for the permission the
 * caller actually holds; the database enforces it regardless (the teams column-permission
 * trigger — rename needs teams.rename, archive needs teams.archive, independently).
 */
export function TeamAdminControls({
  teamId,
  teamName,
  isArchived,
  canRename,
  canArchive,
}: {
  teamId: string;
  teamName: string;
  isArchived: boolean;
  canRename: boolean;
  canArchive: boolean;
}) {
  const [name, setName] = useState(teamName);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canRename && !canArchive) return null;

  return (
    <section className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
      <h2 className="text-lg font-semibold tracking-tight">Team settings</h2>

      {canRename && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const result = await renameTeam(teamId, name);
              if (!result.ok) setError(result.error ?? "That rename was not permitted.");
            });
          }}
        >
          <Field
            label="Team name"
            name="rename-team"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={pending}
            maxLength={80}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={pending || name.trim().length === 0 || name.trim() === teamName}
          >
            Save name
          </Button>
        </form>
      )}

      {canArchive && (
        <div className="flex flex-col gap-2">
          <p className="text-base text-muted">
            {isArchived
              ? "This team is archived — it is hidden from the active list but its history is kept."
              : "Archiving hides the team from the active list. Members and history are kept, and it can be restored."}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = isArchived ? await restoreTeam(teamId) : await archiveTeam(teamId);
                if (!result.ok) setError(result.error ?? "That was not permitted.");
              });
            }}
          >
            {isArchived ? "Restore team" : "Archive team"}
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
