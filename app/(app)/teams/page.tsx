import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { SectionTabs } from "@/components/SectionTabs";
import { TeamsManager, type TeamSummary } from "./TeamsManager";

export const metadata: Metadata = { title: "Teams" };

/**
 * The Teams area — Module 3 (spec §3). Every active team with its name, member count,
 * team leader(s), and status; archived teams tucked behind a toggle with Restore.
 *
 * Read access is RLS-by-membership; create / rename / archive / restore are each gated
 * by their own permission and enforced by the database, never by this page.
 */
export default async function TeamsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { membership } = access;
  const supabase = await createClient();

  const { data: teams, error } = await supabase
    .from("teams")
    .select("id, name, archived_at")
    .eq("org_id", membership.orgId)
    .order("name");

  // One membership lookup; counts and leader names are derived in JS. An embedded count
  // would include soft-removed rows, so it is done here from rows the same RLS policy
  // already filtered.
  const { data: memberRows } = await supabase
    .from("team_members")
    .select("team_id, team_role, profiles(full_name, email)")
    .is("removed_at", null);

  const counts = new Map<string, number>();
  const leaders = new Map<string, string[]>();
  for (const row of memberRows ?? []) {
    counts.set(row.team_id, (counts.get(row.team_id) ?? 0) + 1);
    if (row.team_role === "leader") {
      const profile = row.profiles as unknown as { full_name: string | null; email: string } | null;
      const list = leaders.get(row.team_id) ?? [];
      list.push(profile?.full_name ?? profile?.email ?? "Unknown");
      leaders.set(row.team_id, list);
    }
  }

  const active: TeamSummary[] = (teams ?? [])
    .filter((t) => !t.archived_at)
    .map((t) => ({
      id: t.id,
      name: t.name,
      memberCount: counts.get(t.id) ?? 0,
      leaders: (leaders.get(t.id) ?? []).sort((a, b) => a.localeCompare(b)),
    }));

  const archived = (teams ?? [])
    .filter((t) => t.archived_at)
    .map((t) => ({ id: t.id, name: t.name }));

  const canCreate = membership.permissions.includes("teams.create");
  const canArchive = membership.permissions.includes("teams.archive");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <SectionTabs active="teams" />

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
        <p className="text-lg text-muted">
          {membership.orgName} — {active.length} active{" "}
          {active.length === 1 ? "team" : "teams"}
        </p>
      </header>

      {error && (
        <p role="alert" className="text-base text-danger">
          Could not load teams: {error.message}
        </p>
      )}

      <TeamsManager
        activeTeams={active}
        archivedTeams={archived}
        canCreate={canCreate}
        canArchive={canArchive}
      />
    </div>
  );
}
