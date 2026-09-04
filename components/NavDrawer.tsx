"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import type { ComponentType, SVGProps, KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  BellIcon,
  ChatIcon,
  ChevronRightIcon,
  HomeIcon,
  MeetingIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/icons";

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

const LINKS: { href: Route; label: string; Icon: IconType }[] = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/meetings", label: "Meetings", Icon: MeetingIcon },
  { href: "/notifications", label: "Notifications", Icon: BellIcon },
  { href: "/teams", label: "Teams", Icon: UsersIcon },
  { href: "/chats", label: "Chats", Icon: ChatIcon },
];

const rowClass =
  "flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-base font-medium text-muted hover:bg-surface hover:text-text";
const activeRowClass =
  "flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-base font-medium bg-accent/10 text-accent";

/**
 * The app's only navigation: a drawer pinned off-canvas at the left edge, out of normal
 * document flow (`fixed`), so it never takes space away from the page — the card grid
 * keeps its exact size whether the drawer is open or closed.
 *
 * Always visible at rest: a real, focusable 44x64 handle button at the left edge — the
 * one guaranteed way in on touch or keyboard. Hovering the handle also opens it, for a
 * mouse; once open, hovering the panel itself keeps it open too.
 *
 * While closed, the panel is `inert` (and `aria-hidden`): its links cannot be tabbed to,
 * clicked, or found by role/name until it is open. That is not just tidiness — every
 * placeholder page already has its own "Home" link, and without this the drawer's Home
 * link would be a second, ambiguous match for the same name on every page, whether or not
 * it is visually open.
 */
export function NavDrawer() {
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const [hovering, setHovering] = useState(false);
  const open = pinned || hovering;

  function close() {
    setPinned(false);
    setHovering(false);
  }

  // The only way to dismiss a pinned-open drawer on a touch device, which has no "hover
  // away": tapping anywhere outside it closes it.
  useEffect(() => {
    if (!pinned) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setPinned(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [pinned]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      close();
      rootRef.current?.querySelector("button")?.focus();
    }
  }

  return (
    // `display:contents` on purpose: this wrapper exists only to group event handlers
    // (mouse enter/leave and Escape bubble up through it from the button/nav below,
    // unaffected by `contents`) — it generates no box of its own. Earlier this was a real
    // `fixed` div, and its shrink-to-fit layout box was 256px wide and full-height even
    // while the panel inside it was translated off-canvas — invisible, but still there,
    // still capturing clicks, and it silently ate clicks on real page content underneath
    // (e.g. a placeholder page's own "Home" link). The button and the nav below are each
    // independently `fixed` now, so only their own real, visible area can ever be hit.
    <div ref={rootRef} className="contents" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onKeyDown={onKeyDown}>
      {/* Always visible, regardless of open state: the one guaranteed way to reach the
          drawer without relying on a precise hover. Full viewport height (not just a
          small tab) so hovering ANYWHERE along the left edge — not one exact spot — pulls
          the drawer out; the width stays the same 44px real target. */}
      <button
        type="button"
        onClick={() => setPinned((value) => !value)}
        aria-expanded={open}
        aria-controls="nav-drawer-panel"
        aria-label={open ? "Close navigation" : "Open navigation"}
        className="fixed inset-y-0 left-0 z-50 flex w-11 items-center justify-center border-r border-border bg-surface-raised text-muted shadow-[var(--shadow-card)] hover:text-text"
      >
        <ChevronRightIcon
          className={`transition-transform ${open ? "rotate-180" : ""}`}
          width={16}
          height={16}
        />
      </button>

      <nav
        id="nav-drawer-panel"
        aria-label="Primary"
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col gap-1 border-r border-border bg-surface-raised p-4 pt-6 shadow-[var(--shadow-card)] transition-transform duration-200 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-6 px-1">
          <Logo size={40} />
        </div>

        <ul className="flex flex-col gap-1">
          {LINKS.map(({ href, label, Icon }) => {
            const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={isActive ? activeRowClass : rowClass}
                  onClick={close}
                >
                  <Icon aria-hidden="true" className="shrink-0" width={20} height={20} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto flex flex-col gap-1 border-t border-border pt-3">
          <ThemeToggle full />
          <Link
            href="/settings"
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
            className={pathname.startsWith("/settings") ? activeRowClass : rowClass}
            onClick={close}
          >
            <SettingsIcon aria-hidden="true" className="shrink-0" width={20} height={20} />
            Settings
          </Link>
        </div>
      </nav>
    </div>
  );
}
