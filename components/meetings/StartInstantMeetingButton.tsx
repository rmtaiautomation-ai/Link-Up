"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { PhoneIcon } from "@/components/icons";
import { createInstantMeeting } from "@/lib/meetings/actions";

export function StartInstantMeetingButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleStart = () => {
    startTransition(async () => {
      const res = await createInstantMeeting();
      if (res.ok && res.data) {
        router.push(`/meetings/${res.data.meetingId}`);
      } else if (!res.ok) {
        alert(res.error || "Failed to start meeting");
      }
    });
  };

  return (
    <Button
      onClick={handleStart}
      disabled={isPending}
      className="w-full justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
      // Stop the click from bubbling up to the dashboard card which is a link
      onPointerDown={(e) => e.stopPropagation()}
      onClickCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
        handleStart();
      }}
    >
      <PhoneIcon width={16} height={16} />
      {isPending ? "Starting..." : "Start Instant Meeting"}
    </Button>
  );
}