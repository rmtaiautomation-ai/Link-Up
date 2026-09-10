"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@/components/icons";

type Theme = "light" | "dark";

const STORAGE_KEY = "rh-theme";
const CHANGE_EVENT = "rh-theme-change";

/**
 * The theme lives outside React — in localStorage, and as an attribute on <html> applied
 * before React ever runs. So it is read as an external store rather than copied into
 * state by an effect, which would cause a cascading render on every mount.
 *
 * `storage` covers the same choice being made in another tab; the custom event covers
 * another instance of this toggle on the same page.
 */
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function getSnapshot(): Theme {
  // The attribute on <html> is what is actually being rendered, so it wins.
  const applied = document.documentElement.getAttribute("data-theme");
  if (applied === "light" || applied === "dark") return applied;
  // The server default (see the root layout's data-theme="dark" and inline script).
  return "dark";
}

/** The server always renders dark, so the server snapshot matches. */
const getServerSnapshot = (): Theme => "dark";

/**
 * One button, two states — light or dark, nothing in between.
 *
 * A single glyph shows the mode that is currently applied; clicking it flips straight to
 * the other one. Simpler than a three-way "System" control, and a single 44px target is
 * easier to find and hit than a row of three, which matters for a reader with low vision.
 *
 * `full`: a full-width row with a text label, matching the other rows in the nav drawer,
 * instead of the compact 44x44 icon-only button used standalone (e.g. the login page).
 */
export function ThemeToggle({ full = false }: { full?: boolean }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isDark = theme === "dark";

  function toggle() {
    const next: Theme = isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);

    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still applies to this page; it just will not be remembered.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  const label = isDark ? "Dark mode: switch to light" : "Light mode: switch to dark";
  const Glyph = isDark ? MoonIcon : SunIcon;

  if (full) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={isDark}
        aria-label={label}
        className="flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-base font-medium text-muted dark:text-white hover:bg-surface hover:text-text dark:hover:text-white/80 transition-colors"
      >
        <Glyph aria-hidden="true" className="shrink-0" width={20} height={20} />
        {isDark ? "Dark mode" : "Light mode"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={label}
      title={isDark ? "Dark mode" : "Light mode"}
      className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted dark:text-white hover:bg-surface-raised hover:text-text dark:hover:text-white/80 transition-colors"
    >
      <Glyph />
    </button>
  );
}
