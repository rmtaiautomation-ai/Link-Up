"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  type NotificationItem,
  type NotificationPreferences,
  formatRelativeTime,
  formatNotificationBody,
  getNotificationTargetHref,
} from "@/lib/notifications/types";
import {
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/notifications/actions";
import { NotificationPreferencesCard } from "./NotificationPreferencesCard";
import {
  BellIcon,
  ChatIcon,
  MeetingIcon,
  SettingsIcon,
  CheckCircleIcon,
  PhoneIcon,
} from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { useOnlineStatus } from "@/lib/use-online-status";

type Props = {
  initialNotifications: NotificationItem[];
  viewerId: string;
  initialPreferences: NotificationPreferences;
};

export function NotificationList({
  initialNotifications,
  viewerId,
  initialPreferences,
}: Props) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    initialNotifications.filter(
      (n) => !n.body || (!n.body.trim().startsWith('{"event":') && !n.body.trim().startsWith("{'event':"))
    )
  );
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [showPreferences, setShowPreferences] = useState(false);
  const [pending, startTransition] = useTransition();

  // Offline detection & reconnect state (spec §15)
  const isOnline = useOnlineStatus();

  useEffect(() => {
    function handleOnline() {
      router.refresh();
    }

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [router]);

  // Realtime subscription (spec §8)
  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`notifications_realtime:${viewerId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewerId}`,
        },
        async (payload) => {
          const row = payload.new;
          if (row.body && (String(row.body).trim().startsWith('{"event":') || String(row.body).trim().startsWith("{'event':"))) {
            return;
          }
          const incoming: NotificationItem = {
            id: row.id,
            orgId: row.org_id,
            userId: row.user_id,
            kind: row.kind,
            title: row.title,
            body: row.body,
            actorId: row.actor_id,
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

          setNotifications((prev) =>
            prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewerId}`,
        },
        (payload) => {
          const updated = payload.new;
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === updated.id
                ? {
                    ...n,
                    readAt: updated.read_at,
                  }
                : n,
            ),
          );
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [viewerId]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.readAt).length,
    [notifications],
  );

  const displayedNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.readAt);
    }
    return notifications;
  }, [notifications, filter]);

  function handleMarkAllAsRead() {
    // Optimistic update
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));

    startTransition(async () => {
      await markAllNotificationsRead();
      router.refresh();
    });
  }

  function handleItemClick(item: NotificationItem) {
    if (!item.readAt) {
      // Optimistic update
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, readAt: now } : n)),
      );
      void markNotificationRead(item.id);
    }
  }

  function getKindIcon(kind: NotificationItem["kind"]) {
    switch (kind) {
      case "message":
      case "team_message":
        return <ChatIcon />;
      case "meeting_soon":
        return <MeetingIcon />;
      case "client_booking":
      case "follow_up":
        return <CheckCircleIcon />;
      case "missed_call":
      case "incoming_call":
        return <PhoneIcon />;
      default:
        return <BellIcon />;
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Offline banner (spec §15) */}
      {!isOnline && (
        <div
          id="offline-banner"
          role="alert"
          className="flex items-center justify-between rounded-[var(--radius-control)] border border-warning bg-warning/10 p-3 text-sm text-warning"
        >
          <span>You are currently offline. New notifications will sync once reconnected.</span>
          <span className="font-semibold uppercase tracking-wider text-xs">Offline</span>
        </div>
      )}

      {/* Preferences panel (expandable) */}
      {showPreferences && (
        <NotificationPreferencesCard
          preferences={initialPreferences}
          onClose={() => setShowPreferences(false)}
        />
      )}

      {/* Header controls & actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-[var(--radius-control)] border border-border bg-surface p-1">
            <button
              type="button"
              id="filter-all"
              onClick={() => setFilter("all")}
              className={`rounded-[calc(var(--radius-control)-2px)] px-3 py-1.5 text-sm font-medium transition-colors ${
                filter === "all"
                  ? "bg-surface-raised text-text shadow-xs"
                  : "text-muted hover:text-text"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              id="filter-unread"
              onClick={() => setFilter("unread")}
              className={`rounded-[calc(var(--radius-control)-2px)] px-3 py-1.5 text-sm font-medium transition-colors ${
                filter === "unread"
                  ? "bg-surface-raised text-text shadow-xs"
                  : "text-muted hover:text-text"
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              id="mark-all-read-btn"
              disabled={pending}
              onClick={handleMarkAllAsRead}
              className="flex h-10 items-center justify-center rounded-[var(--radius-control)] border border-border px-3 text-sm font-medium text-muted hover:bg-surface hover:text-text focus:outline-hidden focus:ring-2 focus:ring-primary"
            >
              Mark all as read
            </button>
          )}

          <button
            type="button"
            id="toggle-preferences-btn"
            aria-label="Notification Preferences"
            onClick={() => setShowPreferences((v) => !v)}
            className={`flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface hover:text-text focus:outline-hidden focus:ring-2 focus:ring-primary ${
              showPreferences ? "bg-surface text-text" : ""
            }`}
          >
            <SettingsIcon />
          </button>
        </div>
      </div>

      {/* Notifications feed (spec §3, §4, §5) */}
      {displayedNotifications.length === 0 ? (
        <div
          id="empty-notifications"
          className="flex min-h-[220px] flex-col items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center"
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-raised text-muted">
            <BellIcon />
          </div>
          <h3 className="text-base font-semibold text-text">No notifications</h3>
          <p className="text-sm text-muted">
            {filter === "unread"
              ? "You're all caught up! No unread notifications."
              : "No activity to report yet."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3" role="feed" aria-label="Notifications">
          {displayedNotifications.map((item) => {
            const isUnread = !item.readAt;
            const fullDate = new Date(item.createdAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            });

            return (
              <Link
                key={item.id}
                // @ts-expect-error - Next.js Route type is too strict for dynamic URLs
                href={item.targetHref}
                onClick={() => handleItemClick(item)}
                id={`notification-item-${item.id}`}
                className={`group relative flex items-start gap-4 rounded-[var(--radius-card)] border p-4 transition-all duration-150 hover:shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary ${
                  isUnread
                    ? "border-primary/40 border-l-4 border-l-primary bg-surface-raised"
                    : "border-border border-l-4 border-l-transparent bg-surface hover:bg-surface-raised"
                }`}
              >
                {/* Kind or Actor Avatar */}
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    isUnread
                      ? "bg-primary/10 text-primary"
                      : "bg-surface-raised text-muted"
                  }`}
                >
                  {getKindIcon(item.kind)}
                </div>

                {/* Content */}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`truncate text-base ${
                        isUnread ? "font-bold text-text" : "font-medium text-text/80"
                      }`}
                    >
                      {item.title}
                    </span>

                    <span
                      title={fullDate}
                      className="shrink-0 text-xs text-muted whitespace-nowrap"
                    >
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>

                  {item.body && (
                    <p
                      className={`line-clamp-2 text-sm ${
                        isUnread ? "text-text" : "text-muted"
                      }`}
                    >
                      {formatNotificationBody(item.body)}
                    </p>
                  )}
                </div>

                <div className="absolute right-10 top-1/2 -translate-y-1/2 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <ReadAloudButton textToRead={`${item.title}. ${item.body ? formatNotificationBody(item.body) : ""}`} />
                </div>

                {/* Unread dot indicator (spec §5) */}
                {isUnread && (
                  <div className="flex h-10 items-center pr-1">
                    <span
                      title="Unread"
                      className="h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-primary/20"
                    />
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
