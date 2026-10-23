"use client";

import { useSearchParams } from "next/navigation";
import { CallingPlaceholder } from "./CallingPlaceholder";
import { MeetingConnecting } from "./MeetingConnecting";

export function MeetingOpening() {
  // Cosmetic navigation intent only. Page/endpoint access checks stay authoritative.
  return useSearchParams().get("outgoing") === "1" ? <CallingPlaceholder /> : <MeetingConnecting />;
}
