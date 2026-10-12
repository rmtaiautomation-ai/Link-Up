"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { BellIcon, SettingsIcon } from "@/components/icons";
import { playReceiveSound } from "@/lib/chat/sounds";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/lib/auth/actions";

type Viewer = {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

/**
 * The app's shared top bar:
 * Brand mark and Title on the left.
 * Theme toggle, Notifications, Settings, and Logout on the right.
 */
export function TopNav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Live unread notification count & realtime subscription
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    async function refreshUnreadCount() {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", viewer.userId)
        .is("read_at", null);
      if (!cancelled) setUnreadCount(count ?? 0);
    }

    const channel = supabase
      .channel(`topnav_notifications:${viewer.userId}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewer.userId}`,
        },
        (payload) => {
          void refreshUnreadCount();
          if (payload.eventType === "INSERT") playReceiveSound();
        },
      )
      .subscribe();

    void refreshUnreadCount();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [viewer.userId]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        document.getElementById("top-nav-notifications")?.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dropdownOpen]);

  // Hide topnav in actual meeting rooms (e.g. /meetings/12345) but NOT on /meetings/clients pages
  if (pathname?.startsWith("/meetings/") && !pathname.startsWith("/meetings/clients")) return null;

  return (
    <header
      id="top-bar"
      className="shrink-0 z-40 h-16 w-full border-b border-border bg-surface-raised shadow-[var(--shadow-card)]"
    >
      <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Left Side */}
        <Link href="/" aria-label="Team Dashboard" className="flex min-h-11 min-w-11 items-center gap-4 hover:opacity-80 transition-opacity">
          <Logo size={36} />
          <span className="hidden sm:inline text-xl font-semibold text-text">Team Dashboard</span>
        </Link>

        {/* Right Side */}
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          
          <div className="relative">
            <button
              id="top-nav-notifications"
              aria-expanded={dropdownOpen}
              aria-haspopup="dialog"
              aria-label={
                unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
              }
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="relative flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
            >
              <BellIcon />
              {unreadCount > 0 && (
                <span
                  id="top-nav-unread-count"
                  className="absolute -top-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-1 text-base font-bold text-white shadow-xs"
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            
            {dropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setDropdownOpen(false)} 
                />
                <div role="dialog" aria-label="Notifications" className="fixed inset-x-4 top-20 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-[360px]">
                  <NotificationDropdown 
                    viewerId={viewer.userId} 
                    onClose={() => setDropdownOpen(false)} 
                  />
                </div>
              </>
            )}
          </div>
          
          <Link
            href="/settings"
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
          >
            <SettingsIcon />
          </Link>

          <form action={signOut}>
            <button
              type="submit"
              className="flex h-11 items-center justify-center rounded-[var(--radius-control)] border border-border px-4 font-medium text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
