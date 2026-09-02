"use client";

import { useSyncExternalStore } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/icons";

type Theme = "system" | "light" | "dark";

const STORAGE_KEY = "rh-theme";
const CHANGE_EVENT = "rh-theme-change";

const OPTIONS: { value: Theme; label: string; Icon: typeof SunIcon }[] = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "system", label: "System", Icon: MonitorIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
];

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
  // The attribute on <html> is what is actually being rendered, so it wins. Storage can
  // disagree with it — site data blocked, or a value written by something other than this
  // control — and a toggle that highlights "System" while the page is plainly dark is
  // reporting a fiction.
  const applied = document.documentElement.getAttribute("data-theme");
  if (applied === "light" || applied === "dark") return applied;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // Private browsing, or site data blocked. The OS preference still applies.
  }
  return "system";
}

/** The server cannot know the choice, so it renders the default and the client corrects it. */
const getServerSnapshot = (): Theme => "system";

/**
 * Three states, not two.
 *
 * A two-state toggle silently overrides the operating system the first time it is
 * touched, with no way back to "follow the OS". "System" is the default and stays
 * reachable.
 *
 * Removing `data-theme` hands control back to the `prefers-color-scheme` rules in
 * globals.css. A matching inline script in the root layout applies the stored value
 * before first paint, so an explicit choice never flashes the other mode.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function choose(next: Theme) {
    const root = document.documentElement;
    if (next === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", next);

    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still applies to this page; it just will not be remembered.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  return (
    <fieldset className="flex items-center gap-1 rounded-full border border-border p-1">
      {/* Names the group for screen readers without taking space on screen. */}
      <legend className="sr-only">Colour theme</legend>

      {OPTIONS.map(({ value, label, Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            aria-pressed={selected}
            title={label}
            className={
              "inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors " +
              (selected ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-raised")
            }
          >
            <Icon />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
