import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import { notFound } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { getMeetingInfo } from "@/lib/meetings/queries";
import { generateJaasJwt } from "@/lib/meetings/jaas-jwt";
import { dailyMemberMeetingSelected } from "@/lib/daily/selection";
import { createClient } from "@/lib/supabase/server";
import { MeetingPageClient } from "./MeetingPageClient";
import type { Metadata } from "next";

import Link from "next/link";
import { PhoneIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Meeting" };

export default async function MeetingPage(props: {
  params: Promise<{ meetingId: string }>;
}) {
  const params = await props.params;
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const meeting = await getMeetingInfo(params.meetingId);

  // If the meeting doesn't exist or RLS denies access
  if (!meeting) {
    notFound();
  }

  const isExpired = getMeetingDisplayStatus(meeting) === "past";
  const isEnded =
    isExpired ||
    meeting.status === "ended" ||
    meeting.status === "cancelled" ||
    meeting.status === "declined" ||
    meeting.status === "missed" ||
    Boolean(meeting.endedAt);

  if (isEnded) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-500/20 text-red-400 mb-6 border border-red-500/30">
          <PhoneIcon width={36} height={36} className="rotate-[135deg]" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight mb-2">{isExpired ? "Meeting Expired" : "Meeting Concluded"}</h1>
        <p className="text-slate-400 max-w-md mb-8">
          This meeting ({meeting.title}) has already concluded and is no longer joinable.
        </p>
        <Link
          href="/meetings"
          className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium px-6 py-3 border border-slate-700 transition-colors"
        >
          Back to Meetings
        </Link>
      </div>
    );
  }

  // Determine display name
  const displayName = access.viewer.fullName || access.viewer.email;

  // Generate JaaS JWT if configured
  const canModerate = meeting.hostId === access.viewer.userId ||
    (meeting.meetingType === "client" && ["primary_admin", "administrator", "team_leader"].includes(access.membership.role));
  const dailySelected = await dailyMemberMeetingSelected(await createClient(), meeting.orgId, meeting.id,
    { id: meeting.id, org_id: meeting.orgId, meeting_type: meeting.meetingType, host_id: meeting.hostId });
  const jaasJwt = dailySelected ? null : generateJaasJwt({
    roomId: meeting.roomId,
    user: {
      id: access.viewer.userId,
      name: displayName,
      email: access.viewer.email,
      isModerator: canModerate,
    },
  });
  if (!dailySelected && process.env.NEXT_PUBLIC_JAAS_APP_ID && !jaasJwt) {
    return <main className="flex min-h-dvh items-center justify-center p-6"><p role="alert" className="text-base">The meeting service is unavailable. Please contact your administrator.</p></main>;
  }

  return (
    <MeetingPageClient
      dailyEndpoint={dailySelected ? `/api/meetings/${meeting.id}/conference` : undefined}
      meetingId={meeting.id}
      roomId={meeting.roomId}
      displayName={displayName}
      email={access.viewer.email}
      meetingType={meeting.meetingType}
      meetingStatus={meeting.status}
      isHost={canModerate}
      jwt={jaasJwt}
    />
  );
}
