import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet";
  full?: boolean;
  children: ReactNode;
};

/**
 * One button. Section 14 asks for clear buttons and zero decoration, so there are three
 * variants and no more.
 *
 * Sizing is deliberate: min-height 3rem (48px) clears the 44px touch-target floor, and
 * text never drops below 1rem.
 */
const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] " +
  "px-5 text-base font-medium transition-colors " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const variants = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border border-border-strong bg-surface-raised text-text hover:bg-surface",
  quiet: "text-accent underline underline-offset-4 hover:text-accent-hover",
} as const;

export function Button({
  variant = "primary",
  full = false,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`${base} ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
