import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity" };

/**
 * Module 2 preview — not part of Module 1. See the note in app/(app)/members/page.tsx.
 *
 * Read-only view of audit_log, gated by the SAME org.view_audit_log permission and RLS
 * policy Phase 3 already attacked directly: a Team Member with no permission reads
 * zero rows here, proven in tests/policy/security.test.ts's "audit log integrity" suite.
 * This page adds no visibility of its own — it only renders whatever the query returns.
 */
export default async function ActivityPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const supabase = await createClient();

  const { data: entries, error } = await supabase
    .from("audit_log")
    .select("id, action, target_type, metadata, created_at, actor_user_id, profiles(full_name, email)")
    .eq("org_id", access.membership.orgId)
    .order("created_at", { ascending: false })
    .limit(50);

  const canView = access.membership.permissions.includes("org.view_audit_log");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <p className="text-lg text-muted">{access.membership.orgName}</p>
      </header>

      {!canView ? (
        <p className="text-base text-muted">
          You do not hold the permission needed to view the activity log.
        </p>
      ) : error ? (
        <p role="alert" className="text-base text-danger">
          Could not load activity: {error.message}
        </p>
      ) : !entries || entries.length === 0 ? (
        <p className="text-base text-muted">Nothing has happened here yet.</p>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-card)]">
          {entries.map((entry) => {
            const actor = entry.profiles as unknown as { full_name: string | null; email: string } | null;
            return (
              <li
                key={entry.id}
                className="flex flex-col gap-1 border-b border-border px-5 py-4 last:border-b-0"
              >
                <span className="text-base font-medium">{describeAction(entry.action)}</span>
                <span className="text-base text-muted">
                  {/* A null actor_user_id is a system/trigger action (e.g. the Primary Admin
                      bootstrap), not a lost record — "Unknown" would wrongly read as a bug. */}
                  {actor?.full_name ?? actor?.email ?? (entry.actor_user_id ? "Unknown" : "System")} ·{" "}
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Audit rows are read by a human here; this turns the machine-readable action into one. */
function describeAction(action: string): string {
  const labels: Record<string, string> = {
    "member.role_changed": "Changed a member's role",
    "member.suspended": "Suspended a member",
    "member.activated": "Activated a member",
    "member.removed": "Removed a member",
    "team.created": "Created a team",
    "team.renamed": "Renamed a team",
    "team.archived": "Archived a team",
    "team.restored": "Restored a team",
    "team.member_added": "Added someone to a team",
    "team.member_removed": "Removed someone from a team",
    "team.leader_assigned": "Made someone a team leader",
    "team.leader_removed": "Removed team leader status",
    "primary_admin.seeded": "Primary Admin bootstrapped from app_config",
    "primary_admin.transferred": "Transferred the Primary Admin role",
  };
  return labels[action] ?? action;
}
