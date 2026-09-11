/**
 * Instant loading skeleton for the Meetings page.
 *
 * Matches the ComingSoon layout for now, since Meetings is still a placeholder.
 */
export default function MeetingsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center justify-center gap-6 py-20">
      <div className="skeleton h-16 w-16 rounded-2xl" />
      <div className="skeleton h-7 w-32" />
      <div className="skeleton h-5 w-72" />
    </div>
  );
}
