import type { ReactNode } from "react";

import { Card } from "./ui/card";

/** A sign-in style page: a title, a short line, and the form on a card. */
export function AuthCard({ title, lead, children, footer }: { title: string; lead?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="w-full max-w-[440px]">
      <Card className="p-7 sm:p-9">
        <h1 className="text-[30px] leading-tight tracking-[-0.03em]">{title}</h1>
        {lead ? <div className="mt-2.5 text-[15px] leading-relaxed text-muted">{lead}</div> : null}
        <div className="mt-7">{children}</div>
      </Card>
      {footer ? <div className="mt-6 text-center text-[15px] text-muted">{footer}</div> : null}
    </div>
  );
}
