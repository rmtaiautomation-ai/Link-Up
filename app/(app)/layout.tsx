import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { signOut } from "@/lib/auth/actions";
import { RoleBadge } from "@/components/RoleBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { SignOutIcon } from "@/components/icons";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * The shell itself is deliberately thin — organization name, who you are, and a way out.
 * Nothing here pretends to be a feature; the dashboard is Module 2.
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
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-4 px-6 py-4">
          <span className="inline-flex items-center gap-2.5">
            <Logo size={30} />
            <span className="text-lg font-semibold tracking-tight">{membership.orgName}</span>
          </span>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <ThemeToggle />

            {/*
              Name, email and role together. On a narrow screen the email is the line that
              wraps, because the name and role are what identify you at a glance.
            */}
            <div className="flex items-center gap-3">
              <span className="flex flex-col">
                <span className="text-base font-medium">{viewer.fullName ?? viewer.email}</span>
                {viewer.fullName && (
                  <span className="text-base break-all text-muted">{viewer.email}</span>
                )}
              </span>
              <RoleBadge role={membership.role} />
            </div>

            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong px-4 text-base font-medium hover:bg-surface-raised"
              >
                <SignOutIcon />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        {children}
      </main>

      <footer className="border-t border-border px-6 py-6">
        <p className="mx-auto w-full max-w-5xl text-base text-muted">
          Module 1 — foundation, organization, and login.
        </p>
      </footer>
    </div>
  );
}
