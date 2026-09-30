import Link from "next/link";

export function MeetingsSectionTabs({ active }: { active: "meetings" | "clients" }) {
  const tabs = [
    { key: "meetings", href: "/meetings", label: "Upcoming Meetings" },
    { key: "clients", href: "/meetings/clients", label: "Clients" },
  ] as const;

  return (
    <nav aria-label="Meetings and Clients" className="flex gap-1 rounded-[var(--radius-control)] border border-border bg-surface p-1 w-fit">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            prefetch={true}
            aria-current={isActive ? "page" : undefined}
            className={
              "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] px-4 text-base font-medium transition-all duration-200 " +
              (isActive
                ? "bg-surface-raised text-text shadow-[var(--shadow-card)]"
                : "text-muted hover:bg-text hover:text-surface")
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
