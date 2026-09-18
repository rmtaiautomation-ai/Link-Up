import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import GuestMeetingClient from "./GuestMeetingClient";

export default async function GuestMeetingPage({ params }: { params: Promise<{ bookingUid: string }> }) {
  const p = await params;
  const supabase = createAdminClient();
  const { data: meeting } = await supabase
    .from("meetings")
    .select("id, status, room_id, title, client:clients(name, company_name)")
    .eq("booking_uid", p.bookingUid)
    .single();

  if (!meeting) {
    notFound();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <GuestMeetingClient meeting={meeting as any} bookingUid={p.bookingUid} />;
}
