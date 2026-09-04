import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

/**
 * The one card shape the home grid uses. The title, icon and any "view all" action sit
 * in a header row ABOVE the visual box (matching the wireframe — a label over a card),
 * and the box itself holds only the content. Every box is the same fixed size so the
 * grid reads as one set, not seven boxes of different heights.
 *
 * A Server Component on purpose: no client hooks (useId is client-only), so the heading
 * id is derived from the title text instead — deterministic, and unique within a page
 * whose card titles are themselves unique. The heading stays inside the <section> so it
 * still labels it (aria-labelledby) and so tests can scope to a card by its heading.
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * One identity colour per home card (spec: the boss reads with low vision — a thicker,
 * distinctly-coloured border per card is easier to tell apart at a glance than a uniform
 * neutral outline). Each token is defined in app/globals.css for both themes and measured
 * by tests/design/contrast.test.ts; none of them reuse an existing status colour
 * (danger/warning/success), so a card's colour never reads as a system state.
 */
const ACCENTS = {
  meetings: { border: "border-card-meetings", chipBg: "bg-card-meetings/15", chipText: "text-card-meetings" },
  notification: {
    border: "border-card-notification",
    chipBg: "bg-card-notification/15",
    chipText: "text-card-notification",
  },
  teams: { border: "border-card-teams", chipBg: "bg-card-teams/15", chipText: "text-card-teams" },
  followups: {
    border: "border-card-followups",
    chipBg: "bg-card-followups/15",
    chipText: "text-card-followups",
  },
  quotes: { border: "border-card-quotes", chipBg: "bg-card-quotes/15", chipText: "text-card-quotes" },
  chats: { border: "border-card-chats", chipBg: "bg-card-chats/15", chipText: "text-card-chats" },
} as const;

export type CardAccent = keyof typeof ACCENTS;

export function DashboardCard({
  title,
  icon,
  accent,
  action,
  className = "",
  children,
}: {
  title: string;
  icon: ReactNode;
  /** One of the six home-card identity colours. Falls back to a neutral border if omitted. */
  accent?: CardAccent;
  action?: { href: Route; label: string };
  className?: string;
  children: ReactNode;
}) {
  const headingId = `dashboard-card-${slugify(title)}`;
  const palette = accent ? ACCENTS[accent] : null;

  return (
    <section aria-labelledby={headingId} className={`flex min-w-0 flex-col ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-lg font-semibold text-text"
        >
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              palette ? `${palette.chipBg} ${palette.chipText}` : "bg-accent/10 text-accent"
            }`}
          >
            {icon}
          </span>
          <span className="truncate">{title}</span>
        </h2>
        {action && (
          <Link
            href={action.href}
            className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] text-base font-medium text-accent hover:underline"
          >
            {action.label}
          </Link>
        )}
      </div>

      <div
        className={`mt-3 flex flex-1 flex-col gap-4 overflow-hidden rounded-[var(--radius-panel)] bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:h-80 ${
          palette ? `border-[3px] ${palette.border}` : "border border-border"
        } ${action ? "transition-transform hover:-translate-y-0.5" : ""}`}
      >
        {children}
      </div>
    </section>
  );
}

/** The consistent "nothing here yet" line for an empty section — never an empty box. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted">{children}</p>;
}
