"use client";

import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

import { buttonClass, type ButtonKind } from "./ui/button";

/** A form's submit button: busy and disabled while the form is sending. */
export function SubmitButton({
  children,
  kind,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & { kind?: ButtonKind }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className={buttonClass({ kind }, className)} {...props}>
      {pending ? <LoaderCircle aria-hidden className="size-4 animate-spin" strokeWidth={2.5} /> : null}
      {children}
    </button>
  );
}
