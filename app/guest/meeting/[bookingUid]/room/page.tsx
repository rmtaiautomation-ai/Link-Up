import Link from "next/link";
import type { Route } from "next";
import { getGuestConferenceAccess } from "@/lib/meetings/guest-conference";
import { GuestConferenceClient } from "./GuestConferenceClient";

export default async function GuestConferencePage({ params }: { params: Promise<{ bookingUid: string }> }) {
  const { bookingUid } = await params;
  const access = await getGuestConferenceAccess(bookingUid);
  if (!access.ok) return <main className="flex min-h-screen items-center justify-center p-6">
    <div className="max-w-md text-center"><h1 className="mb-4 text-2xl font-semibold">Meeting unavailable</h1>
      <p role="alert" className="mb-6 text-base">{access.error}</p>
      <Link className="inline-flex min-h-11 items-center underline" href={`/guest/meeting/${encodeURIComponent(bookingUid)}` as Route}>Back to your booking</Link>
    </div></main>;
  return <GuestConferenceClient bookingUid={bookingUid} roomId={access.roomId} jwt={access.jwt} displayName={access.displayName} />;
}
