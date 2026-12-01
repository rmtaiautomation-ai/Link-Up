import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Runs before every rendered route.
 *
 * Two jobs, both deliberately narrow:
 *   1. Refresh the Supabase session cookie so a signed-in user stays signed in.
 *   2. Send a caller with no session to the login page.
 *
 * It does NOT decide whether someone may use the application. That question needs the
 * database (is this person a member? are they active?) and is answered in
 * lib/auth/access.ts, enforced by RLS underneath. Next's own guidance is to keep this
 * layer to cookie-only optimistic checks, and a suspended member must be stopped by the
 * data layer regardless of what any redirect does.
 *
 * Note: this file was `middleware.ts` in earlier Next.js versions. Next 16 renamed the
 * convention to `proxy.ts`; the behaviour is unchanged.
 */

const PUBLIC_PATHS = ["/login", "/auth/callback", "/auth/signout", "/api/webhooks", "/api/cron/booking-emails", "/guest"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Cookie-free, bearer/signature-verified machine routes do not need a Supabase
  // session lookup or cookie refresh in middleware.
  const isMachinePost =
    request.method === "POST" &&
    (path === "/api/cron/daily-lifecycle" ||
      path === "/api/cron/baserow-enrichment" ||
      path === "/api/cron/baserow-profiles" ||
      path === "/api/cron/booking-emails" ||
      path === "/api/call-push/native-action" ||
      path === "/api/webhooks" ||
      path.startsWith("/api/webhooks/"));
  if (isMachinePost) {
    return NextResponse.next();
  }

  const { response, user } = await updateSession(request);

  // Guest access is authenticated by the current booking capability/admission
  // inside this exact POST handler; guests do not have Supabase account cookies.
  const guestConference = request.method === "POST" && /^\/api\/guest\/meetings\/[a-zA-Z0-9_-]{8,128}\/conference$/.test(path);
  const dailyWorker = request.method === "POST" && path === "/api/cron/daily-lifecycle";
  // Native Answer POST self-authenticates and issues a GET redirect, including on
  // expired sessions. Do not forward an unauthenticated POST to the login page.
  const meetingAnswer = request.method === "POST" && path === "/api/meetings/answer";
  // These exact service POSTs authenticate their own bearer in the handler.
  const baserowWorker = request.method === "POST" && ["/api/cron/baserow-enrichment", "/api/cron/baserow-profiles"].includes(path);
  // Exact PWA resources only: do not make /install/* or other metadata/API paths public.
  const publicInstallation =
    path === "/manifest.webmanifest" ||
    path === "/install" ||
    path === "/sw.js" ||
    path === "/downloads/LinkUp.apk";
  const isPublic = publicInstallation || meetingAnswer || dailyWorker || baserowWorker || guestConference || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Preserve where they were heading so sign-in can return them there.
    if (path !== "/") url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Everything except static assets and image optimization. Without this the proxy
  // would run on CSS and JS too and could block them from loading.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|wav|mp3|ogg|apk)$).*)"],
};
