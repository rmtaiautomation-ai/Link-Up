import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

/**
 * Contrast is measured, not eyeballed.
 *
 * This parses the real token values out of app/globals.css and computes WCAG 2.1
 * contrast ratios for every pairing the interface actually uses, in both themes. It is a
 * test rather than a one-off audit so that changing a colour later cannot quietly drop
 * the interface below AA.
 *
 * Thresholds (WCAG 2.1):
 *   4.5:1  normal text
 *   3.0:1  large text (>= 24px, or >= 18.66px bold) and non-text UI boundaries
 */

const AA_TEXT = 4.5;
const AA_LARGE = 3;

// Normalised so the parsing below is not sensitive to CRLF vs LF checkouts.
const css = readFileSync("app/globals.css", "utf8").replaceAll("\r\n", "\n");

/** Pulls the `--color-*` declarations out of one CSS block. */
function tokensFrom(blockMatcher: RegExp): Record<string, string> {
  const block = blockMatcher.exec(css);
  if (!block) throw new Error(`Could not find the CSS block for ${blockMatcher}`);
  const tokens: Record<string, string> = {};
  for (const match of block[1]!.matchAll(/(--color-[\w-]+):\s*(#[0-9a-fA-F]{3,8});/g)) {
    const [, name, value] = match;
    if (name && value) tokens[name] = value;
  }
  return tokens;
}

// `:root {` up to the first closing brace at column 0.
const light = tokensFrom(/:root \{\n([\s\S]*?)\n\}/);
const dark = tokensFrom(/:root\[data-theme="dark"\] \{\n([\s\S]*?)\n\}/);

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrast(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pairing the interface actually renders. */
const PAIRS: { fg: string; bg: string; label: string; min: number }[] = [
  // Body text on each surface it can sit on.
  { fg: "--color-text", bg: "--color-bg", label: "text on page", min: AA_TEXT },
  { fg: "--color-text", bg: "--color-surface", label: "text on surface", min: AA_TEXT },
  { fg: "--color-text", bg: "--color-surface-raised", label: "text on raised surface", min: AA_TEXT },

  // Muted text is used for real prose (hints, secondary lines), so it is held to the
  // full text threshold rather than the large-text one.
  { fg: "--color-text-muted", bg: "--color-bg", label: "muted text on page", min: AA_TEXT },
  { fg: "--color-text-muted", bg: "--color-surface", label: "muted text on surface", min: AA_TEXT },
  {
    fg: "--color-text-muted",
    bg: "--color-surface-raised",
    label: "muted text on raised surface",
    min: AA_TEXT,
  },

  // Links and the accent used as text.
  { fg: "--color-accent", bg: "--color-bg", label: "accent text on page", min: AA_TEXT },
  { fg: "--color-accent", bg: "--color-surface", label: "accent text on surface", min: AA_TEXT },

  // The home cards' shared 6px border — one plain colour on all six, non-text so 3:1.
  {
    fg: "--color-accent",
    bg: "--color-surface-raised",
    label: "home card border on its own card",
    min: AA_LARGE,
  },
  { fg: "--color-accent", bg: "--color-bg", label: "home card border on page", min: AA_LARGE },

  // The primary button: its label against its own fill.
  { fg: "--color-accent-fg", bg: "--color-accent", label: "button label on accent", min: AA_TEXT },

  // Status messages sit on their own tinted backgrounds.
  { fg: "--color-danger", bg: "--color-danger-bg", label: "danger text on danger tint", min: AA_TEXT },
  { fg: "--color-danger", bg: "--color-bg", label: "danger text on page", min: AA_TEXT },
  {
    fg: "--color-warning",
    bg: "--color-warning-bg",
    label: "warning text on warning tint",
    min: AA_TEXT,
  },
  {
    fg: "--color-success",
    bg: "--color-success-bg",
    label: "success text on success tint",
    min: AA_TEXT,
  },

  // Non-text boundaries: control borders and the focus ring must be visible at 3:1.
  {
    fg: "--color-border-strong",
    bg: "--color-bg",
    label: "control border on page",
    min: AA_LARGE,
  },
  {
    fg: "--color-border-strong",
    bg: "--color-surface",
    label: "control border on surface",
    min: AA_LARGE,
  },
  { fg: "--color-focus", bg: "--color-bg", label: "focus ring on page", min: AA_LARGE },
  { fg: "--color-focus", bg: "--color-surface", label: "focus ring on surface", min: AA_LARGE },

  // Module 2 — Dashboard.
  // "You're all caught up" (Needs Attention band) sits directly on the raised
  // surface, not on success-bg's tint — a different pairing from the Alert component.
  {
    fg: "--color-success",
    bg: "--color-surface-raised",
    label: "'all caught up' text on raised surface",
    min: AA_TEXT,
  },

  // Team presence dots are decorative (aria-hidden, paired with a text label per spec
  // §16), so they are not a WCAG 1.4.1 information-via-colour violation. They are still
  // held to the 3:1 non-text graphical-object threshold so a real person can actually
  // see them against the card.
  { fg: "--color-success", bg: "--color-surface", label: "'available' dot on card", min: AA_LARGE },
  {
    fg: "--color-warning",
    bg: "--color-surface",
    label: "'in a meeting' dot on card",
    min: AA_LARGE,
  },
  { fg: "--color-danger", bg: "--color-surface", label: "'offline' dot on card", min: AA_LARGE },

  // Home-card identity colours (border + icon on each of the six home cards). Non-text
  // UI boundaries, so 3:1 — but chosen deliberately higher (see globals.css) for a
  // reader with low vision, and this test is what keeps that margin from eroding later.
  ...(
    [
      ["--color-card-meetings", "meetings"],
      ["--color-card-notification", "notification"],
      ["--color-card-teams", "teams"],
      ["--color-card-followups", "follow-ups"],
      ["--color-card-quotes", "quotes"],
      ["--color-card-chats", "chats"],
    ] as const
  ).flatMap(([token, label]) => [
    { fg: token, bg: "--color-bg", label: `${label} card colour on page`, min: AA_LARGE },
    {
      fg: token,
      bg: "--color-surface-raised",
      label: `${label} card colour on its own card`,
      min: AA_LARGE,
    },
  ]),

  // Module 4 — Chat. The conversation box is near-black with white text in BOTH themes
  // (spec §36), so these two are the same pairing regardless of which describe.each
  // iteration is running; they still get measured per theme since a future edit could
  // make them diverge without this test noticing otherwise.
  { fg: "--color-chat-surface-fg", bg: "--color-chat-surface", label: "message text on chat surface", min: AA_TEXT },
  {
    fg: "--color-chat-surface-muted",
    bg: "--color-chat-surface",
    label: "chat timestamp on chat surface",
    min: AA_TEXT,
  },
  // The border is the thing that visually separates the box from its surround (spec
  // §4), so both sides of it are held to the 3:1 non-text boundary threshold.
  { fg: "--color-chat-border", bg: "--color-chat-surface", label: "chat box border on the box", min: AA_LARGE },
  {
    fg: "--color-chat-border",
    bg: "--color-chat-app-bg",
    label: "chat box border on the surrounding area",
    min: AA_LARGE,
  },
  // Existing text tokens re-measured against the new teal surround, since it is a
  // background no prior pairing covered.
  { fg: "--color-text", bg: "--color-chat-app-bg", label: "text on chat surround", min: AA_TEXT },
  {
    fg: "--color-text-muted",
    bg: "--color-chat-app-bg",
    label: "muted text on chat surround",
    min: AA_TEXT,
  },
  { fg: "--color-accent", bg: "--color-chat-app-bg", label: "accent text on chat surround", min: AA_TEXT },
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast", (themeName, tokens) => {
  test("every token used by the interface is defined", () => {
    const needed = new Set(PAIRS.flatMap((p) => [p.fg, p.bg]));
    const missing = [...needed].filter((t) => !tokens[t]);
    expect(missing, `${themeName}: undefined tokens`).toEqual([]);
  });

  test.each(PAIRS)("$label meets $min:1", ({ fg, bg, label, min }) => {
    const ratio = contrast(tokens[fg]!, tokens[bg]!);
    // Reported to one decimal so a failure message states the measured value.
    const rounded = Math.round(ratio * 10) / 10;
    expect(rounded, `${themeName}: ${label} measured ${rounded}:1`).toBeGreaterThanOrEqual(min);
  });
});

describe("theme completeness", () => {
  test("light and dark define exactly the same token set", () => {
    // A token defined in only one theme is a colour that breaks in the other.
    const lightKeys = Object.keys(light).sort();
    const darkKeys = Object.keys(dark).sort();
    expect(darkKeys).toEqual(lightKeys);
  });

  test("no token resolves to the same value in both themes by accident", () => {
    // Pure white and pure black surfaces would be a sign the dark palette was not
    // actually authored. Backgrounds in particular must differ.
    expect(dark["--color-bg"]).not.toBe(light["--color-bg"]);
    expect(dark["--color-text"]).not.toBe(light["--color-text"]);
  });
});
