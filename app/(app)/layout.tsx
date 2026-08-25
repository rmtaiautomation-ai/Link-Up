import { redirect } from "next/navigation";
import { getAccessState, ROLE_LABELS } from "@/lib/auth/access";
import { signOut } from "@/lib/auth/actions";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic
 * cookie check. This is the authoritative one: it asks the database whether the caller
 * is an active member, and RLS is what actually answers.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");

  const { viewer, membership } = access;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <span className="text-lg font-semibold tracking-tight">{membership.orgName}</span>

          <div className="flex items-center gap-4">
            <span className="flex flex-col text-right">
              <span className="text-base font-medium">{viewer.fullName ?? viewer.email}</span>
              <span className="text-base text-[var(--color-muted)]">
                {ROLE_LABELS[membership.role]}
              </span>
            </span>

            <form action={signOut}>
              <button
                type="submit"
                className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] px-4 py-2 text-base font-medium hover:bg-[var(--color-surface-raised)]"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">{children}</main>
    </div>
  );
}
