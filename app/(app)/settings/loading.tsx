/**
 * Instant loading skeleton for the Settings page.
 *
 * Matches the real layout: back link, header, then 4 setting section cards.
 */
export default function SettingsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      {/* Back link */}
      <div className="skeleton h-5 w-16" />

      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="skeleton h-7 w-24" />
        <div className="skeleton h-5 w-36" />
      </div>

      {/* Section cards */}
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
        >
          <div className="skeleton h-5 w-28" />
          <div className="skeleton h-4 w-56" />
          <div className="skeleton h-4 w-40" />
        </div>
      ))}
    </div>
  );
}
