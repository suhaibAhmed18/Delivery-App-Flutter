import { ChevronRight, Mail, ShieldCheck, Store, Trash2, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { AccountHeader } from "@/components/account-header";
import { SiteFooter } from "@/components/site-footer";
import { ThemeSwitch } from "@/components/theme-switch";
import { Card } from "@/components/ui/card";
import { hasRole } from "@/lib/roles";
import { requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const viewer = await requireViewer("/account");
  const merchant = hasRole(viewer.roles, "merchant_owner", "merchant_staff");
  const staff = hasRole(viewer.roles, "admin", "support");
  return (
    <>
      <AccountHeader />
      <main id="main" className="mx-auto w-full max-w-2xl px-5 pb-4 pt-6 sm:px-8">
        <h1 className="text-[34px] tracking-[-0.03em]">Your account</h1>

        <Section title="Your details">
          <Row icon={Mail} label="Email" value={viewer.email} />
        </Section>

        {merchant || staff ? (
          <Section title="Your panels">
            {merchant ? <LinkRow href="/restaurant" icon={Store} label="Restaurant panel" /> : null}
            {staff ? <LinkRow href="/admin" icon={ShieldCheck} label="Operations panel" /> : null}
          </Section>
        ) : null}

        <Section title="Appearance">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-[15px] text-muted">Automatic follows your device&apos;s setting.</p>
            <ThemeSwitch />
          </div>
        </Section>

        <Section>
          <LinkRow href="/account/delete" icon={Trash2} label="Delete account" destructive />
        </Section>
      </main>
      <SiteFooter appearance={false} />
    </>
  );
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      {title ? <h2 className="mb-2.5 px-1 font-sans text-[13px] font-bold text-muted">{title}</h2> : null}
      <Card className="divide-y divide-border/20 overflow-hidden">{children}</Card>
    </section>
  );
}

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <Icon aria-hidden className="size-5 text-primary" strokeWidth={2.25} />
      <div className="min-w-0">
        <p className="text-[15px] font-bold">{label}</p>
        <p className="truncate text-[14px] text-muted">{value}</p>
      </div>
    </div>
  );
}

function LinkRow({ href, icon: Icon, label, destructive }: { href: string; icon: LucideIcon; label: string; destructive?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-4 px-5 py-4 transition-colors hover:bg-background ${destructive ? "text-danger" : ""}`}
    >
      <Icon aria-hidden className={`size-5 ${destructive ? "" : "text-primary"}`} strokeWidth={2.25} />
      <span className="flex-1 text-[15px] font-bold">{label}</span>
      <ChevronRight aria-hidden className="size-5 text-muted" strokeWidth={2.25} />
    </Link>
  );
}
