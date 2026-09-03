import type { InputHTMLAttributes } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  hint?: string;
};

/**
 * A labelled input.
 *
 * The label is a real <label> bound by id — never a placeholder standing in for one.
 * Placeholder-as-label disappears the moment someone types, which is exactly when a
 * person who has lost their place needs it most.
 */
export function Field({ label, name, hint, className = "", ...props }: FieldProps) {
  const hintId = hint ? `${name}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={name} className="text-base font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-describedby={hintId}
        // Chrome writes a caret-color onto the input after mount, which the server has no
        // way to predict — the same browser behaviour Module 2 documented for its search
        // placeholder. Suppresses only that one attribute-level warning on this element.
        suppressHydrationWarning
        className={
          "min-h-12 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised " +
          "px-4 text-base text-text placeholder:text-muted " +
          className
        }
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-base text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
