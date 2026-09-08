import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { SectionTabs } from "@/components/SectionTabs";
import { PeopleDirectory } from "./PeopleDirectory";
import type { PersonRowData } from "./PersonRow";

export const metadata: Metadata = { title: "People" };

/**
 * The People directory — Module 3 (spec §2). Every currently-active member of Robots
 * Helper, shown once, with name, email, avatar, role, account status, and the teams
 * they belong to.
 *
 * "Once" is structural: org_members has one row per person (unique on org_id, user_id),
 * so team memberships are grouped onto that single row rather than repeating the person.
 * RLS scopes every query to the caller's organization; this page adds no visibility of
 * its own, and every management action is enforced by the database (spec §26).
 */
export default async function PeoplePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { membership, viewer } = access;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("org_members")
    .select("id, role, status, user_id, profiles(full_name, email, avatar_url)")
    .eq("org_id", membership.orgId)
    .is("removed_at", null)
    .order("joined_at");

  // One lookup for team membership, grouped by user — a person on three teams is still
  // one row in the directory. Only active (non-archived) teams count.
  const { data: teamRows } = await supabase
    .from("team_members")
    .select("user_id, teams!inner(name, archived_at)")
    .is("removed_at", null);

  const teamsByUser = new Map<string, string[]>();
  for (const row of teamRows ?? []) {
    const team = row.teams as unknown as { name: string; archived_at: string | null } | null;
    if (!team || team.archived_at) continue;
    const list = teamsByUser.get(row.user_id) ?? [];
    list.push(team.name);
    teamsByUser.set(row.user_id, list);
  }

  const people: PersonRowData[] =
    data?.map((row) => {
      const profile = row.profiles as unknown as {
        full_name: string | null;
        email: string;
        avatar_url: string | null;
      } | null;
      return {
        memberId: row.id,
        name: profile?.full_name ?? null,
        email: profile?.email ?? "",
        avatarUrl: profile?.avatar_url ?? null,
        role: row.role,
        status: row.status,
        teams: (teamsByUser.get(row.user_id) ?? []).sort((a, b) => a.localeCompare(b)),
      };
    }) ?? [];

  const canChangeRole = membership.permissions.includes("members.change_role");
  const canSuspend = membership.permissions.includes("members.suspend");
  const canRemove = membership.permissions.includes("members.remove");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <SectionTabs active="people" />

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">People</h1>
        <p className="text-lg text-muted">
          {membership.orgName} — {people.length} {people.length === 1 ? "person" : "people"}
        </p>
      </header>

      {error && (
        <p role="alert" className="text-base text-danger">
          Could not load people: {error.message}
        </p>
      )}

      <PeopleDirectory
        people={people}
        canChangeRole={canChangeRole}
        canSuspend={canSuspend}
        canRemove={canRemove}
        viewerEmail={viewer.email}
      />

      {!canChangeRole && !canSuspend && !canRemove && (
        <p className="text-base text-muted">
          You can see who is here, but you do not hold any permission to change anyone&apos;s role or
          status.
        </p>
      )}
    </div>
  );
}
