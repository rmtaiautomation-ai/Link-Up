import { beforeEach, expect, test, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const state = vi.hoisted(() => ({ signedIn: false }));
vi.mock("@/lib/supabase/proxy", () => ({
  updateSession: vi.fn(async () => {
    const response = NextResponse.next();
    // A fake refreshed cookie proves that the public-route handling preserves it.
    response.cookies.set("qa-refresh", "refreshed", { httpOnly: true });
    return { response, user: state.signedIn ? { id: "qa-user" } : null };
  }),
}));
import { proxy } from "@/proxy";

beforeEach(() => { state.signedIn = false; });

test.each(["/install", "/manifest.webmanifest", "/sw.js"])("anonymous %s is public without losing the session response", async path => {
  const response = await proxy(new NextRequest(`https://example.test${path}`));
  expect(response.status).toBe(200);
  expect(response.headers.get("location")).toBeNull();
  expect(response.cookies.get("qa-refresh")?.value).toBe("refreshed");
});

test.each(["/install/admin", "/sw.js/private", "/install-private", "/manifest.webmanifest/admin", "/", "/chats", "/clients", "/api/attachments/private-id"])("anonymous %s remains protected", async path => {
  const response = await proxy(new NextRequest(`https://example.test${path}`));
  expect(response.status).toBe(307);
  const redirect = new URL(response.headers.get("location")!);
  expect(redirect.pathname).toBe("/login");
  expect(redirect.searchParams.get("next")).toBe(path === "/" ? null : path);
});

test.each(["/install", "/manifest.webmanifest", "/chats"])("signed-in %s preserves the refreshed cookie and navigation", async path => {
  state.signedIn = true;
  const response = await proxy(new NextRequest(`https://example.test${path}`));
  expect(response.status).toBe(200);
  expect(response.cookies.get("qa-refresh")?.value).toBe("refreshed");
});

test("signed-in login navigation still returns to the app", async () => {
  state.signedIn = true;
  const response = await proxy(new NextRequest("https://example.test/login"));
  expect(response.headers.get("location")).toBe("https://example.test/");
});
