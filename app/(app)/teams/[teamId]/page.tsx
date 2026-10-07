import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { TeamMemberRow, type TeamMemberData } from "./TeamMemberRow";
import { AddTeamMember } from "./AddTeamMember";
import { TeamAdminControls } from "./TeamAdminControls";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

export const metadata: Metadata = { title: "Team" };

/**
 * Module 2 preview — not part of Module 1. See the note in app/(app)/members/page.tsx.
 *
 * Every action here goes through the session-bound client and the single
 * teams.manage_members permission that gates team_members insert/update — verified
 * directly before building this page that it cannot be used to move a row into a
 * different organization's team.
 */
export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const supabase = await createClient();

  const { data: team } = await supabase
    .from("teams")
    .select("id, name, org_id, archived_at")
    .eq("id", teamId)
    .maybeSingle();

  // RLS returns nothing for a team outside the viewer's organization — that reads
  // identically to "does not exist", which is the point: no cross-org existence leak.
  if (!team) notFound();

  const { data: rows, error } = await supabase
    .from("team_members")
    .select("id, team_role, user_id, profiles(full_name, email)")
    .eq("team_id", teamId)
    .is("removed_at", null)
    .order("team_role");

  const members: TeamMemberData[] =
    rows?.map((row) => {
      const profile = row.profiles as unknown as { full_name: string | null; email: string } | null;
      return {
        teamMemberId: row.id,
        name: profile?.full_name ?? null,
        email: profile?.email ?? "",
        teamRole: row.team_role,
      };
    }) ?? [];

  const canManage = access.membership.permissions.includes("teams.manage_members");
  const canRename = access.membership.permissions.includes("teams.rename");
  const canArchive = access.membership.permissions.includes("teams.archive");

  let candidates: { userId: string; label: string }[] = [];
  if (canManage) {
    const memberUserIds = new Set(rows?.map((r) => r.user_id) ?? []);
    const { data: orgMembers } = await supabase
      .from("org_members")
      .select("user_id, profiles(full_name, email)")
      .eq("org_id", team.org_id)
      .is("removed_at", null);

    candidates = (orgMembers ?? [])
      .filter((m) => !memberUserIds.has(m.user_id))
      .map((m) => {
        const profile = m.profiles as unknown as { full_name: string | null; email: string } | null;
        return { userId: m.user_id, label: profile?.full_name ?? profile?.email ?? m.user_id };
      });
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        href="/teams"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> All teams
      </Link>

      <header className="group flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{team.name}</h1>
          <ReadAloudButton
            textToRead={`${team.name}. ${members.length} ${members.length === 1 ? "member" : "members"}. ${team.archived_at ? "Archived" : "Active"}.`}
          />
        </div>
        <p className="text-lg text-muted">
          {members.length} {members.length === 1 ? "member" : "members"} ·{" "}
          {team.archived_at ? "Archived" : "Active"}
        </p>
      </header>

      <TeamAdminControls
        teamId={teamId}
        teamName={team.name}
        isArchived={team.archived_at !== null}
        canRename={canRename}
        canArchive={canArchive}
      />

      {error && (
        <p role="alert" className="text-base text-danger">
          Could not load members: {error.message}
        </p>
      )}

      {members.length === 0 ? (
        <p className="text-base text-muted">Nobody is on this team yet.</p>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-card)]">
          {members.map((member) => (
            <TeamMemberRow
              key={member.teamMemberId}
              member={member}
              teamId={teamId}
              canManage={canManage}
            />
          ))}
        </ul>
      )}

      {canManage && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Add someone to this team</h2>
          {/* Keyed on the candidate set so the picker remounts — and its internal
              selection resets — whenever adding someone changes who is left to add. */}
          <AddTeamMember
            key={candidates.map((c) => c.userId).join(",")}
            teamId={teamId}
            candidates={candidates}
          />
        </section>
      )}
    </div>
  );
}
