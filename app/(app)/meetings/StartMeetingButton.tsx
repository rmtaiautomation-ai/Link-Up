"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { createInstantMeeting } from "@/lib/meetings/actions";

export function StartMeetingButton() {
  const router = useRouter();
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    setIsStarting(true);
    setError(null);
    const result = await createInstantMeeting();
    
    if (!result.ok) {
      setError(result.error || "Failed to start meeting.");
      setIsStarting(false);
      return;
    }

    if (result.data) {
      router.push(`/meetings/${result.data.meetingId}` as Route);
    }
  };

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={handleStart}
        disabled={isStarting}
        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center min-w-[140px]"
      >
        {isStarting ? "Starting..." : "Start Meeting"}
      </button>
      {error && <p className="text-red-400 text-xs mt-2">{error}</p>}
    </div>
  );
}