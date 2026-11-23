"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { PhoneIcon } from "@/components/icons";

export function TeamMeetingNotice({
  teamId,
  otherUserId,
  onActiveMeetingChange,
}: {
  teamId?: string;
  otherUserId?: string;
  onActiveMeetingChange?: (meetingId: string | null) => void;
}) {
  const [activeMeeting, setActiveMeeting] = useState<{ id: string; hostName?: string | null } | null>(null);

  const load = useCallback(async () => {
    if (!teamId && !otherUserId) {
      setActiveMeeting(null);
      onActiveMeetingChange?.(null);
      return;
    }

    const supabase = createClient();
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

    if (otherUserId) {
      // Direct call: only match active/ringing calls that involve otherUserId
      const { data: signal } = await supabase
        .from("call_signals")
        .select("meeting_id, caller_id, callee_id, meeting:meetings!meeting_id(id, status, ended_at, host:profiles!host_id(full_name))")
        .in("status", ["ringing", "answered"])
        .or(`caller_id.eq.${otherUserId},callee_id.eq.${otherUserId}`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (signal && signal.meeting) {
        const m = Array.isArray(signal.meeting) ? signal.meeting[0] : signal.meeting;
        if (m && (m.status === "active" || m.status === "ringing") && !m.ended_at) {
          const host = Array.isArray(m.host) ? m.host[0] : m.host;
          const hostName = (host as { full_name?: string })?.full_name ?? null;
          setActiveMeeting({ id: m.id as string, hostName });
          onActiveMeetingChange?.(m.id as string);
          return;
        }
      }
      setActiveMeeting(null);
      onActiveMeetingChange?.(null);
      return;
    }

    // Team meeting: match active meeting for this team
    const { data } = await supabase
      .from("meetings")
      .select("id, status, host:profiles!host_id(full_name)")
      .in("status", ["active", "ringing"])
      .gte("created_at", threeHoursAgo)
      .is("ended_at", null)
      .eq("team_id", teamId!)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      const host = Array.isArray(data.host) ? data.host[0] : data.host;
      const hostName = (host as { full_name?: string })?.full_name ?? null;
      const meetingInfo = { id: data.id as string, hostName };
      setActiveMeeting(meetingInfo);
      onActiveMeetingChange?.(data.id as string);
    } else {
      setActiveMeeting(null);
      onActiveMeetingChange?.(null);
    }
  }, [teamId, otherUserId, onActiveMeetingChange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const pollInterval = setInterval(load, 3000);

    const supabase = createClient();
    const channel = supabase
      // Supabase reuses channels by name. Separate mounted notices must not add
      // callbacks to an already-subscribed channel or remove each other's feed.
      .channel(`meetings_notice_${teamId || otherUserId || "global"}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "meetings",
          ...(teamId ? { filter: `team_id=eq.${teamId}` } : {}),
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [teamId, otherUserId, load]);

  if (!activeMeeting) return null;

  return (
    <div className="mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 backdrop-blur-md shadow-xl shadow-emerald-950/20 animate-in fade-in slide-in-from-top-2">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
          <PhoneIcon width={20} height={20} className="animate-pulse" />
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-emerald-400 tracking-wide">Meeting in Progress</p>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase tracking-wider">
              Live
            </span>
          </div>
          <p className="text-xs text-chat-surface-muted truncate mt-0.5">
            {activeMeeting.hostName ? `Started by ${activeMeeting.hostName} • ` : ""}Click below to rejoin the call.
          </p>
        </div>
      </div>
      <Link
        href={`/meetings/${activeMeeting.id}`}
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm px-5 py-2.5 shadow-lg shadow-emerald-900/40 transition-all active:scale-95 shrink-0"
      >
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
        </span>
        Rejoin Meeting
      </Link>
    </div>
  );
}
