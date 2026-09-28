"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import type { Meeting } from "@/lib/meetings/types";
import { formatRelativeTime } from "@/lib/notifications/types";
import { updateMeetingStatus, assignMeetingToTeam } from "@/lib/meetings/actions";

export function ClientMeetingCard({
  meeting,
  isAdmin,
  teams,
}: {
  meeting: Meeting & { clientName: string | null; clientCompany: string | null; teamName?: string | null; hasConflict?: boolean };
  isAdmin?: boolean;
  teams?: { id: string; name: string }[];
}) {
  const now = new Date().getTime();
  const meetingTime = meeting.startsAt ? new Date(meeting.startsAt).getTime() : new Date(meeting.createdAt).getTime();
  const isStale = now - meetingTime > 24 * 60 * 60 * 1000; // Older than 24 hours

  const isWaiting = meeting.status === "waiting" && !isStale;
  const inProgress = meeting.status === "in_progress" && !isStale;
  const [assigning, setAssigning] = useState(false);

  const handleAdmit = async () => {
    // Admit updates the status to in_progress
    await updateMeetingStatus(meeting.id, "in_progress");
  };

  const handleAssign = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    setAssigning(true);
    await assignMeetingToTeam(meeting.id, e.target.value || null);
    setAssigning(false);
  };

  const isUpcoming24h = !isWaiting && !inProgress && meeting.status !== "ended" && meeting.status !== "missed" && meeting.status !== "declined" && (meetingTime - now > 0 && meetingTime - now <= 24 * 60 * 60 * 1000);

  return (
    <div
      className={`p-5 rounded-xl border transition-all duration-300 ${
        isWaiting 
          ? "border-white bg-slate-900/80 shadow-[0_0_15px_rgba(255,255,255,0.4)] animate-pulse" 
          : inProgress
            ? "border-emerald-500/50 bg-emerald-950/20"
            : isUpcoming24h
              ? "border-slate-600 bg-slate-900/60 animate-soft-glow"
              : "border-slate-800 bg-slate-900/50"
      } flex flex-col justify-between`}
    >
      <div>
        <h3 className="font-medium text-slate-200 text-lg tracking-tight">
          {meeting.clientName}
        </h3>
        {meeting.clientCompany && (
          <div className="flex items-center gap-1.5 mt-1 text-sm font-medium text-slate-300">
            <span aria-hidden="true" className="text-slate-500">🏢</span>
            <span>{meeting.clientCompany}</span>
          </div>
        )}
        <p className="text-sm text-slate-400 mt-1">{meeting.title}</p>
        <div className="flex items-center justify-between mt-4">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-sm text-slate-300 bg-slate-800/50 px-2.5 py-1 rounded-md border border-slate-700/50">
              <span aria-hidden="true" className="text-blue-400">📅</span>
              <span>
                {meeting.startsAt
                  ? new Date(meeting.startsAt).toLocaleString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : meeting.startedAt
                    ? formatRelativeTime(meeting.startedAt)
                    : "Scheduled"}
              </span>
            </div>
            {isUpcoming24h && (
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 tracking-wider">
                SOON
              </span>
            )}
          </div>
          <span
            className={`px-2 py-0.5 rounded text-xs font-medium ${
              isWaiting
                ? "bg-white/20 text-white animate-pulse"
                : inProgress
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-slate-800 text-slate-400"
            }`}
          >
            {meeting.status}
          </span>
        </div>
        
        {/* Team Assignment & Conflicts */}
        <div className="mt-4 pt-4 border-t border-slate-800/60">
          {meeting.hasConflict && (
            <div className="mb-3 px-3 py-2 rounded border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-center">
              ⚠️ The assigned team is currently busy with another meeting.
            </div>
          )}
          
          {isAdmin ? (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Assigned Team:</span>
              <select
                className="bg-slate-800 text-xs text-slate-300 border border-slate-700 rounded px-2 py-1 outline-none focus:border-blue-500 disabled:opacity-50"
                value={meeting.teamId || ""}
                onChange={handleAssign}
                disabled={assigning || inProgress}
              >
                <option value="">-- No Team --</option>
                {teams?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Assigned to:</span>
              <span className={`text-xs font-medium ${!meeting.teamName ? "text-amber-500" : "text-slate-300"}`}>
                {meeting.teamName || "⚠️ No team assigned"}
              </span>
            </div>
          )}
        </div>
        
        <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between">
          <button
            onClick={() => {
              const url = `${window.location.origin}/guest/meeting/${meeting.bookingUid}`;
              navigator.clipboard.writeText(url);
              alert("Guest link copied to clipboard!");
            }}
            className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 transition-colors"
          >
            📋 Copy Guest Link
          </button>
          
          <span className="text-xs text-slate-500">
            Booked: {new Date(meeting.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </span>
        </div>
      </div>
      
      <div className="mt-6 flex justify-end gap-3">
        {isWaiting && (
          <button
            onClick={handleAdmit}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium rounded-lg transition-colors"
          >
            Admit Client
          </button>
        )}
        <Link
          href={`/meetings/${meeting.id}` as Route}
          target="_blank" // Jitsi separate tab requirement
          rel="noopener noreferrer"
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
        >
          Join Meeting
        </Link>
      </div>
    </div>
  );
}
