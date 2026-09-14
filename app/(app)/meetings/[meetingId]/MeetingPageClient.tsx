"use client";

import { useRouter } from "next/navigation";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { CallingOverlay } from "@/components/meetings/CallingOverlay";
import { endMeeting } from "@/lib/meetings/actions";

type MeetingPageClientProps = {
  meetingId: string;
  roomId: string;
  displayName: string;
  meetingType: string;
  isHost: boolean;
};

export function MeetingPageClient({
  meetingId,
  roomId,
  displayName,
  meetingType,
  isHost,
}: MeetingPageClientProps) {
  const router = useRouter();

  const handleLeave = () => {
    router.replace("/meetings");
  };

  return (
    <div className="h-[calc(100vh-6rem)] w-full relative">
      {meetingType === "call" && isHost && <CallingOverlay meetingId={meetingId} />}
      <MeetingRoom
        roomId={roomId}
        displayName={displayName}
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