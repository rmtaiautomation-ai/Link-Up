"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SettingsIcon } from "@/components/icons";

/**
 * The app's only shared chrome: a top bar, everything grouped on the left — the brand
 * mark, the theme toggle, then Settings. No nav links: the home page's own cards are the
 * only way to Meetings/Notifications/Teams/Chats, so this bar carries branding and the two
 * global controls only, nothing more.
 *
 * Auto-hides on scroll down and reappears on scroll up, so it stays out of the way while
 * reading a long list but is always one scroll-up away — never more than that, since it
 * also always reappears near the top of the page regardless of direction. `fixed`, so
 * hiding it doesn't reflow the page; `main` reserves its height as static top padding
 * (app/(app)/layout.tsx) so content never jumps when it shows or hides.
 */
export function TopNav() {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  // Reset to visible on every navigation — arriving on a new page should never leave the
  // bar hidden from a scroll position on the previous one. Done during render (the
  // sanctioned way to reset state when a value changes), not in an effect, so it takes
  // effect in the same commit rather than one render late. The ref itself is only ever
  // touched in an effect, never during render.
  const [trackedPathname, setTrackedPathname] = useState(pathname);
  if (pathname !== trackedPathname) {
    setTrackedPathname(pathname);
    setHidden(false);
  }

  useEffect(() => {
    lastY.current = window.scrollY;
  }, [trackedPathname]);

  useEffect(() => {
    function onScroll() {
      const y = window.scrollY;
      if (y <= 80) {
        setHidden(false);
        lastY.current = y;
        return;
      }
      const delta = y - lastY.current;
      // `lastY` only moves once a threshold is actually crossed — not on every tick — so
      // a scroll made of many small events (smooth/trackpad scrolling fires plenty of
      // them) still accumulates against the same reference point instead of resetting
      // every tick, which would mean a delta this small never crosses 8px at all.
      if (delta > 8) {
        setHidden(true);
        lastY.current = y;
      } else if (delta < -8) {
        setHidden(false);
        lastY.current = y;
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      id="top-bar"
      className={`fixed inset-x-0 top-0 z-40 h-16 border-b border-border bg-surface-raised shadow-[var(--shadow-card)] transition-transform duration-200 ${
        hidden ? "-translate-y-full" : "translate-y-0"
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-4xl items-center gap-3 px-6">
        <Logo size={36} />
        <ThemeToggle />
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface hover:text-text"
        >
          <SettingsIcon />
        </Link>
      </div>
    </header>
  );
}
