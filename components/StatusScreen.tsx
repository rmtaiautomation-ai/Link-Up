import type { ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { SignOutIcon } from "@/components/icons";

/**
 * The shared shape for every "you cannot proceed" screen.
 *
 * Each one answers three questions in order: what happened, what it means, and what to do
 * next. A dead end with no explanation is what turns into a support ticket.
 *
 * Sign out is always offered, because on several of these screens the fix is to sign in
 * as somebody else.
 */
export function StatusScreen({
  icon,
  title,
  message,
  detail,
}: {
  icon: ReactNode;
  title: string;
  message: string;
  detail: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex items-center justify-between px-6 py-4">
        <Logo size={28} />
        <ThemeToggle />
      </div>

      <main
        id="main"
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 pb-16"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong bg-surface text-muted">
          {icon}
        </span>

        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-lg">{message}</p>
          <p className="text-base text-muted">{detail}</p>
        </div>

        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong px-5 text-base font-medium hover:bg-surface"
          >
            <SignOutIcon />
            Sign out
          </button>
        </form>
      </main>
    </div>
  );
}
