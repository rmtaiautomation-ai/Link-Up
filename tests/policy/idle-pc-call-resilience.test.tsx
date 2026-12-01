// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  browserClientOptions: null as unknown,
  pollRows: [] as unknown[],
  subscribeCallback: null as ((status?: string) => void) | null,
  channelNames: [] as string[],
  setAuth: vi.fn(),
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  authChangeCallback: null as ((event: string, session: { access_token?: string } | null) => void) | null,
  audioPlay: vi.fn(),
  audioPause: vi.fn(),
  desktopNotifications: [] as Array<{ title: string; options: unknown; close: ReturnType<typeof vi.fn>; onclick: (() => void) | null }>,
  unlockAudioContext: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: (_url: string, _key: string, options?: unknown) => {
    mocks.browserClientOptions = options ?? null;
    return {
      channel: (name: string) => {
        mocks.channelNames.push(name);
        const ch = {
          on: () => ch,
          subscribe: (cb?: (status?: string) => void) => {
            if (cb) mocks.subscribeCallback = cb;
            return ch;
          },
        };
        return ch;
      },
      removeChannel: vi.fn(),
      realtime: { setAuth: mocks.setAuth },
      auth: {
        getSession: mocks.getSession,
        refreshSession: mocks.refreshSession,
        onAuthStateChange: (cb: (event: string, session: { access_token?: string } | null) => void) => {
          mocks.authChangeCallback = cb;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              gte: async () => ({ data: mocks.pollRows, error: null }),
            }),
          }),
        }),
      }),
    };
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/meetings/actions", () => ({
  answerCall: vi.fn(),
  declineCall: vi.fn(),
  missCall: vi.fn(),
}));

vi.mock("@/lib/audio", () => ({
  setupAudioUnlock: vi.fn(),
  unlockAudioContext: mocks.unlockAudioContext,
  getAudioContext: () => null,
}));

vi.mock("@/lib/daily/preload", () => ({
  preloadDailyAudio: vi.fn(),
}));

import { createClient } from "@/lib/supabase/client";
import { IncomingCallBanner } from "@/components/meetings/IncomingCallBanner";
import { DesktopCallAlertPrompt } from "@/components/pwa/DesktopCallAlertPrompt";

