"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { NotificationItem, formatRelativeTime, formatNotificationBody, getNotificationTargetHref } from "@/lib/notifications/types";
import { createClient } from "@/lib/supabase/client";
import { markNotificationRead, markAllNotificationsRead } from "@/lib/notifications/actions";
import { BellIcon, ChatIcon, MeetingIcon, CheckCircleIcon, PhoneIcon, MoreIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

function getKindIcon(kind: NotificationItem["kind"]) {
  switch (kind) {
    case "message":
    case "team_message":
      return <ChatIcon width={14} height={14} />;
    case "meeting_soon":
      return <MeetingIcon width={14} height={14} />;
    case "client_booking":
    case "follow_up":
      return <CheckCircleIcon width={14} height={14} />;
    case "missed_call":
    case "incoming_call":
      return <PhoneIcon width={14} height={14} />;
    default:
      return <BellIcon width={14} height={14} />;
  }
}

export function NotificationDropdown({ viewerId, onClose }: { viewerId: string, onClose: () => void }) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("notifications")
        .select(`
          id,
          org_id,
          user_id,
          kind,
          title,
          body,
          actor_id,
          related_type,
          related_id,
          read_at,
          created_at,
          event_id,
          metadata,
          actor:profiles!notifications_actor_id_fkey(
            full_name,
            avatar_url
          )
        `)
        .eq("user_id", viewerId)
        .order("created_at", { ascending: false })
        .limit(10);

      if (data && !error) {
        // Filter out redundant raw call_log message notifications (real calls have kind: 'missed_call')
        const validRows = data.filter((row: any) => {
          if (!row.body) return true;
          const trimmed = String(row.body).trim();
          return !trimmed.startsWith('{"event":') && !trimmed.startsWith("{'event':");
        });

        // Mark all as read silently in the background when the dropdown opens
        const hasUnread = validRows.some((row: any) => !row.read_at);
        if (hasUnread) {
          void markAllNotificationsRead().catch(() => {});
        }

        const formatted = validRows.map((row: any) => {
          const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
          return {
            id: row.id,
            orgId: row.org_id,
            userId: row.user_id,
            kind: row.kind,
            title: row.title,
            body: row.body,
            actorId: row.actor_id,
            actorName: actor?.full_name ?? null,
            actorAvatarUrl: actor?.avatar_url ?? null,
            relatedType: row.related_type,
            relatedId: row.related_id,
            readAt: row.read_at,
            createdAt: row.created_at,
            eventId: row.event_id,
            metadata: row.metadata,
            targetHref: getNotificationTargetHref({
              kind: row.kind,
              relatedType: row.related_type,
              relatedId: row.related_id,
              metadata: row.metadata,
            }),
          };
        });
        setNotifications(formatted);
      }
      setLoading(false);
    }
    load();
  }, [viewerId]);

  const displayed = notifications.filter(n => filter === "all" || !n.readAt);
  
  // Group by Today and Earlier
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const todaysNotifications = displayed.filter(n => new Date(n.createdAt) >= today);
  const earlierNotifications = displayed.filter(n => new Date(n.createdAt) < today);

  function handleItemClick(item: NotificationItem) {
    if (!item.readAt) {
      void markNotificationRead(item.id).catch(() => {});
    }
    onClose();
  }

  return (
    <div className="flex flex-col w-full bg-[#242526] text-[#e4e6eb] rounded-xl shadow-2xl overflow-hidden font-sans border border-white/10"
         onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="text-[24px] font-bold text-[#e4e6eb]">Notifications</h2>
        <button aria-label="Close notifications" onClick={onClose} className="h-11 w-11 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors text-[#b0b3b8]">
          <MoreIcon width={20} height={20} />
        </button>
      </div>

      <div className="flex px-4 gap-2 pb-2">
        <button 
          onClick={() => setFilter("all")}
          className={`min-h-11 px-3 py-1.5 rounded-full text-base font-semibold transition-colors ${filter === "all" ? "bg-[#2d88ff]/20 text-[#2d88ff]" : "hover:bg-white/10 text-[#e4e6eb]"}`}
        >
          All
        </button>
        <button 
          onClick={() => setFilter("unread")}
          className={`min-h-11 px-3 py-1.5 rounded-full text-base font-semibold transition-colors ${filter === "unread" ? "bg-[#2d88ff]/20 text-[#2d88ff]" : "hover:bg-white/10 text-[#e4e6eb]"}`}
        >
          Unread
        </button>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[60vh] pb-2 px-2 custom-scrollbar">
        {loading ? (
          <div className="p-4 text-center text-[#b0b3b8]">Loading...</div>
        ) : displayed.length === 0 ? (
          <div className="p-4 text-center text-[#b0b3b8]">No notifications</div>
        ) : (
          <>
            {todaysNotifications.length > 0 && (
              <div className="mt-2">
                <div className="px-2 py-1 text-[16px] font-semibold text-[#e4e6eb]">Today</div>
                {todaysNotifications.map(n => (
                  <NotificationItemRow key={n.id} item={n} onClick={() => handleItemClick(n)} />
                ))}
              </div>
            )}
            
            {earlierNotifications.length > 0 && (
              <div className="mt-2">
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[16px] font-semibold text-[#e4e6eb]">Earlier</span>
                  <Link href="/notifications" onClick={onClose} className="text-[15px] text-[#2d88ff] hover:bg-white/5 px-2 py-1 rounded-md transition-colors">
                    See all
                  </Link>
                </div>
                {earlierNotifications.map(n => (
                  <NotificationItemRow key={n.id} item={n} onClick={() => handleItemClick(n)} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="p-4 border-t border-white/10 bg-[#242526]">
        <Link 
          href="/notifications" 
          onClick={onClose}
          className="flex items-center justify-center w-full py-2.5 bg-white/10 hover:bg-white/20 transition-colors rounded-[8px] text-[15px] font-semibold text-[#e4e6eb]"
        >
          See previous notifications
        </Link>
      </div>
    </div>
  );
}

function NotificationItemRow({ item, onClick }: { item: NotificationItem, onClick: () => void }) {
  const isUnread = !item.readAt;
  
  return (
    <div className="group flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 transition-colors relative">
      <Link
        // @ts-expect-error dynamic href
        href={item.targetHref}
        onClick={onClick}
        className="absolute inset-0 z-0 rounded-lg"
        aria-label={item.title}
      />

      <div className="relative w-14 h-14 shrink-0 pointer-events-none z-10">
        <div className="w-14 h-14 rounded-full overflow-hidden bg-[#3a3b3c] flex items-center justify-center text-xl font-bold">
          {item.actorAvatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={item.actorAvatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            item.actorName ? item.actorName.charAt(0).toUpperCase() : <BellIcon />
          )}
        </div>
        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#2d88ff] border-[3px] border-[#242526] flex items-center justify-center text-white">
          {getKindIcon(item.kind)}
        </div>
      </div>
      
      <div className="flex-1 min-w-0 pr-2 pointer-events-none z-10">
        <p className="text-[15px] text-[#e4e6eb] leading-[1.3] line-clamp-3">
          {item.actorName && <span className="font-semibold">{item.actorName}</span>}{" "}
          {formatNotificationBody(item.body) || item.title}
        </p>
        <span className={`text-[13px] ${isUnread ? 'text-[#2d88ff] font-semibold' : 'text-[#b0b3b8]'}`}>
          {formatRelativeTime(item.createdAt)}
        </span>
      </div>

      <div className="relative z-20 mr-1 shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <ReadAloudButton textToRead={`${item.actorName ? item.actorName + ' ' : ''}${formatNotificationBody(item.body) || item.title}`} />
      </div>

      {isUnread && (
        <div className="w-3 h-3 rounded-full bg-[#2d88ff] shrink-0 pointer-events-none z-10 mr-1"></div>
      )}
    </div>
  );
}
