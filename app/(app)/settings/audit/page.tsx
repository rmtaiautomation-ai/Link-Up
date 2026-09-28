import Link from "next/link";
import { getAccessState, can } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { AuditLogViewer } from "./AuditLogViewer";

export default async function AuditLogPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  // Enforce permission strictly
  if (!(await can("org.view_audit_log"))) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pb-12">
        <h1 className="text-2xl font-semibold tracking-tight text-danger">Access Denied</h1>
        <p>You do not have permission to view the audit log.</p>
      </div>
    );
  }

  const supabase = await createClient();

  // Fetch the logs. We'll fetch the top 200 for now.
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, action, target_type, target_id, metadata, created_at, profiles(full_name, email)")
    .eq("org_id", access.membership.orgId)
    .order("created_at", { ascending: false })
    .limit(200);

  const logs = (data || []).map((row) => {
    const actor = row.profiles as unknown as { full_name: string | null; email: string } | null;
    return {
      id: row.id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      metadata: row.metadata,
      createdAt: row.created_at,
      actorName: actor?.full_name || actor?.email || "System",
    };
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-12">
      <Link
        href="/settings"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Settings
      </Link>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Audit Log</h1>
        <p className="text-lg text-muted">A read-only record of privileged actions in {access.membership.orgName}.</p>
      </header>

      {error ? (
        <p className="text-danger">Failed to load audit log: {error.message}</p>
      ) : (
        <AuditLogViewer logs={logs} />
      )}
    </div>
  );
}
