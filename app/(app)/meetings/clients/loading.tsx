/**
 * Instant loading skeleton for the Client CRM page (/meetings/clients).
 *
 * Renders immediately when navigating to Client CRM or clicking "Back to Client CRM",
 * eliminating perceived latency and frozen screens.
 */
export default function ClientsLoading() {
  return (
    <div className="w-full max-w-[1400px] mx-auto py-8 px-4 sm:px-6 animate-pulse">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3.5">
          <div className="skeleton w-10 h-10 rounded-full" />
          <div className="skeleton h-8 w-40 rounded-md" />
        </div>
        <div className="skeleton h-11 w-64 rounded-[var(--radius-control)] border border-border" />
      </div>

      {/* Tabs + Controls Row Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 mb-5 pb-3">
        <div className="flex items-center gap-6">
          <div className="skeleton h-5 w-24 rounded" />
          <div className="skeleton h-5 w-20 rounded" />
          <div className="skeleton h-5 w-20 rounded" />
        </div>
        <div className="flex items-center gap-3">
          <div className="skeleton h-9 w-64 rounded-lg" />
          <div className="skeleton h-9 w-48 rounded-lg" />
        </div>
      </div>

      {/* Contacts List Container Skeleton */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800">
          <div className="skeleton h-4 w-24 rounded" />
          <div className="skeleton h-4 w-16 rounded" />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-4 sm:w-[48%]">
                <div className="skeleton w-4 h-4 rounded" />
                <div className="skeleton w-10 h-10 rounded-full shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="skeleton h-4 w-44 rounded" />
                  <div className="skeleton h-3 w-32 rounded" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 sm:w-[52%]">
                <div className="skeleton h-4 w-48 rounded" />
                <div className="skeleton h-6 w-28 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
