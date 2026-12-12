import { Compass } from "lucide-react";
import type { Metadata } from "next";

import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Replaces the title of the page that called notFound(), so a page someone
// may not see doesn't name itself in the tab.
export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <header className="mx-auto w-full max-w-6xl px-5 py-5 sm:px-8">
        <Logo />
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-5 pt-10">
        <Card className="w-full max-w-md p-8 text-center sm:p-10">
          <Compass aria-hidden className="mx-auto size-10 text-primary" strokeWidth={2} />
          <h1 className="mt-4 text-[30px] tracking-[-0.03em]">We can&apos;t find that page</h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-muted">
            The link may be old, or the page may have moved.
          </p>
          <ButtonLink href="/" className="mt-7">
            Go to the home page
          </ButtonLink>
        </Card>
      </main>
    </>
  );
}
