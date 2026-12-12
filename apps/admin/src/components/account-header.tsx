import { LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { signOut } from "@/app/actions/sign-out";

import { Logo } from "./logo";
import { buttonClass } from "./ui/button";

/** The header on signed-in pages: the name, any links, and sign out. */
export function AccountHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Logo />
      <div className="flex items-center gap-2">
        {children}
        <form action={signOut}>
          <button type="submit" className={buttonClass({ kind: "secondary", size: "sm" })}>
            <LogOut aria-hidden className="size-4" strokeWidth={2.25} />
            <span className="max-sm:sr-only">Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}
