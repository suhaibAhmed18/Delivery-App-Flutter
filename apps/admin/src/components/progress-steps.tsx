import { Check } from "lucide-react";

import { cn } from "./ui/cn";

/**
 * Where something stands in a short sequence. `current` is the step under
 * way; steps before it are done, and `steps.length` means all are done.
 */
export function ProgressSteps({ steps, current, label }: { steps: readonly string[]; current: number; label: string }) {
  return (
    <ol aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="grid gap-2">
            <span
              aria-hidden
              className={cn("h-1.5 rounded-full", done ? "bg-primary" : active ? "bg-primary/40" : "bg-border/30")}
            />
            <span className={cn("flex items-center gap-1 text-[13px] font-bold", done || active ? "text-foreground" : "text-muted")}>
              {done ? <Check aria-hidden className="size-3.5 shrink-0 text-primary" strokeWidth={3} /> : null}
              <span className="truncate">{step}</span>
              {done ? <span className="sr-only">, done</span> : null}
              {active ? <span className="sr-only">, current step</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
