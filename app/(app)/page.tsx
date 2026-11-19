import type { Route } from "next";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { getFollowUps, getRecentChats, getUpcomingMeetings, getActiveTeamMeetings } from "@/lib/dashboard/queries";
import { getUpcomingClientMeetings } from "@/lib/meetings/queries";
import { getRecentQuotesForDashboard } from "@/lib/quotes/queries";
import { formatDueDate, formatMeetingTime } from "@/lib/dashboard/format";
import { formatMessagePreview } from "@/lib/chat/format";
import { getMyNotifications } from "@/lib/notifications/queries";
import { formatRelativeTime, formatNotificationBody } from "@/lib/notifications/types";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import {
  BellIcon,
  ChatIcon,
  CheckCircleIcon,
  MeetingIcon,
  QuoteIcon,
  UsersIcon,
} from "@/components/icons";

/**
 * The Robots Helper home — a grid of six equal cards, two per row:
 *   Chats · Meetings
 *   Teams · Notification
 *   Follow-ups · Quotes
 *
 * TEMPORARY DATA: Quotes and Notification below are still hand-written sample rows, not
 * live queries — each exists so the card keeps the same size as its live siblings until
 * that section is actually built. Meetings, Teams, Follow-ups and, since Module 4,
 * Chats all read the signed-in user's own data (getRecentChats — the same query Module 2
 * wrote and never wired up, now that there is a real Chat module for it to preview).
 *
 * Meetings, Notification, Teams and Chats each have a real page to go to — the whole card
 * box is the link (no separate "View all" / "Manage" text), per feedback: a big target
 * beats a small one for a reader with low vision. Follow-ups and Quotes have no page yet,
 * so they stay plain, non-clickable boxes.
 *
 * Every card renders the same shape — a four-item list of `primary` + `secondary` — and
 * DashboardCard pins the box to a fixed height (`sm:h-80`), so the six cards are exactly
 * one size on desktop and tablet.
 */

// Quotes and Notification: Notification is still hand-written sample rows pending its own
// build, while Quotes is now wired to live motivational quotes in Module 5/Quotes.

