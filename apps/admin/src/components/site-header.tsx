import { CircleUserRound } from "lucide-react";

import { getSignedIn } from "@/lib/session";

import { Logo } from "./logo";
import { ButtonLink } from "./ui/button";

/** The public pages' header: the name, and sign-in or the account. */
export async function SiteHeader() {
  const signedIn = await getSignedIn();
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Logo />
      <nav aria-label="Account" className="flex items-center gap-2">
        {signedIn ? (
          <ButtonLink href="/account" kind="secondary" size="sm">
            <CircleUserRound aria-hidden className="size-4" strokeWidth={2.25} />
            Your account
          </ButtonLink>
        ) : (
          <>
            <ButtonLink href="/sign-in" kind="ghost" size="sm">
              Sign in
            </ButtonLink>
            {/* On phones the hero's own button sits just below. */}
            <ButtonLink href="/sign-up" size="sm" className="max-sm:hidden">
              Partner with us
            </ButtonLink>
          </>
        )}
      </nav>
    </header>
  );
}
