/** Instant skeleton for the redesigned client profile. */
export default function ClientRecordLoading() {
  return (
    <div className="min-w-0 max-w-6xl mx-auto animate-pulse px-4 pb-12 pt-4">
      <div className="mb-12 rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="mb-1 skeleton h-3 w-28" />
            <div className="flex items-center gap-3">
              <div className="skeleton h-11 w-11 rounded-[var(--radius-control)] border-2 border-border shrink-0" />
              <div className="skeleton h-8 w-64 sm:w-80" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap shrink-0">
            <div className="skeleton h-7 w-36 rounded-[var(--radius-control)] border border-border" />
            <div className="skeleton h-7 w-32 rounded-[var(--radius-control)] border border-border" />
            <div className="skeleton h-7 w-28 rounded-[var(--radius-control)] border border-border" />
          </div>
        </div>
      </div>

      <div className="mb-12 grid grid-cols-1 items-stretch gap-12 lg:grid-cols-2">
        {["Client & Pipeline", "Company Details"].map((card) => (
          <section key={card} className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 sm:p-6">
            <div className="mb-5 space-y-2 border-b border-border pb-4">
              <div className="skeleton h-6 w-48" />
              <div className="skeleton h-4 w-64 max-w-full" />
            </div>
            <div className="flex flex-col gap-7">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="space-y-2 rounded-[var(--radius-control)] border-4 border-border bg-surface px-4 py-3">
                  <div className="skeleton h-3 w-32" />
                  <div className="skeleton h-4 w-3/4" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mb-12 grid grid-cols-1 items-stretch gap-12 lg:grid-cols-2">
        <section className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 sm:p-6">
          <div className="mb-4 border-b border-border pb-4">
            <div className="skeleton h-6 w-32" />
          </div>
          <div className="space-y-3">
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-4/5" />
          </div>
        </section>
        <section className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 sm:p-6">
          <div className="mb-4 border-b border-border pb-4">
            <div className="skeleton h-6 w-28" />
          </div>
          <div className="skeleton h-28 w-full rounded-lg border-2 border-border" />
          <div className="mt-3 flex justify-end">
            <div className="skeleton h-9 w-28 rounded-[var(--radius-control)]" />
          </div>
        </section>
      </div>

      <div className="mb-12 rounded-[var(--radius-panel)] border-2 border-border bg-surface-raised p-5">
        <div className="skeleton h-5 w-72 max-w-full" />
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-3">
        <div className="space-y-12 lg:col-span-2">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div className="skeleton h-6 w-40" />
              <div className="skeleton h-9 w-28 rounded-[var(--radius-control)] border-2 border-border" />
            </div>
            <div className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-6">
              <div className="skeleton h-16 rounded-lg border-2 border-border" />
            </div>
          </section>
        </div>
        <div className="space-y-12">
          {["Meetings", "Activity history"].map((section) => (
            <section key={section}>
              <div className="mb-3 flex items-center gap-3">
                <div className="skeleton h-10 w-10 rounded-lg" />
                <div className="skeleton h-6 w-36" />
              </div>
              <div className="space-y-3 rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-6">
                <div className="skeleton h-16 rounded-lg border-2 border-border" />
                <div className="skeleton h-16 rounded-lg border-2 border-border" />
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
