import type { ReactNode } from "react";
import { AlertIcon } from "@/components/icons";

type AlertProps = {
  children: ReactNode;
  tone?: "danger" | "warning" | "info";
  /**
   * `assertive` for something the person just caused (a rejected sign-in);
   * `polite` for something that was already true when the page loaded.
   */
  live?: "assertive" | "polite";
};

const tones = {
  danger: "border-danger bg-danger-bg text-danger",
  warning: "border-warning bg-warning-bg text-warning",
  info: "border-border-strong bg-surface text-text",
} as const;

export function Alert({ children, tone = "danger", live = "assertive" }: AlertProps) {
  return (
    <div
      role={live === "assertive" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-base ${tones[tone]}`}
    >
      <AlertIcon className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
