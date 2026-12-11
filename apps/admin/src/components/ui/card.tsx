import type { ComponentProps } from "react";

import { cn } from "./cn";

/** The apps' surface card: solid surface, soft shadow, large radius. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl bg-surface shadow-card", className)} {...props} />;
}
