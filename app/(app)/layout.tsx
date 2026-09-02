import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { signOut } from "@/lib/auth/actions";
import { RoleBadge } from "@/components/RoleBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import {
  BellIcon,
  ChatIcon,
  DashboardIcon,
  MeetingIcon,
  SearchIcon,
  SettingsIcon,
  SignOutIcon,
} from "@/components/icons";

/**
 * The authenticated shell, and the gate in front of it.
 *
 * The proxy already turned away anyone with no session, but that is an optimistic cookie
 * check. This is the authoritative one: it asks the database whether the caller is an
 * active member, and RLS is what answers.
 *
 * The five nav items are exactly Horace's approved set (spec §2). Dashboard is fully
 * functional; the other four are placeholders — no functionality is exposed early
 * (spec §21). Members, Teams, and Activity were a preview built ahead of Module 1
 * sign-off; their routes still exist and are still fully RLS-protected, but they are
 * deliberately unlinked from navigation now that Module 2 replaces it (see
 * MODULE-2-PLAN.md §1.1). They will get a real home once Settings is specified.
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
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-4 px-6 py-4">
          <span className="inline-flex items-center gap-2.5">
            <Logo size={30} />
            <span className="text-lg font-semibold tracking-tight">{membership.orgName}</span>
          </span>

          {/*
            Global search placeholder (spec §14). The real search is a later module —
            this reserves its space and is honestly non-functional rather than a fake
            live control. A static element on purpose, not a disabled <input>: Chrome
            applies its own caret-color style to disabled inputs after mount, which SSR
            cannot know about and React then flags as a hydration mismatch. role and
            aria-disabled still announce it to assistive tech as an unavailable search.
          */}
          <div
            role="searchbox"
            aria-disabled="true"
            aria-label="Search — coming soon"
            className="relative flex min-h-12 min-w-0 flex-1 basis-64 cursor-not-allowed items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-raised py-2 pl-3 pr-3 text-base text-muted"
          >
            <SearchIcon aria-hidden="true" />
            Search — coming soon
          </div>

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

        <nav
          aria-label="Primary"
          className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-1 gap-y-2 px-6 pb-3"
        >
          <NavLink href="/" icon={<DashboardIcon />}>
            Dashboard
          </NavLink>
          <NavLink href="/chats" icon={<ChatIcon />}>
            Chats
          </NavLink>
          <NavLink href="/meetings" icon={<MeetingIcon />}>
            Meetings
          </NavLink>
          <NavLink href="/notifications" icon={<BellIcon />}>
            Notifications
          </NavLink>
          <NavLink href="/settings" icon={<SettingsIcon />}>
            Settings
          </NavLink>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
        {children}
      </main>

      <footer className="border-t border-border px-6 py-6">
        <p className="mx-auto w-full max-w-7xl text-base text-muted">Robots Helper</p>
      </footer>
    </div>
  );
}

function NavLink({ href, icon, children }: { href: Route; icon: ReactNode; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 py-2 text-base font-medium text-muted hover:bg-surface-raised hover:text-text"
    >
      {icon}
      {children}
    </Link>
  );
}
