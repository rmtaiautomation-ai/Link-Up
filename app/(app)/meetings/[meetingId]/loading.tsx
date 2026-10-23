import { MeetingConnecting } from "@/components/meetings/MeetingConnecting";
import { MeetingOpening } from "@/components/meetings/MeetingOpening";
import { Suspense } from "react";

export default function Loading() {
  return <main className="flex min-h-dvh flex-col bg-slate-950 text-white"><Suspense fallback={<MeetingConnecting />}><MeetingOpening /></Suspense></main>;
}
