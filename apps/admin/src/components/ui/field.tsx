import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "./cn";

export const inputClass =
  "block h-12 w-full rounded-md border border-border/45 bg-surface px-4 text-[16px] text-foreground " +
  "placeholder:text-muted/80 transition-[border-color,box-shadow] duration-150 " +
  "hover:border-border focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/18 " +
  "aria-invalid:border-danger aria-invalid:focus:ring-danger/18";

interface FieldProps extends Omit<ComponentProps<"input">, "id"> {
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Something next to the label, such as a "Forgot password?" link. */
  aside?: ReactNode;
}

/** A labelled input with its hint and error tied to it for screen readers. */
export function TextField({ label, hint, error, aside, className, ...input }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-bold text-foreground">
          {label}
        </label>
        {aside}
      </div>
      <input
        id={id}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
        {...input}
      />
      {error ? (
        <p id={errorId} className="text-[13px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
