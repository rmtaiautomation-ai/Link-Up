import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { clientEnv } from "@/lib/env";

/**
 * Refreshes the Supabase session cookie on every request and reports whether a user is
 * signed in.
 *
 * This is an OPTIMISTIC check only. It answers "is there a valid session?", never "may
 * this person use the application?" — membership and account status are decided by the
 * database in lib/auth/access.ts, because a redirect is not a security boundary.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getUser() revalidates the token with Supabase. getSession() would only decode
  // whatever the cookie claims, which a client can forge.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user };
}
