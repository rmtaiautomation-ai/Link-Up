"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { lookupMeetingByEmail } from "../actions";

function JoinMeetingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email");
  const uidParam = searchParams.get("uid") || searchParams.get("bookingUid") || searchParams.get("booking_uid");

  const [email, setEmail] = useState(emailParam || "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoJoining, setAutoJoining] = useState(Boolean(emailParam || uidParam));

  useEffect(() => {
    // If a direct booking UID is present from Cal.com, forward immediately
    if (uidParam) {
      router.replace(`/guest/meeting/${encodeURIComponent(uidParam.trim())}`);
      return;
    }

    const storedEmail = typeof window !== "undefined" ? localStorage.getItem("rh_guest_email") : null;
    const targetEmail = emailParam || storedEmail;

    if (targetEmail) {
      const runAutoJoin = async () => {
        setIsSubmitting(true);
        setError(null);
        try {
          const res = await lookupMeetingByEmail(targetEmail.trim());
          if (res.ok && res.bookingUid) {
            router.replace(`/guest/meeting/${res.bookingUid}`);
            return;
          } else {
            setError(res.error || "Could not find an upcoming meeting for this email");
            setAutoJoining(false);
          }
        } catch {
          setError("An unexpected error occurred while connecting");
          setAutoJoining(false);
        } finally {
          setIsSubmitting(false);
        }
      };

      runAutoJoin();
    }
  }, [uidParam, emailParam, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsSubmitting(true);
    setError(null);

    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("rh_guest_email", email.trim());
      }
      const res = await lookupMeetingByEmail(email.trim());
      if (res.ok && res.bookingUid) {
        router.push(`/guest/meeting/${res.bookingUid}`);
      } else {
        setError(res.error || "Could not find a meeting");
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (autoJoining && (isSubmitting || uidParam)) {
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
      <p className="text-slate-400 mb-8">Enter your email to join your meeting</p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            required
            className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
          />
        </div>
        
        {error && (
          <div className="text-red-400 text-sm bg-red-400/10 p-3 rounded-lg border border-red-400/20">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !email}
          className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Finding meeting..." : "Join Meeting"}
        </button>
      </form>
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
