import Link from "next/link";
import { getAccessState, can } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { IntegrationsManager } from "./IntegrationsManager";

export default async function IntegrationsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  // Enforce permission strictly
  if (!(await can("integrations.manage"))) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pb-12">
        <h1 className="text-2xl font-semibold tracking-tight text-danger">Access Denied</h1>
        <p>You do not have permission to manage integrations.</p>
      </div>
    );
  }

  const supabase = await createClient();

  // Fetch current integration statuses
  const { data, error } = await supabase
    .from("org_integrations")
    .select("provider, is_connected")
    .eq("org_id", access.membership.orgId);

  const statuses: Record<string, boolean> = {};
  for (const row of data || []) {
    statuses[row.provider] = row.is_connected;
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-12">
      <Link
        href="/settings"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Settings
      </Link>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
        <p className="text-lg text-muted">Manage organization-wide connections to third-party services.</p>
      </header>

      {error && (
        <p className="text-danger">Failed to load integrations: {error.message}</p>
      )}

      <IntegrationsManager initialStatuses={statuses} />
      {["primary_admin", "administrator"].includes(access.membership.role) && (
        <Link href="/settings/booking-emails" className="inline-flex min-h-11 items-center text-base text-accent">
          Booking email delivery and setup status →
        </Link>
      )}
    </div>
  );
}
