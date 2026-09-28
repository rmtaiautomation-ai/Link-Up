"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import type { Meeting } from "@/lib/meetings/types";
import { Pagination } from "@/components/Pagination";

export function InternalMeetingList({ meetings }: { meetings: Meeting[] }) {
  const [currentPage, setCurrentPage] = useState(0);

  const ITEMS_PER_PAGE = 4;
  const totalPages = Math.ceil(meetings.length / ITEMS_PER_PAGE);

  const startIndex = currentPage * ITEMS_PER_PAGE;
  const visibleMeetings = meetings.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (meetings.length === 0) return null;

  return (
    <div className="mb-12">
      <h2 className="text-xl font-medium text-slate-200 mb-4">Internal Meetings</h2>
      
      <div className="grid gap-4 sm:grid-cols-2">
        {visibleMeetings.map((m) => {
          const now = new Date().getTime();
          const meetingTime = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
          const isUpcoming24h = m.status !== "ended" && m.status !== "missed" && m.status !== "declined" && (meetingTime - now > 0 && meetingTime - now <= 24 * 60 * 60 * 1000);

          return (
            <div
              key={m.id}
              className={`p-5 rounded-xl border transition-all duration-300 flex flex-col justify-between ${
                isUpcoming24h 
                  ? "border-slate-600 bg-slate-900/60 animate-soft-glow" 
                  : "border-slate-800 bg-slate-900/50 hover:bg-slate-800/80"
              }`}
            >
            <div>
              <div className="flex items-start justify-between">
                <h3 className="font-medium text-slate-200">{m.title}</h3>
                {isUpcoming24h && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 tracking-wider">
                    SOON
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-400 mt-1 capitalize">
                {m.meetingType.replace("_", " ")}
              </p>
              {m.hostName && (
                <p className="text-sm text-slate-500 mt-2">
                  Started by {m.hostName}
                </p>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <Link
                href={`/meetings/${m.id}` as Route}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Join Meeting
              </Link>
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
