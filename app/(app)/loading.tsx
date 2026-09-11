/**
 * Instant loading skeleton for the home dashboard.
 *
 * Shows 6 shimmer card placeholders in the same 2-column grid as the real page
 * so the layout doesn't jump when data arrives. Next.js renders this immediately
 * on navigation, then streams in the real page.tsx once all server queries finish.
 */
function SkeletonCard() {
  return (
    <div className="flex min-w-0 flex-col">
      {/* Header shimmer — icon chip + title */}
      <div className="flex items-center gap-2.5">
        <div className="skeleton h-9 w-9 shrink-0 rounded-lg" />
        <div className="skeleton h-5 w-28" />
      </div>
      {/* Card body */}
      <div className="mt-3 flex flex-1 flex-col gap-4 rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:h-80">
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col gap-1.5 border-b border-border pb-3 last:border-b-0 last:pb-0">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-3.5 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomeLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}
