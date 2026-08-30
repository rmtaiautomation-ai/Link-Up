import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Teams" };

/**
 * Module 2 preview — not part of Module 1. See the note in app/(app)/members/page.tsx.
 *
 * Creating, renaming, and archiving teams are real permissions already in the catalog
 * (teams.create/rename/archive) but this preview only proves the read side and links
 * into per-team management — every row here is exactly what RLS returns for the
 * viewer's organization.
 */
export default async function TeamsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const supabase = await createClient();

  const { data: teams, error } = await supabase
    .from("teams")
    .select("id, name")
    .eq("org_id", access.membership.orgId)
    .is("archived_at", null)
    .order("name");

  // A PostgREST embedded count aggregates every related row regardless of removed_at,
  // which would count people who have left. Counted here instead, from rows the same
  // RLS policy already filtered to active memberships.
  const { data: memberships } = await supabase
    .from("team_members")
    .select("team_id")
    .is("removed_at", null);

  const counts = new Map<string, number>();
  for (const row of memberships ?? []) {
    counts.set(row.team_id, (counts.get(row.team_id) ?? 0) + 1);
  }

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
          const count = counts.get(team.id) ?? 0;
          return (
            <li key={team.id}>
              <Link
                href={`/teams/${team.id}`}
                className="block rounded-[var(--radius-panel)] border border-border bg-surface p-5 shadow-[var(--shadow-card)] hover:border-border-strong"
              >
                <span className="text-lg font-medium">{team.name}</span>
                <p className="mt-1 text-base text-muted">
                  {count} {count === 1 ? "member" : "members"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
