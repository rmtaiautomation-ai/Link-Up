"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import type { Meeting } from "@/lib/meetings/types";
import { formatRelativeTime } from "@/lib/notifications/types";
import { updateMeetingStatus, assignMeetingToTeam } from "@/lib/meetings/actions";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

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
  const isStale = now - meetingTime > 2 * 60 * 60 * 1000; // Older than 2 hours

  const isEnded = meeting.status === "ended";
  const isMissed = meeting.status === "missed" || meeting.status === "declined" || meeting.status === "cancelled";
  const isLive = meeting.status === "in_progress" || meeting.status === "waiting" || meeting.status === "active";
  const isPast = !isEnded && !isMissed && !isLive && isStale;
  
  const isInactive = isEnded || isMissed || isPast;

  const isWaiting = meeting.status === "waiting" && !isInactive;
  const inProgress = meeting.status === "in_progress" && !isInactive;
  const [assigning, setAssigning] = useState(false);
  const [admitting, setAdmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleAdmit = async () => {
    setAdmitting(true);
    try {
      await updateMeetingStatus(meeting.id, "in_progress");
    } finally {
      setAdmitting(false);
    }
  };

  const handleAdmitAndJoin = async () => {
    setAdmitting(true);
    try {
      if (isWaiting) {
        await updateMeetingStatus(meeting.id, "in_progress");
      }
      window.open(`/meetings/${meeting.id}`, "_blank", "noopener,noreferrer");
    } finally {
      setAdmitting(false);
    }
  };

  const handleAssign = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    setAssigning(true);
    await assignMeetingToTeam(meeting.id, e.target.value || null);
    setAssigning(false);
  };

  const isUpcoming24h = !isInactive && !isWaiting && !inProgress && (meetingTime - now > 0 && meetingTime - now <= 24 * 60 * 60 * 1000);

  // Clean up Cal.com's repetitive title and extract attendee name
  let cleanEventName = meeting.title;
  let attendeeFromTitle: string | null = null;
  if (meeting.title && meeting.title.includes(" between ")) {
    const parts = meeting.title.split(" between ");
    cleanEventName = parts[0]?.trim() || meeting.title;
    if (parts[1] && parts[1].includes(" and ")) {
      const parties = parts[1].split(" and ");
      attendeeFromTitle = parties[1]?.trim() || null;
    }
  }

  const attendeeName = attendeeFromTitle || meeting.clientName || "Client";
  const companyName = meeting.clientCompany && meeting.clientCompany.trim() ? meeting.clientCompany.trim() : null;

  return (
    <div
      className={`group relative p-6 rounded-[var(--radius-panel)] border-[6px] transition-all duration-300 shadow-[var(--shadow-card)] sm:min-h-[22rem] flex flex-col justify-between ${
        isInactive
          ? "border-border bg-surface opacity-80 hover:opacity-100"
          : isWaiting 
            ? "border-warning bg-surface-raised shadow-[0_0_15px_var(--color-warning)] animate-pulse" 
            : inProgress
              ? "border-success bg-success-bg"
              : isUpcoming24h
                ? "border-focus bg-surface-raised animate-soft-glow"
                : "border-border bg-surface-raised hover:border-border-strong"
      }`}
    >
      <div>
        <div className="flex items-center gap-3">
          <h3 className={`font-bold text-2xl tracking-tight uppercase truncate ${companyName ? "text-text" : "text-muted/70"}`}>
            {companyName || "-- No Company --"}
          </h3>
          <ReadAloudButton 
            textToRead={`Meeting with ${attendeeName} from ${companyName || 'no company'}. Topic: ${cleanEventName}. Status: ${meeting.status}.`} 
            iconSize={22}
            className="shrink-0"
          />
        </div>
        <div className="flex items-center gap-2 mt-1 text-base font-semibold text-text">
          <span aria-hidden="true" className="text-muted">👤</span>
          <span>{attendeeName}</span>
        </div>
        <p className="text-base text-muted mt-2 font-medium">{cleanEventName}</p>
        <div className="flex items-center justify-between mt-5">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 text-base text-text bg-surface px-3 py-1.5 rounded-[var(--radius-control)] border border-border">
              <span aria-hidden="true" className="text-accent">📅</span>
              <span className="font-medium">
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
            {isInactive ? (
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-surface text-muted border border-border tracking-wider uppercase">
                {isEnded ? "Ended" : isMissed ? "Missed" : "Past"}
              </span>
            ) : isUpcoming24h && (
              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-accent/20 text-accent border border-accent/30 tracking-wider">
                SOON
              </span>
            )}
          </div>
          <span
            className={`px-3 py-1 rounded-[var(--radius-control)] text-sm font-medium uppercase tracking-wider ${
              isInactive
                ? "bg-surface text-muted border border-border"
                : isWaiting
                  ? "bg-warning text-warning-bg animate-pulse"
                  : inProgress
                    ? "bg-success text-success-bg"
                    : "bg-surface text-text border border-border"
            }`}
          >
            {meeting.status}
          </span>
        </div>
        
        {/* Team Assignment & Conflicts */}
        <div className="mt-5 pt-5 border-t border-border">
          {meeting.hasConflict && (
            <div className="mb-4 px-4 py-3 rounded-[var(--radius-control)] border border-danger bg-danger-bg text-danger text-sm font-medium flex items-center">
              ⚠️ The assigned team is currently busy with another meeting.
            </div>
          )}
          
          {isAdmin ? (
            <div className="flex items-center justify-between">
              <span className="text-base text-muted font-medium">Assigned Team:</span>
              <select
                className="bg-surface text-base text-text border border-border rounded-[var(--radius-control)] px-3 py-1.5 outline-none focus:ring-2 focus:ring-focus disabled:opacity-50 min-h-11"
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
              <span className="text-base text-muted font-medium">Assigned to:</span>
              <span className={`text-base font-bold ${!meeting.teamName ? "text-warning" : "text-text"}`}>
                {meeting.teamName || "⚠️ No team assigned"}
              </span>
            </div>
          )}
        </div>
        
        <div className="mt-5 pt-4 border-t border-border flex items-center justify-between">
          {!isInactive ? (
            <button
              onClick={() => {
                const url = `${window.location.origin}/guest/meeting/${meeting.bookingUid}`;
                navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className={`text-base font-medium flex items-center gap-2 transition-all min-h-11 px-3 -ml-2 rounded ${
                copied
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                  : "text-accent hover:text-accent-hover hover:bg-surface"
              }`}
              title="Copy direct waiting room link to send to client"
            >
              {copied ? "✓ Copied Direct Link!" : "📋 Copy Guest Link"}
            </button>
          ) : (
            <span className="text-base text-muted font-medium px-2 -ml-2">Link expired</span>
          )}
          
          <span className="text-sm font-medium text-muted">
            Booked: {new Date(meeting.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </span>
        </div>
      </div>
      
      <div className="mt-6 flex justify-end gap-3">
        {isInactive ? (
          <div className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface text-muted border border-border text-base font-medium">
            Meeting {isEnded ? "Ended" : isMissed ? "Missed" : "Past"}
          </div>
        ) : (
          <>
            {isWaiting ? (
              <>
                <button
                  onClick={handleAdmit}
                  disabled={admitting}
                  className="px-4 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface hover:bg-surface-raised text-text text-base font-medium transition-colors disabled:opacity-50"
                  title="Admit client without joining the call"
                >
                  {admitting ? "Admitting..." : "Admit Client"}
                </button>
                <button
                  onClick={handleAdmitAndJoin}
                  disabled={admitting}
                  className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-fg text-base font-semibold transition-colors shadow-sm disabled:opacity-50"
                >
                  Admit &amp; Join Meeting
                </button>
              </>
            ) : (
              <Link
                href={`/meetings/${meeting.id}` as Route}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 min-h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-fg text-base font-medium transition-colors"
              >
                Join Meeting
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
