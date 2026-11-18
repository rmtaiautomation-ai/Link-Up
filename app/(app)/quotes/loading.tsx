/**
 * Instant loading skeleton for the Quotes page.
 */
export default function QuotesLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {/* Back link placeholder */}
      <div className="skeleton h-5 w-16" />

      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="skeleton h-8 w-64" />
        <div className="skeleton h-5 w-80" />
      </div>

      {/* Composer Card Skeleton */}
      <div className="flex flex-col gap-4 rounded-[var(--radius-panel)] border-2 border-border bg-surface-raised p-6 shadow-[var(--shadow-card)]">
        <div className="skeleton h-6 w-36" />
        <div className="skeleton h-24 w-full rounded-[var(--radius-control)]" />
        <div className="skeleton h-12 w-full rounded-[var(--radius-control)]" />
        <div className="flex justify-end">
          <div className="skeleton h-12 w-32 rounded-[var(--radius-control)]" />
        </div>
      </div>

      {/* Quote Feed Cards Skeleton */}
      <div className="flex flex-col gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-4 rounded-[var(--radius-panel)] border-[3px] border-border bg-surface-raised p-6 shadow-[var(--shadow-card)]"
          >
            <div className="skeleton h-6 w-3/4" />
            <div className="skeleton h-5 w-1/3" />
            <div className="flex items-center justify-between border-t border-border pt-4">
              <div className="flex items-center gap-3">
                <div className="skeleton h-10 w-10 rounded-full" />
                <div className="skeleton h-4 w-28" />
              </div>
              <div className="skeleton h-10 w-20 rounded-[var(--radius-control)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
