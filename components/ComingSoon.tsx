import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The shared shape for every not-yet-built section (Chats, Meetings, Notifications, and
 * the home-page cards that have no page behind them yet). One component so a placeholder
 * cannot quietly grow a real control by accident: there is nowhere in here to put one.
 *
 * The only interactive element is the "Home" link — the top bar carries no nav links, so
 * this is the way back to the card grid.
 */
export function ComingSoon({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <div className="flex flex-col items-start gap-4 rounded-[var(--radius-panel)] border border-border bg-surface p-8 shadow-[var(--shadow-card)]">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong text-muted"
        >
          {icon}
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-lg text-muted">{description}</p>
        </div>
        <p className="text-base text-muted">
          This section is not built yet — it arrives in a later module.
        </p>
      </div>
    </div>
  );
}
