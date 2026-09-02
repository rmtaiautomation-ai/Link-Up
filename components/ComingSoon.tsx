import type { ReactNode } from "react";

/**
 * The shared shape for every not-yet-built section (Chats, Meetings, Notifications,
 * Settings — spec §2). One component so a placeholder cannot quietly grow a real
 * control by accident: there is nowhere in here to put one.
 *
 * Deliberately has no interactive element at all — spec §21 requires that "future
 * sections do not accidentally expose unfinished functionality."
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
      <p className="text-base text-muted">This section is not built yet — it arrives in a later module.</p>
    </div>
  );
}
