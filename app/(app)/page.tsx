import { getAccessState } from "@/lib/auth/access";
import { getNeedsAttention } from "@/lib/dashboard/overview";
import {
  getClientBookings,
  getFollowUps,
  getNotifications,
  getRecentChats,
  getTeamMembers,
  getUpcomingMeetings,
} from "@/lib/dashboard/queries";
import { touchLastSeen } from "@/lib/dashboard/presence";
import { NeedsAttentionBand } from "@/components/dashboard/NeedsAttentionBand";
import { UpcomingMeetings } from "@/components/dashboard/UpcomingMeetings";
import { ClientBookings } from "@/components/dashboard/ClientBookings";
import { RecentChats } from "@/components/dashboard/RecentChats";
import { FollowUps } from "@/components/dashboard/FollowUps";
import { Team } from "@/components/dashboard/Team";
import { Notifications } from "@/components/dashboard/Notifications";
import { StartMeeting } from "@/components/dashboard/StartMeeting";

/**
 * The Robots Helper Dashboard — Module 2.
 *
 * "Show me what is happening and what needs my attention" (spec §20) is the whole job.
 * Every section below reads the SIGNED-IN user's own data through lib/dashboard/* —
 * nothing here is hard-coded, and nothing here can show one user another user's rows:
 * that is RLS's job, proven directly in tests/policy/dashboard.test.ts, not this page's.
 */
export default async function DashboardPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { viewer, membership } = access;

  // Presence (spec §10) is derived from this timestamp, never set by hand. Awaited
  // before the reads below so a first-ever visit can immediately read back as
  // "Available" rather than "Offline" for one render.
  await touchLastSeen(viewer.userId);

  const [attention, meetings, bookings, chats, followUps, notifications, team] = await Promise.all([
    getNeedsAttention(membership.orgId, viewer.userId),
    getUpcomingMeetings(viewer.userId),
    getClientBookings(membership.orgId),
    getRecentChats(viewer.userId),
    getFollowUps(membership.orgId),
    getNotifications(viewer.userId),
    getTeamMembers(viewer.userId),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {viewer.fullName ? `Welcome, ${viewer.fullName.split(" ")[0]}` : "Welcome"}
        </h1>
        <p className="text-lg text-muted">{membership.orgName}</p>
      </header>

      <NeedsAttentionBand items={attention} />

      {/*
        Start Meeting appears twice in markup, never twice on screen: `md:hidden` shows
        it right after Needs Attention on phone (spec §15 — the prominent action must
        not sink to the bottom of a long single-column scroll); `hidden md:block` shows
        the same component at the top of the right column from tablet width up.
      */}
      <div className="md:hidden">
        <StartMeeting />
      </div>

      <div className="grid gap-6 md:grid-cols-[2fr_1fr] md:items-start">
        <div className="flex flex-col gap-6">
          <UpcomingMeetings meetings={meetings} />
          <ClientBookings bookings={bookings} />
          <RecentChats chats={chats} />
          <FollowUps followUps={followUps} />
        </div>

        <div className="flex flex-col gap-6">
          <div className="hidden md:block">
            <StartMeeting />
          </div>
          <Team members={team} />
          <Notifications notifications={notifications} />
        </div>
      </div>
    </div>
  );
}
