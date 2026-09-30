/**
 * Instant loading skeleton for the Client Record / Profile page.
 *
 * Renders immediately upon clicking any client in the Pipeline or List view,
 * eliminating the perceived delay while server data resolves.
 * Matches the exact 6px border and card layout so there is zero layout jump.
 */
export default function ClientRecordLoading() {
  return (
    <div className="max-w-6xl mx-auto pt-4 pb-12 px-4 animate-pulse">
      {/* Top Navigation & Action Bar Skeleton */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="skeleton h-10 w-48 rounded-[var(--radius-control)] border-2 border-border" />
        <div className="flex items-center gap-3">
          <div className="skeleton h-8 w-36 rounded-[var(--radius-control)] border-2 border-border" />
          <div className="skeleton h-10 w-32 rounded-[var(--radius-control)] border-2 border-border" />
        </div>
      </div>

      {/* Lead Overview Card Skeleton */}
      <div className="mb-6 rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-5 border-b-2 border-border">
          <div className="space-y-2">
            <div className="skeleton h-3.5 w-28" />
            <div className="skeleton h-8 w-64 sm:w-80" />
          </div>
          <div className="flex items-center gap-2">
            <div className="skeleton h-7 w-36 rounded-[var(--radius-control)] border border-border" />
            <div className="skeleton h-7 w-32 rounded-[var(--radius-control)] border border-border" />
          </div>
        </div>

        {/* 3 Core Fields Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3.5 rounded-lg border-2 border-border bg-surface p-4">
              <div className="skeleton h-11 w-11 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <div className="skeleton h-3 w-20" />
                <div className="skeleton h-5 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2-Column Cards Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status & Pipeline Skeleton */}
          <div className="flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
              <div className="skeleton h-6 w-44" />
            </div>
            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="skeleton h-3.5 w-24" />
                  <div className="skeleton h-12 w-full rounded-[var(--radius-control)] border-2 border-border" />
                </div>
                <div className="space-y-2">
                  <div className="skeleton h-3.5 w-24" />
                  <div className="skeleton h-12 w-full rounded-[var(--radius-control)] border-2 border-border" />
                </div>
              </div>
            </div>
          </div>

          {/* Follow-Up Tasks Skeleton */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
                <div className="skeleton h-6 w-40" />
              </div>
              <div className="skeleton h-9 w-28 rounded-[var(--radius-control)] border-2 border-border" />
            </div>
            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="p-4 rounded-lg bg-surface border-2 border-border flex items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="skeleton h-4 w-1/2" />
                    <div className="skeleton h-3 w-1/3" />
                  </div>
                  <div className="skeleton h-7 w-24 rounded-md" />
                </div>
              ))}
            </div>
          </div>

          {/* Internal Notes Skeleton */}
          <div className="flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
              <div className="skeleton h-6 w-36" />
            </div>
            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border space-y-4">
              <div className="skeleton h-24 w-full rounded-lg border-2 border-border" />
              <div className="skeleton h-16 w-full rounded-lg border-2 border-border" />
            </div>
          </div>
        </div>

        {/* Right Column (1 col) */}
        <div className="space-y-6">
          {/* Meetings Skeleton */}
          <div className="flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
              <div className="skeleton h-6 w-28" />
            </div>
            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="p-4 bg-surface rounded-lg border-2 border-border space-y-2">
                  <div className="skeleton h-4 w-3/4" />
                  <div className="flex justify-between items-center">
                    <div className="skeleton h-3 w-20" />
                    <div className="skeleton h-6 w-16 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Activity History Skeleton */}
          <div className="flex flex-col">
            <div className="flex items-center gap-3 mb-3">
              <div className="skeleton h-10 w-10 shrink-0 rounded-lg" />
              <div className="skeleton h-6 w-36" />
            </div>
            <div className="rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] border-[6px] border-border space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-3.5 bg-surface rounded-lg border-2 border-border space-y-1.5">
                  <div className="skeleton h-3 w-24" />
                  <div className="skeleton h-4 w-3/4" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
