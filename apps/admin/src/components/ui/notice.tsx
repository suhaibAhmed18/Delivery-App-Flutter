import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "./cn";

const tones = {
  error: { icon: CircleAlert, className: "text-danger", role: "alert" },
  success: { icon: CircleCheck, className: "text-success", role: "status" },
  info: { icon: Info, className: "text-info", role: "status" },
} as const;

/** A short message about the form or page, read out when it appears. */
export function Notice({ tone, children, className }: { tone: keyof typeof tones; children: ReactNode; className?: string }) {
  const { icon: Icon, className: color, role } = tones[tone];
  return (
    <div role={role} className={cn("flex items-start gap-2.5 rounded-md bg-background px-3.5 py-3 text-[15px] leading-snug", className)}>
      <Icon aria-hidden className={cn("mt-px size-[18px] shrink-0", color)} strokeWidth={2.25} />
      <div className="text-foreground">{children}</div>
    </div>
  );
}
