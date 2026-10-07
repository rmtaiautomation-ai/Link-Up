"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { createTeam, restoreTeam } from "@/lib/teams/actions";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export type TeamSummary = {
  id: string;
  name: string;
  memberCount: number;
  leaders: string[];
};

/**
 * The interactive part of the Teams area: a name filter (spec §21), the "create team"
 * form for anyone holding teams.create (spec §13), the active team list, and an archived
 * section with Restore for anyone holding teams.archive (spec §16).
 *
 * Every button here is a convenience — the database is what actually decides. A denied
 * action comes back as an error string and is shown inline.
 */
export function TeamsManager({
  activeTeams,
  archivedTeams,
  canCreate,
  canArchive,
}: {
  activeTeams: TeamSummary[];
  archivedTeams: { id: string; name: string }[];
  canCreate: boolean;
  canArchive: boolean;
}) {
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [pending, startTransition] = useTransition();

  const term = query.trim().toLowerCase();
  const shown = term
    ? activeTeams.filter((t) => t.name.toLowerCase().includes(term))
    : activeTeams;

  return (
    <div className="flex flex-col gap-6">
      {canCreate && (
        <form
          className="flex flex-col gap-3 rounded-[var(--radius-panel)] border-[3px] border-border bg-surface p-5 shadow-[var(--shadow-card)]"
          onSubmit={(e) => {
            e.preventDefault();
            setCreateError(null);
            startTransition(async () => {
              const result = await createTeam(newName);
              if (result.ok) setNewName("");
              else setCreateError(result.error ?? "That was not permitted.");
            });
          }}
        >
          <h2 className="text-lg font-semibold tracking-tight">Create a team</h2>
          <Field
            label="Team name"
            name="team-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={pending}
            maxLength={80}
          />
          <Button type="submit" variant="secondary" disabled={pending || newName.trim().length === 0}>
            Create team
          </Button>
          {createError && (
            <p role="alert" className="text-base text-danger">
              {createError}
            </p>
          )}
        </form>
      )}

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search teams by name"
        aria-label="Search teams"
        // Chrome writes a caret-color onto text inputs after mount, which the server
        // cannot predict — same as the Module 2 search placeholder note.
        suppressHydrationWarning
        className="min-h-12 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-4 text-base text-text placeholder:text-muted"
      />

      {shown.length === 0 ? (
        <p className="text-base text-muted">
          {term ? "No team matches that search." : "No active teams yet."}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map((team) => (
            <li
              key={team.id}
              className="group flex items-start gap-3 rounded-[var(--radius-panel)] border-[3px] border-border bg-surface p-5 shadow-[var(--shadow-card)] hover:border-border-strong"
            >
              <Link
                href={`/teams/${team.id}`}
                className="flex min-h-11 min-w-0 flex-1 flex-col gap-1"
              >
                <span className="text-lg font-medium break-words">{team.name}</span>
                <span className="text-base text-muted">
                  {team.memberCount} {team.memberCount === 1 ? "member" : "members"} · Active
                </span>
                <span className="text-base text-muted break-words">
                  {team.leaders.length === 0
                    ? "No leader assigned"
                    : `Led by ${team.leaders.join(", ")}`}
                </span>
              </Link>
              <ReadAloudButton
                textToRead={`${team.name}. ${team.memberCount} ${team.memberCount === 1 ? "member" : "members"}. Active. ${team.leaders.length === 0 ? "No leader assigned." : `Led by ${team.leaders.join(", ")}.`}`}
              />
            </li>
          ))}
        </ul>
      )}

      {archivedTeams.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="inline-flex min-h-11 items-center gap-2 self-start text-base font-medium text-accent hover:underline"
          >
            {showArchived ? "Hide" : "Show"} archived teams ({archivedTeams.length})
          </button>

          {showArchived && (
            <ul className="overflow-hidden rounded-[var(--radius-panel)] border-[3px] border-border bg-surface shadow-[var(--shadow-card)]">
              {archivedTeams.map((team) => (
                <li
                  key={team.id}
                  className="flex flex-col gap-2 border-b border-border px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-base font-medium break-words">
                    {team.name} <span className="text-muted">· Archived</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <ReadAloudButton textToRead={`${team.name}. Archived team.`} />
                    {canArchive && (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={pending}
                        onClick={() => {
                          setRowError(null);
                          startTransition(async () => {
                            const result = await restoreTeam(team.id);
                            if (!result.ok) setRowError(result.error ?? "That was not permitted.");
                          });
                        }}
                      >
                        Restore
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {rowError && (
            <p role="alert" className="text-base text-danger">
              {rowError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
