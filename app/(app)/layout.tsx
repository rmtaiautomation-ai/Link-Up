import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { SettingsIcon } from "@/components/icons";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * There is still no navigation bar — the home page (`/`) is a plain grid of cards, and
 * every other screen carries its own "Home" link back. The only shared chrome is a single
 * top row on every page: the brand mark at the left, and two icons at the right — the
 * theme toggle and a Settings icon linking to `/settings` (which still holds the full
 * account details and Sign out).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccessState();

  if (access.kind === "signed-out") redirect("/login");
  if (access.kind === "no-membership") redirect("/no-access");
  if (access.kind === "pending-invitation") redirect("/pending");
  if (access.kind === "account-disabled") redirect("/account-disabled");

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-6 pt-6">
        <Logo size={40} />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/settings"
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface-raised hover:text-text"
          >
            <SettingsIcon />
          </Link>
        </div>
      </div>

      <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-6 pt-5 pb-10">
        {children}
      </main>

      <footer className="border-t border-border px-6 py-6">
        <p className="mx-auto w-full max-w-4xl text-base text-muted">Robots Helper</p>
      </footer>
    </div>
  );
}
