"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { CallingOverlay } from "@/components/meetings/CallingOverlay";
import { endMeeting } from "@/lib/meetings/actions";

type MeetingPageClientProps = {
  meetingId: string;
  roomId: string;
  displayName: string;
  email: string;
  meetingType: string;
  isHost: boolean;
  jwt?: string | null;
};

export function MeetingPageClient({
  meetingId,
  roomId,
  displayName,
  email,
  meetingType,
  isHost,
  jwt,
}: MeetingPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleLeave = async () => {
    if (meetingType === "call") {
      await endMeeting(meetingId);
    }
    const returnTo = searchParams.get("returnTo");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router.replace((returnTo || "/meetings") as any);
  };

  return (
    <div className="h-dvh w-full relative">
      {meetingType === "call" && isHost && <CallingOverlay meetingId={meetingId} />}
      <MeetingRoom
        roomId={roomId}
        displayName={displayName}
        email={email}
        jwt={jwt}
        onLeave={handleLeave}
        controls={{
          isHost,
          onEndMeeting: async () => {
            await endMeeting(meetingId);
          }
        }}
      />
    </div>
  );
}