"use client";

import { useCallback, useEffect, useState } from "react";

/** Page visibility alone is not activity: start only on the provider's joined event. */
export function useConferenceActivity(record: () => Promise<boolean>, enabled = true) {
  const [joined, setJoined] = useState(false);
  const [activityError, setActivityError] = useState(false);
  const onJoined = useCallback(() => setJoined(true), []);
  const onDisconnected = useCallback(() => setJoined(false), []);
  useEffect(() => {
    if (!joined || !enabled) return;
    let disposed = false;
    let pending = false;
    const renew = async () => {
      if (pending) return;
      pending = true;
      try {
        const ok = await record();
        if (!disposed) setActivityError(!ok);
      } catch { if (!disposed) setActivityError(true); }
      finally { pending = false; }
    };
    void renew();
    const timer = setInterval(renew, 30_000);
    return () => { disposed = true; clearInterval(timer); };
  }, [joined, record, enabled]);
  return { onJoined, onDisconnected, activityError };
}
