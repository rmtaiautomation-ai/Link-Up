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
      <h2 className="text-2xl font-semibold tracking-tight text-text mb-8">Internal Meetings</h2>
      
      <div className="grid gap-4 sm:grid-cols-2">
        {visibleMeetings.map((m) => {
          const now = new Date().getTime();
          const meetingTime = m.startsAt ? new Date(m.startsAt).getTime() : new Date(m.createdAt).getTime();
          
          const isEnded = m.status === "ended";
          const isMissed = m.status === "missed" || m.status === "declined" || m.status === "cancelled";
          const isPast = !isEnded && !isMissed && m.status !== "active" && m.status !== "waiting" && m.status !== "in_progress" && (now - meetingTime > 24 * 60 * 60 * 1000);
          const isInactive = isEnded || isMissed || isPast;

          const isUpcoming24h = !isInactive && m.status !== "active" && (meetingTime - now > 0 && meetingTime - now <= 24 * 60 * 60 * 1000);

          return (
            <div
              key={m.id}
              className={`p-6 rounded-[var(--radius-panel)] border-[6px] transition-all duration-300 flex flex-col justify-between shadow-[var(--shadow-card)] ${
                isInactive
                  ? "border-border bg-surface opacity-80 hover:opacity-100"
                  : isUpcoming24h 
                    ? "border-focus bg-surface-raised animate-soft-glow" 
                    : m.status === "active"
                      ? "border-success bg-success-bg"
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
                {m.status === "active" && !isInactive && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-success/20 text-success border border-success/30 tracking-wider">
                    ACTIVE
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
