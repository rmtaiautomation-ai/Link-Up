/**
 * Instant loading skeleton for the Chats screen.
 *
 * Mimics the ChatShell layout: a sidebar with contact rows on the left, and an
 * empty conversation area on the right. Renders immediately on navigation so the
 * user sees the page structure while getChatPeople/getChatTeams run server-side.
 */
function SidebarSkeleton() {
  return (
    <div className="flex h-full w-full flex-col gap-2 p-3 sm:w-[270px] sm:shrink-0 sm:border-r sm:border-chat-border bg-chat-sidebar-bg">
      {/* Search bar placeholder */}
      <div className="skeleton h-10 w-full rounded-lg opacity-30" />
      {/* Tab pills */}
      <div className="flex gap-2 py-2">
        <div className="skeleton h-8 w-20 rounded-full opacity-30" />
        <div className="skeleton h-8 w-20 rounded-full opacity-30" />
      </div>
      {/* Contact rows */}
      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg px-2 py-2.5">
          <div className="skeleton h-10 w-10 shrink-0 rounded-full opacity-30" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="skeleton h-3.5 w-24 opacity-30" />
            <div className="skeleton h-3 w-36 opacity-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ChatsLoading() {
  return (
    <div className="flex h-full w-full flex-col sm:flex-row overflow-hidden bg-chat-app-bg text-chat-surface-fg">
      <SidebarSkeleton />
      {/* Empty conversation area */}
      <div className="hidden sm:flex h-full min-w-0 flex-1 flex-col items-center justify-center bg-chat-surface">
        <div className="flex flex-col items-center gap-4 p-6 text-center">
          <div className="skeleton h-24 w-24 rounded-full opacity-20" />
          <div className="skeleton h-5 w-40 opacity-20" />
          <div className="skeleton h-4 w-64 opacity-15" />
        </div>
      </div>
    </div>
  );
}
