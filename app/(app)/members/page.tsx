import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { MemberRow, type MemberRowData } from "./MemberRow";

export const metadata: Metadata = { title: "Members" };

/**
 * Module 2 preview — not part of Module 1.
 *
 * Built ahead of Horace's Module 1 sign-off, at the user's explicit request, to see
 * something interactive rather than to claim it as a finished, reviewed feature. It sits
 * outside Module 1's own scope gate (LATER-MODULES.md lists member management under
 * later modules) and is not counted in docs/MODULE-1-COMPLETION-REPORT.md.
 *
 * Every control here is exactly as safe as the database says it is: the list itself is
 * whatever RLS returns for the viewer, and every action is the viewer's own session
 * calling the same policies and triggers Phase 3/7/9 already attacked directly. Nothing
 * client-side decides who may do what — a hidden button is not a permission check.
 */
export default async function MembersPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const { membership, viewer } = access;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("org_members")
    .select("id, role, status, removed_at, user_id, profiles(full_name, email)")
    .eq("org_id", membership.orgId)
    .is("removed_at", null)
    .order("joined_at");

  const members: MemberRowData[] =
    data?.map((row) => {
      const profile = row.profiles as unknown as { full_name: string | null; email: string } | null;
      return {
        memberId: row.id,
        name: profile?.full_name ?? null,
        email: profile?.email ?? "",
        role: row.role,
        status: row.status,
        removedAt: row.removed_at,
      };
    }) ?? [];

  const canChangeRole = membership.permissions.includes("members.change_role");
  const canSuspend = membership.permissions.includes("members.suspend");
  const canRemove = membership.permissions.includes("members.remove");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
        <p className="text-lg text-muted">
          {membership.orgName} — {members.length} {members.length === 1 ? "person" : "people"}
        </p>
        <p className="text-base text-muted">
          Preview build, ahead of Module 1 sign-off — see the note in the source.
        </p>
      </header>

      {error && (
        <p role="alert" className="text-base text-danger">
          Could not load members: {error.message}
        </p>
      )}

      {members.length === 0 ? (
        <p className="text-base text-muted">No members visible.</p>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-card)]">
          {members.map((member) => (
            <MemberRow
              key={member.memberId}
              member={member}
              canChangeRole={canChangeRole}
              canSuspend={canSuspend}
              canRemove={canRemove}
              isViewer={member.email === viewer.email}
            />
          ))}
        </ul>
      )}

      {!canChangeRole && !canSuspend && !canRemove && (
        <p className="text-base text-muted">
          You can see who is here, but you do not hold any permission to change anyone&apos;s
          role or status.
        </p>
      )}
    </div>
  );
}
