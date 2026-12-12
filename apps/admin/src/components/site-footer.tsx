import Link from "next/link";

import { SITE_NAME } from "@/lib/site";

import { ThemeSwitch } from "./theme-switch";

/**
 * Legal links, the year and the appearance switch. Pages that already show
 * the switch in their content pass appearance={false}, so it appears once.
 */
export function SiteFooter({ appearance = true }: { appearance?: boolean }) {
  return (
    <footer className="mx-auto mt-auto w-full max-w-6xl px-5 pb-8 pt-14 sm:px-8">
      <div className="flex flex-col gap-5 border-t border-border/25 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-muted">
          <Link className="rounded-xs hover:text-foreground" href="/legal/terms">
            Terms of Service
          </Link>
          <Link className="rounded-xs hover:text-foreground" href="/legal/privacy">
            Privacy Policy
          </Link>
          <Link className="rounded-xs hover:text-foreground" href="/account/delete">
            Delete your account
          </Link>
        </nav>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <p className="text-sm text-muted">
            © {new Date().getFullYear()} {SITE_NAME}
          </p>
          {appearance ? <ThemeSwitch /> : null}
        </div>
      </div>
    </footer>
  );
}
