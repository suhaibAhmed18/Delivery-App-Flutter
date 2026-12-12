"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { inputClass } from "./ui/field";

interface Props {
  label: string;
  name?: string;
  autoComplete: "current-password" | "new-password";
  error?: string;
  hint?: ReactNode;
  aside?: ReactNode;
}

/** A password input with a show/hide switch, like the apps' field. */
export function PasswordField({ label, name = "password", autoComplete, error, hint, aside }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-bold text-foreground">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          maxLength={72}
          spellCheck={false}
          autoCapitalize="none"
          className={`${inputClass} pr-13`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-1 right-1 grid w-11 place-items-center rounded-sm text-muted transition-colors hover:bg-background hover:text-foreground"
        >
          {visible ? <EyeOff aria-hidden className="size-5" strokeWidth={2} /> : <Eye aria-hidden className="size-5" strokeWidth={2} />}
          <span className="sr-only">{visible ? "Hide password" : "Show password"}</span>
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-[13px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
