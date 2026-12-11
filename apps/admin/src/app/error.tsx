"use client";

import { RotateCw, TriangleAlert } from "lucide-react";

import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Shown when a page fails to load; details stay in the server's logs. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main" className="flex flex-1 items-start justify-center px-5 pt-16">
      <Card className="w-full max-w-md p-8 text-center sm:p-10">
        <TriangleAlert aria-hidden className="mx-auto size-10 text-warning" strokeWidth={2} />
        <h1 className="mt-4 text-[28px] tracking-[-0.03em]">This page didn&apos;t load</h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-muted">
          Something went wrong on our side, or the connection dropped. Try again in a moment.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button onClick={retry}>
            <RotateCw aria-hidden className="size-4" strokeWidth={2.5} />
            Try again
          </Button>
          <ButtonLink href="/" kind="secondary">
            Home page
          </ButtonLink>
        </div>
      </Card>
    </main>
  );
}