/** One row shape for every card, so all six fill to the same height. */
function CardList({ rows }: { rows: { primary: string; secondary: string }[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-3">
      {rows.map((row, index) => (
        <li
          key={`${row.primary}:${row.secondary}:${index}`}
          className="flex min-w-0 flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
        >
          <span className="truncate text-base font-medium">{row.primary}</span>
          <span className="truncate text-base text-muted">{row.secondary}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function HomePage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { viewer, membership } = access;
  const supabase = await createClient();

  // Launch ALL data fetches in parallel — previously teams ran first (waterfall),
  // then the rest. This single Promise.all cuts the total wait roughly in half.
  const [
    { data: teamRowsRaw },
    { data: teamMemberRows },
    meetings,
    followUps,
    recentChats,
    notifications,
    activeTeamMeetings,
    clientMeetings,
    recentQuotes,
  ] = await Promise.all([
    supabase
      .from("teams")
      .select("id, name")
      .eq("org_id", membership.orgId)
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("team_members")
      .select("team_id")
      .is("removed_at", null),
    getUpcomingMeetings(viewer.userId, 4),
    getFollowUps(membership.orgId, 4),
    getRecentChats(viewer.userId, 4),
    getMyNotifications(4),
    getActiveTeamMeetings(viewer.userId),
    getUpcomingClientMeetings(),
    getRecentQuotesForDashboard(membership.orgId, 4),
  ]);

  // Derive team member counts in JS (pure compute, no extra round trips).
  const teamCounts = new Map<string, number>();
  for (const row of teamMemberRows ?? []) {
    teamCounts.set(row.team_id, (teamCounts.get(row.team_id) ?? 0) + 1);
  }
  const teamRows = (teamRowsRaw ?? [])
    .map((t) => ({ name: t.name, count: teamCounts.get(t.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 4)
    .map((t) => ({
      primary: t.name,
      secondary: `${t.count} ${t.count === 1 ? "member" : "members"}`,
    }));

  const chatRows = recentChats
    .filter((chat) => chat.body !== null)
    .map((chat) => ({
      primary: chat.senderName ?? "Someone",
      secondary: `“${formatMessagePreview(chat.body)}”`,
    }));

  const formattedClientMeetings = clientMeetings.map((m) => {
    let statusLabel = "";
    if (m.status === "waiting") statusLabel = "Guest Waiting";
    else if (m.status === "in_progress") statusLabel = "In Progress";
    
    return {
      primary: m.clientName ?? m.title,
      secondary: [
        m.clientCompany ?? "No Company", 
        m.startsAt ? formatMeetingTime(m.startsAt) : "No time set",
        statusLabel
      ].filter(Boolean).join(" · "),
    };
  });

  const internalMeetings = [...new Map([...activeTeamMeetings, ...meetings].map((meeting) => [meeting.id, meeting])).values()];
  const formattedInternalMeetings = internalMeetings.map((m) => ({
    primary: m.clientName ?? m.title,
    secondary: [m.companyName, m.startsAt ? formatMeetingTime(m.startsAt) : "No time set", m.purpose].filter(Boolean).join(" · "),
  }));

  const meetingRows = [...formattedClientMeetings, ...formattedInternalMeetings].slice(0, 4);

  const followUpRows = followUps.map((f) => ({
    primary: f.companyName ?? f.clientName,
    secondary: `${f.label} · ${formatDueDate(f.dueOn)}`,
  }));

  const notificationRows = notifications.slice(0, 4).map((n) => ({
    primary: n.title,
    secondary: [formatNotificationBody(n.body), formatRelativeTime(n.createdAt)].filter(Boolean).join(" · "),
  }));

  const quoteRows = recentQuotes.map((q) => ({
    primary: q.attribution ? `“${q.content}” — ${q.attribution}` : `“${q.content}”`,
    secondary: `Posted by ${q.authorName} · ${formatRelativeTime(q.createdAt)}`,
  }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <h1 className="text-3xl font-bold uppercase tracking-wide text-text mt-4">Dashboard</h1>
      
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
        <DashboardCard 
          title="Chats" 
          icon={<ChatIcon />} 
          accent="chats" 
          href="/chats"
          readAloudText={chatRows.length === 0 ? "No conversations yet." : `Chats. ${chatRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {chatRows.length === 0 ? (
            <p className="text-base text-muted">No conversations yet.</p>
          ) : (
            <CardList rows={chatRows} />
          )}
        </DashboardCard>

        <DashboardCard 
          title="Meetings" 
          icon={<MeetingIcon />} 
          accent="meetings" 
          href="/meetings"
          readAloudText={meetingRows.length === 0 ? "No upcoming meetings." : `Meetings. ${meetingRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {meetingRows.length === 0 ? (
            <p className="text-base text-muted">No upcoming meetings.</p>
          ) : (
            <CardList rows={meetingRows} />
          )}
        </DashboardCard>

        <DashboardCard 
          title="Teams" 
          icon={<UsersIcon />} 
          accent="teams" 
          href="/teams"
          readAloudText={teamRows.length === 0 ? "No teams yet." : `Teams. ${teamRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {teamRows.length === 0 ? (
            <p className="text-base text-muted">No teams yet.</p>
          ) : (
            <CardList rows={teamRows} />
          )}
        </DashboardCard>

        <DashboardCard 
          title="Notification" 
          icon={<BellIcon />} 
          accent="notification" 
          href="/notifications"
          readAloudText={notificationRows.length === 0 ? "No notifications yet." : `Notifications. ${notificationRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {notificationRows.length === 0 ? (
            <p className="text-base text-muted">No notifications yet.</p>
          ) : (
            <CardList rows={notificationRows} />
          )}
        </DashboardCard>

        <DashboardCard 
          title="Follow-ups" 
          icon={<CheckCircleIcon />} 
          accent="followups"
          readAloudText={followUpRows.length === 0 ? "No active follow-ups." : `Follow-ups. ${followUpRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {followUpRows.length === 0 ? (
            <p className="text-base text-muted">No active follow-ups.</p>
          ) : (
            <CardList rows={followUpRows} />
          )}
        </DashboardCard>

        <DashboardCard 
          title="Quotes" 
          icon={<QuoteIcon />} 
          accent="quotes"
          href={"/quotes" as Route}
          readAloudText={quoteRows.length === 0 ? "No motivational quotes yet." : `Quotes. ${quoteRows.map(r => `${r.primary}. ${r.secondary}`).join(". ")}`}
        >
          {quoteRows.length === 0 ? (
            <p className="text-base text-muted">No motivational quotes yet. Tap to post one.</p>
          ) : (
            <CardList rows={quoteRows} />
          )}
        </DashboardCard>
      </div>
    </div>
  );
}
