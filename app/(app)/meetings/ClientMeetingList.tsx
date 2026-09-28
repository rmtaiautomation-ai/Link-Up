"use client";

import { useState, useEffect } from "react";
import type { Meeting } from "@/lib/meetings/types";
import { ClientMeetingCard } from "./ClientMeetingCard";
import { Pagination } from "@/components/Pagination";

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
  const [activeTab, setActiveTab] = useState<"today" | "upcoming" | "all">("today");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [currentPage, setCurrentPage] = useState(0);

  // Reset page when tab or sort changes
  useEffect(() => {
    setCurrentPage(0);
  }, [activeTab, sortOrder]);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTomorrow = startOfToday + 24 * 60 * 60 * 1000;

  let filteredMeetings = [...clientMeetings];

  if (activeTab === "today") {
    filteredMeetings = filteredMeetings.filter((m) => {
      const time = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
      const isStale = now.getTime() - time > 24 * 60 * 60 * 1000;
      
      // Active/waiting meetings are always considered "today" so you don't miss them (unless they are stale/stuck)
      if ((m.status === "waiting" || m.status === "in_progress") && !isStale) return true;
      
      return time >= startOfToday && time < startOfTomorrow;
    });
  } else if (activeTab === "upcoming") {
    filteredMeetings = filteredMeetings.filter((m) => {
      const time = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
      const isStale = now.getTime() - time > 24 * 60 * 60 * 1000;

      if ((m.status === "waiting" || m.status === "in_progress") && !isStale) return false;
      return time >= startOfTomorrow;
    });
  }

  filteredMeetings.sort((a, b) => {
    // Force waiting meetings to the very top always
    if (a.status === "waiting" && b.status !== "waiting") return -1;
    if (b.status === "waiting" && a.status !== "waiting") return 1;

    const timeA = a.startsAt ? new Date(a.startsAt).getTime() : new Date(a.createdAt).getTime();
    const timeB = b.startsAt ? new Date(b.startsAt).getTime() : new Date(b.createdAt).getTime();
    return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
  });

  return (
    <div className="mb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-text">Client Meetings</h2>
        
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-[var(--radius-control)] border border-border bg-surface p-1">
            <button
              onClick={() => setActiveTab("today")}
              className={`inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] px-4 text-base font-medium transition-colors ${
                activeTab === "today" ? "bg-surface-raised text-text shadow-[var(--shadow-card)]" : "text-muted hover:text-text"
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setActiveTab("upcoming")}
              className={`inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] px-4 text-base font-medium transition-colors ${
                activeTab === "upcoming" ? "bg-surface-raised text-text shadow-[var(--shadow-card)]" : "text-muted hover:text-text"
              }`}
            >
              Upcoming
            </button>
            <button
              onClick={() => setActiveTab("all")}
              className={`inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] px-4 text-base font-medium transition-colors ${
                activeTab === "all" ? "bg-surface-raised text-text shadow-[var(--shadow-card)]" : "text-muted hover:text-text"
              }`}
            >
              All
            </button>
          </div>
          
          {activeTab === "all" && (
            <button
              onClick={() => setSortOrder(prev => prev === "asc" ? "desc" : "asc")}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-base font-medium text-muted hover:text-text transition-colors"
              title="Toggle Sort Order"
            >
              {sortOrder === "asc" ? "↓ Earliest" : "↑ Latest"}
            </button>
          )}
        </div>
      </div>

      {filteredMeetings.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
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
