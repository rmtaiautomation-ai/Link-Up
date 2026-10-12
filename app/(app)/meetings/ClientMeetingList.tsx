"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Meeting } from "@/lib/meetings/types";
import { ClientMeetingCard } from "./ClientMeetingCard";
import { Pagination } from "@/components/Pagination";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";

type ClientMeetingItem = Meeting & {
  clientName: string | null;
  clientCompany: string | null;
  teamName?: string | null;
  hasConflict?: boolean;
};

export function ClientMeetingList({
  clientMeetings,
  isAdmin,
  teams,
}: {
  clientMeetings: ClientMeetingItem[];
  isAdmin?: boolean;
  teams?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"today" | "upcoming" | "all">("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(0);

  // Subscribe to Realtime changes on meetings so new bookings appear immediately without reload
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("client_meetings_realtime_list")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "meetings",
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTomorrow = startOfToday + 24 * 60 * 60 * 1000;

  let filteredMeetings = [...clientMeetings];

  if (activeTab === "today") {
    filteredMeetings = filteredMeetings.filter((m) => {
      const time = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
      const isStale = getMeetingDisplayStatus(m, now.getTime()) === "past";
      
      // Active/waiting meetings are always considered "today" so you don't miss them (unless they are stale/stuck)
      if ((m.status === "waiting" || m.status === "in_progress") && !isStale) return true;
      
      return time >= startOfToday && time < startOfTomorrow;
    });
  } else if (activeTab === "upcoming") {
    filteredMeetings = filteredMeetings.filter((m) => {
      const time = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
      const isStale = getMeetingDisplayStatus(m, now.getTime()) === "past";

      if ((m.status === "waiting" || m.status === "in_progress") && !isStale) return false;
      return time >= startOfTomorrow;
    });
  }

  filteredMeetings.sort((a, b) => {
    const timeA = a.startsAt ? new Date(a.startsAt).getTime() : new Date(a.createdAt).getTime();
    const timeB = b.startsAt ? new Date(b.startsAt).getTime() : new Date(b.createdAt).getTime();

    const isStaleA = getMeetingDisplayStatus(a, now.getTime()) === "past";
    const isStaleB = getMeetingDisplayStatus(b, now.getTime()) === "past";

    const isLiveWaitingA = (a.status === "waiting" || a.status === "in_progress") && !isStaleA;
    const isLiveWaitingB = (b.status === "waiting" || b.status === "in_progress") && !isStaleB;

    // Only force live/active waiting meetings to the very top (never stale/expired meetings)
    if (isLiveWaitingA && !isLiveWaitingB) return -1;
    if (isLiveWaitingB && !isLiveWaitingA) return 1;

    return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
  });

  return (
    <div className="mb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-semibold tracking-tight text-text">Client Meetings</h2>
          <div className="text-muted/60" aria-hidden="true">•</div>
          <div className="flex items-center gap-2">
            <span className="text-base font-medium text-muted">Showing:</span>
            <select
              value={activeTab}
              onChange={(e) => {
                const nextTab = e.target.value as "today" | "upcoming" | "all";
                setActiveTab(nextTab);
                if (nextTab === "all") {
                  setSortOrder("desc");
                } else {
                  setSortOrder("asc");
                }
                setCurrentPage(0);
              }}
              className="bg-surface border border-border rounded-[var(--radius-control)] px-3 py-1.5 text-base font-semibold text-text focus:outline-none focus:ring-2 focus:ring-focus cursor-pointer transition-colors"
            >
              <option value="today">Today</option>
              <option value="upcoming">Upcoming</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>
        
        {activeTab === "all" && (
          <button
            onClick={() => {
              setSortOrder(prev => prev === "asc" ? "desc" : "asc");
              setCurrentPage(0);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-base font-medium text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
            title="Toggle Sort Order"
          >
            {sortOrder === "asc" ? "↓ Earliest" : "↑ Latest"}
          </button>
        )}
      </div>

      {filteredMeetings.length > 0 ? (
        <>
          <div className="grid gap-10 sm:grid-cols-2">
            {filteredMeetings.slice(currentPage * 4, currentPage * 4 + 4).map((m) => (
              <ClientMeetingCard
                key={m.id}
                meeting={m}
                isAdmin={isAdmin}
                teams={teams}
              />
            ))}
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredMeetings.length / 4)}
            onPageChange={setCurrentPage}
          />
        </>
      ) : (
        <div className="flex flex-col items-center justify-center min-h-[22rem] rounded-[var(--radius-panel)] border-[3px] border-dashed border-border bg-surface text-muted text-lg font-medium">
          No {activeTab} client meetings.
        </div>
      )}
    </div>
  );
}
