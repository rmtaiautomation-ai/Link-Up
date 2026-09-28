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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-4">
        <h2 className="text-xl font-medium text-slate-200">Client Meetings</h2>
        
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900/80 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setActiveTab("today")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                activeTab === "today" ? "bg-slate-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setActiveTab("upcoming")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                activeTab === "upcoming" ? "bg-slate-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Upcoming
            </button>
            <button
              onClick={() => setActiveTab("all")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                activeTab === "all" ? "bg-slate-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All
            </button>
          </div>
          
          {activeTab === "all" && (
            <button
              onClick={() => setSortOrder(prev => prev === "asc" ? "desc" : "asc")}
              className="px-3 py-1.5 text-sm font-medium bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white rounded-lg transition-colors flex items-center gap-2"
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
        <div className="p-10 text-center rounded-xl border border-slate-800 bg-slate-900/30 text-slate-400">
          No {activeTab} client meetings.
        </div>
      )}
    </div>
  );
}
