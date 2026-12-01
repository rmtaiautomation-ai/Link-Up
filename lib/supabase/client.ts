import { createBrowserClient } from "@supabase/ssr";
import { clientEnv } from "@/lib/env";

/**
 * Supabase client for Client Components.
 *
 * Carries the publishable key only. Every rule that matters is enforced by RLS on the
 * server, so this client can do nothing a signed-in user is not allowed to do.
 */
export function createClient() {
  return createBrowserClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      realtime: {
        // Keep Phoenix WebSocket heartbeats alive in a Web Worker so Chrome/Edge
        // Intensive Wake Up Throttling after 5+ minutes in a background tab does not
        // drop the incoming-call Realtime connection.
        worker: typeof Worker !== "undefined",
      },
    },
  );
}
