import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Teams" };

/**
 * Module 2 preview — not part of Module 1. See the note in app/(app)/members/page.tsx.
 *
 * Read-only for now: creating, renaming, and archiving teams are real permissions
 * already in the catalog (teams.create/rename/archive) but this preview only proves the
 * read side — every row here is exactly what RLS returns for the viewer's organization.
 */
export default async function TeamsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const supabase = await createClient();

  const { data: teams, error } = await supabase
    .from("teams")
    .select("id, name, team_members(count)")
    .eq("org_id", access.membership.orgId)
    .is("archived_at", null)
    .order("name");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
        <p className="text-lg text-muted">{access.membership.orgName}</p>
      </header>

      {error && (
        <p role="alert" className="text-base text-danger">
          Could not load teams: {error.message}
        </p>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {teams?.map((team) => {
          const count = (team.team_members as unknown as { count: number }[])[0]?.count ?? 0;
          return (
            <li
              key={team.id}
              className="rounded-[var(--radius-panel)] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
            >
              <span className="text-lg font-medium">{team.name}</span>
              <p className="mt-1 text-base text-muted">
                {count} {count === 1 ? "member" : "members"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
