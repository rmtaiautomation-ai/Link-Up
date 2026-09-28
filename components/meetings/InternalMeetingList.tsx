"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import type { Meeting } from "@/lib/meetings/types";

export function InternalMeetingList({ meetings }: { meetings: Meeting[] }) {
  const [currentPage, setCurrentPage] = useState(0);

  const ITEMS_PER_PAGE = 4;
  const totalPages = Math.ceil(meetings.length / ITEMS_PER_PAGE);

  const startIndex = currentPage * ITEMS_PER_PAGE;
  const visibleMeetings = meetings.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handlePrev = () => {
    if (currentPage > 0) setCurrentPage(currentPage - 1);
  };

  const handleNext = () => {
    if (currentPage < totalPages - 1) setCurrentPage(currentPage + 1);
  };

  if (meetings.length === 0) return null;

  return (
    <div className="mb-12">
      <h2 className="text-xl font-medium text-slate-200 mb-4">Internal Meetings</h2>
      
      <div className="grid gap-4 sm:grid-cols-2">
        {visibleMeetings.map((m) => (
          <div
            key={m.id}
            className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-800/80 transition-colors flex flex-col justify-between"
          >
            <div>
              <h3 className="font-medium text-slate-200">{m.title}</h3>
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
        ))}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentPage === 0}
            className="p-2 text-slate-400 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            aria-label="Previous page"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
          
          <div className="flex items-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentPage(idx)}
                aria-label={`Go to page ${idx + 1}`}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  idx === currentPage ? "bg-blue-500" : "bg-slate-700 hover:bg-slate-500"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={currentPage === totalPages - 1}
            className="p-2 text-slate-400 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            aria-label="Next page"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
