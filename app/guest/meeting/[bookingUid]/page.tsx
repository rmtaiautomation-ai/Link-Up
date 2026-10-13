import { notFound } from "next/navigation";
import { readGuestBooking, guestMeetingView } from "@/lib/meetings/guest";
import GuestMeetingClient from "./GuestMeetingClient";

export default async function GuestMeetingPage({ params }: { params: Promise<{ bookingUid: string }> }) {
  const p = await params;
  const meeting = await readGuestBooking(p.bookingUid);

  if (!meeting) {
    notFound();
  }

  return <GuestMeetingClient meeting={guestMeetingView(meeting)} bookingUid={p.bookingUid} />;
}
