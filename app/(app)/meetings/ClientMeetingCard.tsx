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
  const isWaiting = meeting.status === "waiting";
  const inProgress = meeting.status === "in_progress";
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

  return (
    <div
      className={`p-5 rounded-xl border ${
        isWaiting ? "border-amber-500/50 bg-amber-950/20" : "border-slate-800 bg-slate-900/50"
      } flex flex-col justify-between`}
    >
      <div>
        <h3 className="font-medium text-slate-200">
          {meeting.clientName} {meeting.clientCompany ? `— ${meeting.clientCompany}` : ""}
        </h3>
        <p className="text-sm text-slate-400 mt-1">{meeting.title}</p>
        <div className="flex items-center justify-between mt-3">
          <p className="text-sm text-slate-500">
            {meeting.startsAt
              ? new Date(meeting.startsAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })
              : meeting.startedAt
                ? formatRelativeTime(meeting.startedAt)
                : "Scheduled"}
          </p>
          <span
            className={`px-2 py-0.5 rounded text-xs font-medium ${
              isWaiting
                ? "bg-amber-500/20 text-amber-300"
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
        
        <div className="mt-4 pt-3 border-t border-slate-800/60">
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
