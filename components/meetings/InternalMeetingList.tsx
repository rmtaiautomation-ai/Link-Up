"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import type { Meeting } from "@/lib/meetings/types";
import { Pagination } from "@/components/Pagination";
import { createClient } from "@/lib/supabase/client";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";

export function InternalMeetingList({ meetings }: { meetings: Meeting[] }) {
  const [prevMeetings, setPrevMeetings] = useState(meetings);
  const [meetingList, setMeetingList] = useState<Meeting[]>(meetings);
  const [currentPage, setCurrentPage] = useState(0);

  if (meetings !== prevMeetings) {
    setPrevMeetings(meetings);
    setMeetingList(meetings);
  }

  // Live polling so active meetings update automatically without manual refresh
  useEffect(() => {
    const supabase = createClient();

    const fetchActive = async () => {
      const { data } = await supabase
        .from("meetings")
        .select(`
          id, org_id, title, room_id, meeting_type, host_id, team_id,
          status, started_at, ended_at, last_activity_at, starts_at, ends_at, duration_seconds, created_at,
          host:profiles!host_id ( full_name, avatar_url )
        `)
        .in("meeting_type", ["team_meeting", "call", "instant"])
        .order("created_at", { ascending: false })
        .limit(20);

      if (data) {
        setMeetingList((prev) => {
          const map = new Map(data.map((row: any) => [row.id, row]));

          // 1. Update any existing meetings in prev with latest status
          const updatedPrev = prev.map((m) => {
            const row: any = map.get(m.id);
            if (row) {
              return {
                ...m,
                status: row.status as Meeting["status"],
                startedAt: row.started_at,
                endedAt: row.ended_at,
                lastActivityAt: row.last_activity_at,
                startsAt: row.starts_at,
                endsAt: row.ends_at,
                durationSeconds: row.duration_seconds,
              };
            }
            return m;
          });

          // 2. Prepend any newly created active meetings that are not yet in prev
          const prevIds = new Set(prev.map((m) => m.id));
          const newActiveMeetings: Meeting[] = (data as any[])
            .filter((row) => !prevIds.has(row.id) && (row.status === "active" || row.status === "ringing"))
            .map((row) => ({
              id: row.id,
              orgId: row.org_id,
              title: row.title,
              roomId: row.room_id,
              meetingType: row.meeting_type as Meeting["meetingType"],
              hostId: row.host_id,
              teamId: row.team_id,
              status: row.status as Meeting["status"],
              startedAt: row.started_at,
              endedAt: row.ended_at,
                lastActivityAt: row.last_activity_at,
              startsAt: row.starts_at,
              endsAt: row.ends_at,
              durationSeconds: row.duration_seconds,
              createdAt: row.created_at,
              hostName: (Array.isArray(row.host) ? row.host[0] : row.host)?.full_name ?? null,
              hostAvatarUrl: (Array.isArray(row.host) ? row.host[0] : row.host)?.avatar_url ?? null,
            }));

          if (newActiveMeetings.length === 0) {
            return updatedPrev;
          }
          return [...newActiveMeetings, ...updatedPrev];
        });
      }
    };

    const interval = setInterval(fetchActive, 3000);
    return () => clearInterval(interval);
  }, []);

  const ITEMS_PER_PAGE = 4;
  const totalPages = Math.ceil(meetingList.length / ITEMS_PER_PAGE);

  const startIndex = currentPage * ITEMS_PER_PAGE;
  const visibleMeetings = meetingList.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (meetingList.length === 0) return null;

  return (
    <div className="mb-12">
      <h2 className="text-2xl font-semibold tracking-tight text-text mb-8">Internal Meetings</h2>
      
      <div className="grid gap-10 sm:grid-cols-2">
        {visibleMeetings.map((m) => {
          const now = new Date().getTime();
          const meetingTime = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
          
          const displayStatus = getMeetingDisplayStatus(m, now);
          const isEnded = displayStatus === "ended";
          const isMissed = ["missed", "declined", "cancelled"].includes(displayStatus);
          const isPast = displayStatus === "past";
          const isInactive = isEnded || isMissed || isPast;

          const isActive = (m.status === "active" || m.status === "ringing") && !isInactive;
          const isUpcoming24h = !isInactive && !isActive && (meetingTime - now > 0 && meetingTime - now <= 24 * 60 * 60 * 1000);

          return (
            <div
              key={m.id}
              className={`p-6 rounded-[var(--radius-panel)] border-[6px] transition-all duration-300 flex flex-col justify-between shadow-[var(--shadow-card)] ${
                isInactive
                  ? "border-border bg-surface opacity-80 hover:opacity-100"
                  : isUpcoming24h 
                    ? "border-focus bg-surface-raised animate-soft-glow" 
                    : isActive
                      ? "border-emerald-500/50 bg-emerald-950/20"
                      : "border-border bg-surface-raised hover:border-border-strong"
              }`}
            >
            <div>
              <div className="flex items-start justify-between">
                <h3 className="font-medium text-text text-xl tracking-tight">{m.title}</h3>
                {isUpcoming24h && !isInactive && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-accent/20 text-accent border border-accent/30 tracking-wider">
                    SOON
                  </span>
                )}
                {isInactive && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-surface text-muted border border-border tracking-wider uppercase">
                    {isEnded ? "Ended" : isMissed ? "Missed" : "Past"}
                  </span>
                )}
                {isActive && (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 tracking-wider">
                    <span className="flex h-2 w-2 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    IN PROGRESS
                  </span>
                )}
              </div>
              <p className="text-base text-muted mt-1 capitalize">
                {m.meetingType.replace("_", " ")}
              </p>
              
              <div className="flex items-center gap-2 mt-4">
                <div className="flex items-center gap-2 text-sm text-text bg-surface px-2.5 py-1.5 rounded-[var(--radius-control)] border border-border w-fit">
                  <span aria-hidden="true" className="text-accent">📅</span>
                  <span className="font-medium">
                    {m.startsAt
                      ? new Date(m.startsAt).toLocaleString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "No time set"}
                  </span>
                </div>
              </div>

              {m.hostName && (
                <div className="mt-4 pt-4 border-t border-border">
                  <p className="text-base text-muted">
                    <span className="font-medium">Started by:</span> {m.hostName}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              {isInactive ? (
                <div className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface text-muted border border-border text-base font-medium">
                  Meeting {isEnded ? "Ended" : isMissed ? "Missed" : "Past"}
                </div>
              ) : isActive ? (
                <Link
                  href={`/meetings/${m.id}` as Route}
                  className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-emerald-600 hover:bg-emerald-500 text-white text-base font-semibold shadow-lg shadow-emerald-900/30 transition-all active:scale-95"
                >
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                  </span>
                  Rejoin Meeting
                </Link>
              ) : (
                <Link
                  href={`/meetings/${m.id}` as Route}
                  className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-fg text-base font-medium transition-colors"
                >
                  Join Meeting
                </Link>
              )}
            </div>
          </div>
          );
        })}
      </div>

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
