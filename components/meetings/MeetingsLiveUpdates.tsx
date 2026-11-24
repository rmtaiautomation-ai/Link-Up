"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Mounted even when the list is empty; polling recovers dropped events. */
export function MeetingsLiveUpdates({ orgId }: { orgId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const debouncedRefresh = () => {
      if (document.visibilityState !== "visible") return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => { debounceTimer = null; router.refresh(); }, 500);
    };
    const channel = supabase.channel(`meeting_list_${orgId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings", filter: `org_id=eq.${orgId}` }, debouncedRefresh).subscribe();
    const interval = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener("visibilitychange", refresh);
      void supabase.removeChannel(channel);
    };
  }, [orgId, router]);
  return null;
}
