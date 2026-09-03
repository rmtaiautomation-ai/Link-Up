import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

/**
 * The one card shape every Dashboard section uses (spec §3: "should not feel like
 * seven unrelated boxes... one organized workspace"). Consistent padding, border,
 * radius, shadow, heading level, icon slot, and footer-action slot come from here —
 * a section becomes this component with different children, not a bespoke box.
 *
 * A Server Component on purpose: no client hooks (useId is client-only), so the
 * heading id is derived from the title text instead — deterministic, and unique
 * within a page whose section titles are themselves unique.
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
    <section
      aria-labelledby={headingId}
      className={`flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface p-5 shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span aria-hidden="true" className="text-muted">
            {icon}
          </span>
          {title}
        </h2>
        {action && (
          <Link
            href={action.href}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] text-base font-medium text-accent hover:underline"
          >
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** The consistent "nothing here yet" line for an empty section — never an empty box. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted">{children}</p>;
}
