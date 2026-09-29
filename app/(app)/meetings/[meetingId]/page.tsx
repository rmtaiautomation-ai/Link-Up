import { notFound } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { getMeetingInfo } from "@/lib/meetings/queries";
import { generateJaasJwt } from "@/lib/meetings/jaas-jwt";
import { MeetingPageClient } from "./MeetingPageClient";
import type { Metadata } from "next";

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

  // Determine display name
  const displayName = access.viewer.fullName || access.viewer.email;

  // Generate JaaS JWT if configured
  const jaasJwt = generateJaasJwt({
    roomId: meeting.roomId,
    user: {
      id: access.viewer.userId,
      name: displayName,
      email: access.viewer.email,
      isModerator: true,
    },
  });

  return (
    <MeetingPageClient
      meetingId={meeting.id}
      roomId={meeting.roomId}
      displayName={displayName}
      email={access.viewer.email}
      meetingType={meeting.meetingType}
      isHost={meeting.hostId === access.viewer.userId}
      jwt={jaasJwt}
    />
  );
}