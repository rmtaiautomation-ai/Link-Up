import { getGuestConferenceAccess } from "@/lib/meetings/guest-conference";
import { GuestConferenceClient } from "./GuestConferenceClient";

export default async function GuestConferencePage({ params }: { params: Promise<{ bookingUid: string }> }) {
  const { bookingUid } = await params;
  const access = await getGuestConferenceAccess(bookingUid);
  if (!access.ok) return <main className="flex min-h-screen items-center justify-center p-6">
    <div className="max-w-md text-center"><h1 className="mb-4 text-2xl font-semibold">Meeting unavailable</h1>
      <p role="alert" className="mb-6 text-base">{access.error}</p>
      <a className="inline-flex min-h-11 items-center underline" href={`/guest/meeting/${encodeURIComponent(bookingUid)}`}>Back to your booking</a>
    </div></main>;
  return <GuestConferenceClient dailyEndpoint={access.dailyEndpoint} bookingUid={bookingUid} roomId={access.roomId} jwt={access.jwt} displayName={access.displayName} />;
}
