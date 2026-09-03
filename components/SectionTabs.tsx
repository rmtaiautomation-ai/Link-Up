import Link from "next/link";

/**
 * The People / Teams switch that sits at the top of the management area.
 *
 * This is a local tab within one area, NOT a sixth primary navigation item — spec §22
 * keeps the approved five-item navigation untouched and asks that People and Teams be
 * reachable "in the appropriate area" instead.
 *
 * Server Component: the caller passes which tab is current, so no client hook is needed.
 */
export function SectionTabs({ active }: { active: "people" | "teams" }) {
  const tabs = [
    { key: "people", href: "/people", label: "People" },
    { key: "teams", href: "/teams", label: "Teams" },
  ] as const;

  return (
    <nav aria-label="People and Teams" className="flex gap-1 rounded-[var(--radius-control)] border border-border bg-surface p-1">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={
              "inline-flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-control)] px-4 text-base font-medium " +
              (isActive
                ? "bg-surface-raised text-text shadow-[var(--shadow-card)]"
                : "text-muted hover:text-text")
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
