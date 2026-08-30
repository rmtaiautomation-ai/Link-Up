/**
 * The one brand mark, used everywhere the product identifies itself: login, the
 * authenticated header, and every status screen a person might land on.
 *
 * Flat and single-purpose rather than illustrative, in keeping with Section 14's "zero
 * decoration" rule — it reads as a mark, not as art. The face uses `currentColor` on the
 * accent fill, so it themes for free and never needs a second version for dark mode.
 */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="36" height="36" rx="10" className="fill-accent" />
      <path
        d="M18 8v3"
        stroke="var(--color-accent-fg)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="9"
        y="11"
        width="18"
        height="14"
        rx="5"
        stroke="var(--color-accent-fg)"
        strokeWidth="2"
      />
      <circle cx="14.5" cy="18" r="1.75" className="fill-accent-fg" />
      <circle cx="21.5" cy="18" r="1.75" className="fill-accent-fg" />
    </svg>
  );
}

/** The mark plus the wordmark, for places that need the full lockup. */
export function LogoLockup({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Logo size={size} />
      <span className="text-lg font-semibold tracking-tight">Robots Helper</span>
    </span>
  );
}
