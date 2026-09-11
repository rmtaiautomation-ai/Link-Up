/**
 * Instant loading skeleton for the Teams page.
 *
 * Matches the real Teams layout: back link, section tabs, header, then a list
 * of team card rows. Renders immediately so the user sees the page structure
 * while the teams + member queries run.
 */
export default function TeamsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {/* Back link placeholder */}
      <div className="skeleton h-5 w-16" />

      {/* Section tabs placeholder */}
      <div className="flex gap-1 rounded-[var(--radius-control)] border border-border bg-surface p-1">
        <div className="skeleton h-11 flex-1 rounded-[var(--radius-control)]" />
        <div className="skeleton h-11 flex-1 rounded-[var(--radius-control)]" />
      </div>

      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="skeleton h-7 w-24" />
        <div className="skeleton h-5 w-48" />
      </div>

      {/* Team rows */}
      <div className="flex flex-col gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-col gap-2">
              <div className="skeleton h-5 w-32" />
              <div className="skeleton h-4 w-48" />
            </div>
            <div className="skeleton h-9 w-20 rounded-[var(--radius-control)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
