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

export function DashboardCard({
  title,
  icon,
  action,
  className = "",
  children,
}: {
  title: string;
  icon: ReactNode;
  action?: { href: Route; label: string };
  className?: string;
  children: ReactNode;
}) {
  const headingId = `dashboard-card-${slugify(title)}`;

  return (
    <section aria-labelledby={headingId} className={`flex min-w-0 flex-col ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-lg font-semibold text-text"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"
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
        className={`mt-3 flex flex-1 flex-col gap-4 overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:h-80 ${
          action
            ? "transition-[transform,border-color] hover:-translate-y-0.5 hover:border-border-strong"
            : ""
        }`}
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
