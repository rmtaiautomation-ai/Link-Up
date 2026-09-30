/**
 * Instant loading skeleton for the Client CRM page (/meetings/clients).
 *
 * Renders immediately when navigating to Client CRM or clicking "Back to Client CRM",
 * eliminating perceived latency and frozen screens.
 */
export default function ClientsLoading() {
  return (
    <div className="w-full max-w-[1600px] mx-auto py-8 px-4 animate-pulse">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-8">
        <div className="flex items-center gap-3">
          <div className="skeleton w-8 h-8 rounded-lg" />
          <div className="skeleton h-8 w-44 rounded-md" />
        </div>
        <div className="skeleton h-11 w-64 rounded-[var(--radius-control)] border border-border" />
      </div>

      {/* Filters Bar Skeleton */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center bg-slate-900/50 p-4 rounded-xl border border-slate-800 mb-6">
        <div className="flex gap-4 w-full sm:w-auto">
          <div className="skeleton h-10 w-44 rounded-lg" />
          <div className="skeleton h-10 w-64 rounded-lg" />
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <div className="skeleton h-10 w-36 rounded-lg" />
          <div className="skeleton h-10 w-40 rounded-lg" />
        </div>
      </div>

      {/* Pipeline Stage Columns Skeleton */}
      <div className="flex gap-4 overflow-hidden py-2">
        {[1, 2, 3, 4, 5].map((col) => (
          <div key={col} className="min-w-[320px] flex-shrink-0 flex flex-col gap-4">
            <div className="skeleton h-12 w-full rounded-xl" />
            <div className="flex-1 bg-slate-900/40 rounded-xl border border-slate-800 p-3.5 min-h-[500px] flex flex-col gap-6">
              {[1, 2, 3].map((card) => (
                <div key={card} className="bg-surface-raised border-[3px] border-border rounded-[var(--radius-panel)] p-4 shadow-[var(--shadow-card)] flex flex-col gap-2.5">
                  <div className="skeleton h-5 w-3/4" />
                  <div className="skeleton h-4 w-1/2" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
