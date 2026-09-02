import type { ComponentType } from "react";
import { DashboardCard, EmptyState } from "./DashboardCard";
import { BellIcon, ChatIcon, CheckCircleIcon, MeetingIcon, PaperclipIcon } from "@/components/icons";
import { formatRelativeTime } from "@/lib/dashboard/format";
import type { DashboardNotification, NotificationKind } from "@/lib/dashboard/types";

const KIND_ICON: Record<NotificationKind, ComponentType<{ className?: string }>> = {
  client_booking: BellIcon,
  message: ChatIcon,
  meeting_soon: MeetingIcon,
  file: PaperclipIcon,
  follow_up: CheckCircleIcon,
};

/** Spec §11 — the most important/recent notifications only, not the full engine. */
export function Notifications({ notifications }: { notifications: DashboardNotification[] }) {
  return (
    <DashboardCard
      title="Notifications"
      icon={<BellIcon />}
      action={{ href: "/notifications", label: "View all" }}
    >
      {notifications.length === 0 ? (
        <EmptyState>No notifications.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {notifications.map((notification) => {
            const KindIcon = KIND_ICON[notification.kind];
            const isUnread = notification.readAt === null;
            return (
              <li
                key={notification.id}
                className="flex items-start gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0"
              >
                <span aria-hidden="true" className="mt-0.5 text-muted">
                  <KindIcon />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className={isUnread ? "text-base font-semibold" : "text-base text-muted"}>
                    {notification.title}
                  </span>
                  <span className="text-base text-muted">{formatRelativeTime(notification.createdAt)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}
