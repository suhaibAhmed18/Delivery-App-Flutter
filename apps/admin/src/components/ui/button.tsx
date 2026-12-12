import Link from "next/link";
import type { ComponentProps } from "react";

import { cn } from "./cn";

export type ButtonKind = "primary" | "secondary" | "ghost" | "danger";

const base =
  "inline-flex select-none items-center whitespace-nowrap justify-center gap-2 rounded-full font-extrabold tracking-[0.005em] " +
  "transition-[transform,background-color,box-shadow,opacity] duration-150 ease-out active:scale-[0.98] " +
  "disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55";

const kinds: Record<ButtonKind, string> = {
  primary:
    "bg-linear-to-b from-primary-top to-primary-bottom text-on-primary shadow-[0_1px_0_#ffffff33_inset,0_8px_18px_-10px_var(--gh-primary)] hover:brightness-[1.06]",
  secondary: "bg-surface text-foreground shadow-card hover:bg-surface-raised",
  ghost: "text-primary hover:bg-tint-primary",
  danger: "bg-surface text-danger shadow-card hover:bg-surface-raised",
};

const sizes = { md: "h-12 px-6 text-[15px]", sm: "h-10 px-4 text-sm" } as const;

interface Style {
  kind?: ButtonKind;
  size?: keyof typeof sizes;
}

export function buttonClass({ kind = "primary", size = "md" }: Style = {}, extra?: string) {
  return cn(base, kinds[kind], sizes[size], extra);
}

export function Button({ kind, size, className, type = "button", ...props }: ComponentProps<"button"> & Style) {
  return <button type={type} className={buttonClass({ kind, size }, className)} {...props} />;
}

export function ButtonLink({ kind, size, className, ...props }: ComponentProps<typeof Link> & Style) {
  return <Link className={buttonClass({ kind, size }, className)} {...props} />;
}
