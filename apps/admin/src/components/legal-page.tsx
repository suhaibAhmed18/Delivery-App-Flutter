import type { ReactNode } from "react";

import { LEGAL_UPDATED } from "@/lib/site";

import { Card } from "./ui/card";

/** A long policy page: title, last-updated date, and readable body text. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-8">
      <Card className="px-6 py-9 sm:px-12 sm:py-12">
        <h1 className="text-[36px] leading-tight tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 text-[14px] font-semibold text-muted">Last updated {LEGAL_UPDATED}</p>
        <div
          className={
            "mt-8 text-[16px] leading-[1.7] text-foreground/90 " +
            "[&_h2]:mt-10 [&_h2]:scroll-mt-6 [&_h2]:text-[22px] [&_h2]:tracking-[-0.02em] [&_h2]:text-foreground " +
            "[&_h3]:mt-6 [&_h3]:text-[17px] [&_h3]:text-foreground " +
            "[&_p]:mt-3 [&_ul]:mt-3 [&_ul]:grid [&_ul]:gap-1.5 [&_ul]:pl-5 [&_ul]:list-disc [&_li]:pl-1 " +
            "[&_a]:font-bold [&_a]:text-primary [&_a:hover]:underline [&_strong]:text-foreground"
          }
        >
          {children}
        </div>
      </Card>
    </main>
  );
}
