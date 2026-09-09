import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getMyNotifications, getNotificationPreferences } from "@/lib/notifications/queries";
import { NotificationList } from "@/components/notifications/NotificationList";

export const metadata: Metadata = {
  title: "Notifications — Robots Helper",
  description: "View and manage your real-time notifications and alerts.",
};

/**
 * Notifications screen — Module 5 (spec §1, §3, §4, §5).
 *
 * Real-time notifications feed displaying alerts for chat messages, team messages,
 * upcoming meetings, and client bookings. Supports optimistic read-marking,
 * filtering, and personalized preference management.
 */
export default async function NotificationsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const [notifications, preferences] = await Promise.all([
    getMyNotifications(100),
    getNotificationPreferences(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-text sm:text-4xl">
          Notifications
        </h1>
        <p className="text-base text-muted">
          Stay informed on messages, meetings, and team updates.
        </p>
      </header>

      <NotificationList
        initialNotifications={notifications}
        viewerId={access.viewer.userId}
        initialPreferences={preferences}
      />
    </div>
  );
}
