"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { PhoneIcon } from "@/components/icons";

export function TeamMeetingNotice({ teamId }: { teamId: string }) {
  const [activeMeetingId, setActiveMeetingId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    
    async function load() {
      // Only show meetings created in the last 12 hours to avoid stuck notifications
      // if a meeting was never explicitly ended by the host.
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
      const { data } = await supabase
        .from("meetings")
        .select("id")
        .eq("team_id", teamId)
        .eq("status", "active")
        .gte("created_at", twelveHoursAgo)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (data) {
        setActiveMeetingId(data.id as string);
      } else {
        setActiveMeetingId(null);
      }
    }
    load();

    const channel = supabase
      .channel(`team_meetings:${teamId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "meetings",
          filter: `team_id=eq.${teamId}`,
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [teamId]);

  if (!activeMeetingId) return null;

  return (
    <div className="mx-6 mt-4 flex items-center justify-between rounded-lg bg-blue-600/10 px-4 py-3 border border-blue-600/20">
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white animate-pulse">
          <PhoneIcon width={16} height={16} />
        </span>
        <div>
          <p className="text-sm font-medium text-blue-600 dark:text-blue-400">Team meeting in progress</p>
          <p className="text-xs text-chat-surface-muted">Join the meeting to participate</p>
        </div>
      </div>
      <Link
        href={`/meetings/${activeMeetingId}`}
        className="rounded-full bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
      >
        Join
      </Link>
    </div>
  );
}