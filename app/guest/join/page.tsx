"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { lookupMeetingByEmail } from "../actions";
import { formatGuestAppointment, type GuestBookingChoice } from "@/lib/meetings/guest-state";

function JoinMeetingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email");
  const uidParam = searchParams.get("uid") || searchParams.get("bookingUid") || searchParams.get("booking_uid");

  const [email, setEmail] = useState(emailParam || "");
  const [bookingCode, setBookingCode] = useState("");
  const [showUidInput, setShowUidInput] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [choices, setChoices] = useState<GuestBookingChoice[]>([]);

  useEffect(() => {
    // If a direct booking UID is present from Cal.com, forward immediately
    if (uidParam) {
      router.replace(`/guest/meeting/${encodeURIComponent(uidParam.trim())}`);
      return;
    }

    // An email only prefills the form. Lookup requires the guest's explicit submit.
    // Previously saved browser emails cannot silently select a different booking.
  }, [uidParam, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    const cleanEmail = email.trim().toLowerCase();
    setIsSubmitting(true);
    setError(null);
    setChoices([]);

    try {
      const res = await lookupMeetingByEmail(cleanEmail);
      if (res.ok && res.bookingUid) {
        router.push(`/guest/meeting/${res.bookingUid}`);
      } else if (res.ok && res.choices?.length) {
        setChoices(res.choices);
      } else {
        setError(res.error || "Could not find a meeting");
      }
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUidSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingCode.trim()) return;

    // Support either a raw UID or a pasted full URL (e.g. .../guest/meeting/xyz)
    let cleaned = bookingCode.trim();
    if (cleaned.includes("/guest/meeting/")) {
      const parts = cleaned.split("/guest/meeting/");
      const afterMeeting = parts[1];
      if (afterMeeting) {
        cleaned = afterMeeting.split("?")[0]?.split("#")[0] ?? "";
      }
    } else if (cleaned.includes("uid=")) {
      const match = cleaned.match(/uid=([^&]+)/);
      if (match && match[1]) {
        cleaned = match[1];
      }
    }

    if (cleaned) {
      router.push(`/guest/meeting/${encodeURIComponent(cleaned)}`);
    }
  };

  if (uidParam) {
    return (
      <div className="text-center p-10 rounded-3xl border border-slate-800/80 bg-slate-900/90 backdrop-blur-xl max-w-md w-full shadow-2xl relative z-10">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent mb-4" />
        <h1 className="text-2xl font-bold text-slate-100 mb-2">Connecting to your meeting...</h1>
        <p className="text-slate-400 text-sm">Please hold on while we prepare your room.</p>
      </div>
    );
  }

  return (
    <div className="text-center p-10 rounded-3xl border border-slate-800/80 bg-slate-900/90 backdrop-blur-xl max-w-md w-full shadow-2xl relative z-10">
      <h1 className="text-3xl font-bold text-slate-100 mb-2 tracking-tight">Robots Helper</h1>
      <p className="text-slate-400 mb-8">
        {showUidInput ? "Enter your booking code or direct link" : "Enter your email to join your meeting"}
      </p>

      {!showUidInput ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              aria-label="Email address"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setChoices([]); setError(null); }}
              placeholder="name@company.com"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck="false"
              required
              className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
          </div>

          {error && (
            <div className="text-red-400 text-sm bg-red-400/10 p-3 rounded-lg border border-red-400/20 text-left">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !email.trim()}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-600/20"
          >
            {isSubmitting ? "Finding meeting..." : "Join Meeting"}
          </button>

          {choices.length > 0 && (
            <div className="space-y-3 text-left" aria-live="polite">
              <p className="text-base text-slate-200">Choose your appointment:</p>
              {choices.map((choice) => (
                <button key={choice.bookingUid} type="button"
                  onClick={() => router.push(`/guest/meeting/${encodeURIComponent(choice.bookingUid)}`)}
                  className="block w-full rounded-xl border border-slate-600 p-4 text-left text-base text-slate-100 hover:bg-slate-800">
                  {choice.title} — {choice.startsAt ? formatGuestAppointment(choice.startsAt, choice.timezone) : "In progress"}
                </button>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setShowUidInput(true);
                setError(null);
              }}
              className="text-xs text-slate-400 hover:text-slate-200 underline transition-colors"
            >
              Have a booking code or direct link? Enter it here
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleUidSubmit} className="space-y-4">
          <div>
            <input
              type="text"
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              placeholder="e.g. bkg_xyz123 or paste full link"
              autoCapitalize="none"
              spellCheck="false"
              required
              className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={!bookingCode.trim()}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-600/20"
          >
            Go to Meeting
          </button>

          <div className="pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setShowUidInput(false);
                setError(null);
              }}
              className="text-xs text-slate-400 hover:text-slate-200 underline transition-colors"
            >
              ← Back to join by email
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function JoinMeetingPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 relative overflow-hidden bg-slate-950">
      {/* Decorative background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-500/10 rounded-full blur-[100px] pointer-events-none" />
      
      <Suspense fallback={
        <div className="text-center p-10 rounded-3xl border border-slate-800/80 bg-slate-900/90 backdrop-blur-xl max-w-md w-full shadow-2xl relative z-10">
          <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-blue-500 border-t-transparent mb-4" />
          <p className="text-slate-300 font-medium">Loading...</p>
        </div>
      }>
        <JoinMeetingForm />
      </Suspense>
    </div>
  );
}