describe("Idle PC/laptop incoming-call resilience", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    mocks.browserClientOptions = null;
    mocks.pollRows = [];
    mocks.subscribeCallback = null;
    mocks.channelNames = [];
    mocks.setAuth.mockReset();
    mocks.getSession.mockReset().mockResolvedValue({
      data: {
        session: {
          access_token: "initial-jwt",
          expires_at: Math.floor((Date.now() + 5 * 60_000) / 1000), // 5 min left (<15m threshold)
        },
      },
    });
    mocks.refreshSession.mockReset().mockResolvedValue({
      data: { session: { access_token: "refreshed-jwt-after-1h-idle" } },
    });
    mocks.authChangeCallback = null;
    mocks.audioPlay.mockReset().mockResolvedValue(undefined);
    mocks.audioPause.mockReset();
    mocks.desktopNotifications = [];
    mocks.unlockAudioContext.mockReset();

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    });

    vi.stubGlobal(
      "Audio",
      class {
        loop = false;
        volume = 1;
        muted = false;
        currentTime = 0;
        paused = true;
        play = () => {
          this.paused = false;
          return mocks.audioPlay();
        };
        pause = () => {
          this.paused = true;
          mocks.audioPause();
        };
      },
    );

    const NotificationStub = class {
      static permission = "granted";
      static requestPermission = vi.fn().mockResolvedValue("granted");
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor(title: string, options?: unknown) {
        const entry = { title, options, close: this.close, onclick: null as (() => void) | null };
        mocks.desktopNotifications.push(entry);
        Object.defineProperty(this, "onclick", {
          set(fn) {
            entry.onclick = fn;
          },
          get() {
            return entry.onclick;
          },
        });
      }
    };
    vi.stubGlobal("Notification", NotificationStub);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("enables Supabase Realtime Web Worker heartbeats when Worker is supported", () => {
    vi.stubGlobal("Worker", class {});
    createClient();
    expect(mocks.browserClientOptions).toEqual({
      realtime: { worker: true },
    });
  });

  test("acquires shared Web Lock to prevent Chrome Memory Saver / Sleeping Tabs from freezing LinkUp", () => {
    const lockRequest = vi.fn().mockImplementation((_name, _opts, cb) => cb());
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request: lockRequest },
    });

    const { unmount } = render(<IncomingCallBanner viewerId="viewer-1" initialCalls={[]} />);
    expect(lockRequest).toHaveBeenCalledWith(
      "linkup-active-call-listener",
      { mode: "shared" },
      expect.any(Function),
    );
    unmount();
  });

  test("proactively refreshes expiring 1-hour JWT and reconnects dropped Realtime socket while idle", async () => {
    vi.useFakeTimers();
    render(<IncomingCallBanner viewerId="viewer-1" initialCalls={[]} />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.refreshSession).toHaveBeenCalledOnce();
    expect(mocks.setAuth).toHaveBeenCalledWith("refreshed-jwt-after-1h-idle");
    expect(mocks.channelNames).toEqual(["incoming_calls_viewer-1"]);

    // Simulate WebSocket TIMED_OUT after long background idle
    act(() => {
      mocks.subscribeCallback?.("TIMED_OUT");
      vi.advanceTimersByTime(3100);
    });

    expect(mocks.channelNames).toEqual([
      "incoming_calls_viewer-1",
      "incoming_calls_viewer-1_2",
    ]);
  });

  test("hidden desktop tab still detects incoming call, rings Marimba, flashes tab title, and pops desktop notification", async () => {
    vi.useFakeTimers();
    document.title = "Chats · LinkUp";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });

    mocks.pollRows = [
      {
        id: "sig-idle-1",
        meeting_id: "meet-idle-1",
        caller_id: "boss-1",
        callee_id: "viewer-1",
        status: "ringing",
        created_at: new Date().toISOString(),
        responded_at: null,
        caller: { full_name: "Horace White", avatar_url: null },
        meeting: { status: "ringing", ended_at: null },
      },
    ];

    const { unmount } = render(<IncomingCallBanner viewerId="viewer-1" initialCalls={[]} />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Ringtone plays out loud on desktop even when tab is hidden
    expect(mocks.audioPlay).toHaveBeenCalled();
    // Tab title flashes with caller name
    expect(document.title).toContain("Horace White");
    // Clickable desktop notification pops up over other apps/tabs
    expect(mocks.desktopNotifications).toHaveLength(1);
    expect(mocks.desktopNotifications[0]!.title).toContain("Horace White");

    unmount();
    expect(document.title).toBe("Chats · LinkUp");
  });

  test("DesktopCallAlertPrompt unlocks audio and registers Web Push in one click on PC", async () => {
    const validKey = `B${"A".repeat(86)}`;
    const subscribe = vi.fn().mockResolvedValue({
      endpoint: "https://fcm.googleapis.com/fcm/send/pc-1",
      options: {},
      toJSON: () => ({
        endpoint: "https://fcm.googleapis.com/fcm/send/pc-1",
        keys: { p256dh: validKey, auth: "A".repeat(22) },
      }),
    });

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          active: {
            postMessage: (_msg: unknown, ports: Array<{ reply: (d: unknown) => void }>) =>
              ports[0]?.reply({ version: 1 }),
          },
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(null),
            subscribe,
          },
        }),
      },
    });
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("PushManager", function () {});
    vi.stubGlobal(
      "MessageChannel",
      class {
        port1: { onmessage: ((e: { data: unknown }) => void) | null; close: () => void } = {
          onmessage: null,
          close: vi.fn(),
        };
        port2 = {
          reply: (data: unknown) => this.port1.onmessage?.({ data }),
        };
      },
    );

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({
      ok: true,
      json: async () =>
        init?.body ? { enabled: true } : { available: true, publicKey: validKey },
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(<DesktopCallAlertPrompt />);
    const enableBtn = await screen.findByRole("button", { name: "Enable Alerts" });
    fireEvent.click(enableBtn);

    await waitFor(() => {
      expect(mocks.unlockAudioContext).toHaveBeenCalledOnce();
      expect(subscribe).toHaveBeenCalledOnce();
      expect(screen.queryByRole("button", { name: "Enable Alerts" })).toBeNull();
    });
  });
});
