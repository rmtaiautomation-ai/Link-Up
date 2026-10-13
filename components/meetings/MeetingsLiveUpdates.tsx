"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Mounted even when the list is empty; polling recovers dropped events. */
export function MeetingsLiveUpdates({ orgId }: { orgId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const channel = supabase.channel(`meeting_list_${orgId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings", filter: `org_id=eq.${orgId}` }, refresh).subscribe();
    const interval = setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(interval); document.removeEventListener("visibilitychange", refresh); void supabase.removeChannel(channel); };
  }, [orgId, router]);
  return null;
}
