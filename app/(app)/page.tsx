import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { getNotifications, getRecentChats, getUpcomingMeetings } from "@/lib/dashboard/queries";
import { touchLastSeen } from "@/lib/dashboard/presence";
import { formatMeetingTime, formatRelativeTime } from "@/lib/dashboard/format";
import { DashboardCard, EmptyState } from "@/components/dashboard/DashboardCard";
import {
  AnnouncementIcon,
  BellIcon,
  ChatIcon,
  MeetingIcon,
  PhoneIcon,
  QuoteIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/icons";

/**
 * The Robots Helper home — a plain grid of cards, nothing more.
 *
 * Every card is the SAME shape (`DashboardCard`): a title, an icon, and either a short
 * preview of the signed-in user's own data or an honest "Coming soon." Cards with a real
 * page behind them link to it; the rest do not pretend to.
 *
 * The four "Teams" sub-items and the Announcements / Quotes cards are named-but-not-built
 * on purpose — the home screen shows the whole shape of the app, and says plainly which
 * parts are not ready.
 */
export default async function HomePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { viewer, membership } = access;

  // Presence (spec §10) is derived from this timestamp, never set by hand. Kept even
  // though the Teams card does not show presence yet: it is cheap, and it means the
  // Team feature has fresh data the day it is built.
  await touchLastSeen(viewer.userId);

  // Capped to what fits one fixed-height card. The full list lives behind each card's
  // "View all" link.
  const [chats, notifications, meetings] = await Promise.all([
    getRecentChats(viewer.userId, 3),
    getNotifications(viewer.userId, 3),
    getUpcomingMeetings(viewer.userId, 3),
  ]);

  const TEAM_SECTIONS = ["RH Teams", "Support", "Build Match", "Video Editor"];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to Robots Helper</h1>
        <p className="text-lg text-muted">{membership.orgName}</p>
      </header>

      {/*
        Every card is the same fixed size (`sm:h-72`) so the grid reads as one tidy set,
        not seven boxes of different heights. Content that would run past that height is
        clipped (`overflow-hidden`) — the full list is always one click away on the card's
        own page.
      */}
      <div className="grid gap-6 sm:grid-cols-2">
        <DashboardCard
          title="Chats"
          icon={<ChatIcon />}
          action={{ href: "/chats", label: "View Chats" }}
          className="overflow-hidden sm:h-72"
        >
          {chats.length === 0 ? (
            <EmptyState>No recent conversations.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {chats.map((chat) => (
                <li
                  key={chat.conversationId}
                  className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
                >
                  <span className="text-base font-medium">
                    {chat.senderName ?? chat.title ?? "Conversation"}
                  </span>
                  {chat.body && (
                    <span className="truncate text-base text-muted">&ldquo;{chat.body}&rdquo;</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>

        <DashboardCard title="Announcements" icon={<AnnouncementIcon />} className="overflow-hidden sm:h-72">
          <EmptyState>Coming soon.</EmptyState>
        </DashboardCard>

        <DashboardCard title="Quotes" icon={<QuoteIcon />} className="overflow-hidden sm:h-72">
          <EmptyState>Coming soon.</EmptyState>
        </DashboardCard>

        <DashboardCard
          title="Notification"
          icon={<BellIcon />}
          action={{ href: "/notifications", label: "View all" }}
          className="overflow-hidden sm:h-72"
        >
          {notifications.length === 0 ? (
            <EmptyState>No notifications.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {notifications.map((notification) => (
                <li
                  key={notification.id}
                  className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
                >
                  <span
                    className={
                      notification.readAt === null
                        ? "text-base font-semibold"
                        : "text-base text-muted"
                    }
                  >
                    {notification.title}
                  </span>
                  <span className="text-base text-muted">
                    {formatRelativeTime(notification.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>

        <DashboardCard title="Teams" icon={<UsersIcon />} className="overflow-hidden sm:h-72">
          <ul className="flex flex-col gap-3">
            {TEAM_SECTIONS.map((name) => (
              <li
                key={name}
                className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0"
              >
                <span className="text-base font-medium">{name}</span>
                <span className="text-base text-muted">Coming soon</span>
              </li>
            ))}
          </ul>
        </DashboardCard>

        <DashboardCard
          title="Meetings"
          icon={<MeetingIcon />}
          action={{ href: "/meetings", label: "View Meetings" }}
          className="overflow-hidden sm:h-72"
        >
          {meetings.length === 0 ? (
            <EmptyState>No upcoming meetings.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {meetings.map((meeting) => (
                <li
                  key={meeting.id}
                  className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
                >
                  <span className="text-base font-medium">
                    {meeting.clientName ?? meeting.title}
                  </span>
                  <span className="text-base text-muted">
                    {[meeting.companyName, formatMeetingTime(meeting.startsAt), meeting.purpose]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/meetings"
            className="inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-[var(--radius-control)] bg-accent px-5 text-base font-semibold text-accent-fg hover:bg-accent-hover"
          >
            <PhoneIcon />
            Start Meeting
          </Link>
        </DashboardCard>

        <DashboardCard
          title="Settings"
          icon={<SettingsIcon />}
          action={{ href: "/settings", label: "Open" }}
          className="overflow-hidden sm:col-span-2 sm:h-72"
        >
          <EmptyState>Your account, appearance, and sign out.</EmptyState>
        </DashboardCard>
      </div>
    </div>
  );
}
