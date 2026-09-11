/**
 * Instant loading skeleton for the Notifications page.
 *
 * Matches the real layout: heading + description, then a list of notification
 * item placeholders with avatar circles and text lines.
 */
export default function NotificationsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="skeleton h-9 w-52" />
        <div className="skeleton h-5 w-80" />
      </div>

      {/* Filter bar placeholder */}
      <div className="flex gap-2">
        <div className="skeleton h-9 w-16 rounded-full" />
        <div className="skeleton h-9 w-20 rounded-full" />
        <div className="skeleton h-9 w-16 rounded-full" />
      </div>

      {/* Notification items */}
      <div className="flex flex-col gap-1">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div
            key={i}
            className="flex items-start gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-4"
          >
            <div className="skeleton h-10 w-10 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="skeleton h-4 w-3/5" />
              <div className="skeleton h-3.5 w-4/5" />
              <div className="skeleton h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
