import { BadgeCheck, CircleX, ClipboardList, CreditCard, Hourglass, Store, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { AccountHeader } from "@/components/account-header";
import { ProgressSteps } from "@/components/progress-steps";
import { SiteFooter } from "@/components/site-footer";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { callService } from "@/lib/api";
import { type Application, formatPhone, formatUsd, formatWhen, stateName, US_TIME_ZONES } from "@/lib/onboarding";
import { requireViewer } from "@/lib/session";
import { SITE_NAME } from "@/lib/site";

import { PayForm } from "./pay-form";

export const metadata: Metadata = { title: "Your restaurant" };

const STEPS = ["Apply", "Pay", "Review", "Go live"] as const;

export default async function RestaurantPage({ searchParams }: PageProps<"/restaurant">) {
  const viewer = await requireViewer("/restaurant");
  const backFromStripe = (await searchParams).paid === "1";
  const { application, activationFeeCents } = await callService<{
    application: Application | null;
    activationFeeCents: number | null;
  }>("/v1/merchant/application", { token: viewer.token });

  return (
    <>
      <AccountHeader>
        <ButtonLink href="/account" kind="ghost" size="sm">
          Account
        </ButtonLink>
      </AccountHeader>
      <main id="main" className="mx-auto w-full max-w-2xl px-5 pb-4 pt-6 sm:px-8">
        {application ? (
          <Status application={application} activationFeeCents={activationFeeCents} backFromStripe={backFromStripe} />
        ) : (
          <Welcome activationFeeCents={activationFeeCents} />
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Welcome({ activationFeeCents }: { activationFeeCents: number | null }) {
  const fee = activationFeeCents === null ? "A one-time fee" : `A one-time ${formatUsd(activationFeeCents)}`;
  return (
    <>
      <h1 className="text-[34px] leading-tight tracking-[-0.03em]">Sell on {SITE_NAME}</h1>
      <p className="mt-2.5 text-[17px] leading-relaxed text-muted">
        Reach hungry customers nearby. Applying takes a few minutes, and we review every restaurant before it goes live.
      </p>
      <Card className="mt-8 p-6 sm:p-8">
        <ol className="grid gap-6">
          <Step icon={ClipboardList} title="Tell us about your restaurant">
            Its name, cuisine, address and who we should talk to.
          </Step>
          <Step icon={CreditCard} title="Pay the activation fee">
            {fee}, shown before you pay. If we decline your application, we refund it in full.
          </Step>
          <Step icon={Store} title="Open your restaurant panel">
            Once approved, add your menu, prices and hours, and follow every order and courier live.
          </Step>
        </ol>
        <ButtonLink href="/restaurant/apply" className="mt-8 w-full sm:w-auto">
          Start your application
        </ButtonLink>
      </Card>
    </>
  );
}

function Step({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-tint-primary text-primary">
        <Icon className="size-5" strokeWidth={2.25} />
      </span>
      <div>
        <p className="text-[16px] font-bold">{title}</p>
        <p className="mt-0.5 text-[15px] leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}

const CURRENT_STEP: Record<Application["state"], number> = {
  awaiting_payment: 1,
  in_review: 2,
  approved: STEPS.length,
  declined: 2,
};

function Status({
  application,
  activationFeeCents,
  backFromStripe,
}: {
  application: Application;
  activationFeeCents: number | null;
  backFromStripe: boolean;
}) {
  const a = application;
  return (
    <>
      <h1 className="text-[34px] leading-tight tracking-[-0.03em]">{a.restaurantName}</h1>
      <p className="mt-1.5 text-[15px] text-muted">
        {a.cuisine} · {a.address.city}, {a.address.state}
      </p>
      {a.state === "declined" ? null : (
        <div className="mt-7">
          <ProgressSteps steps={STEPS} current={CURRENT_STEP[a.state]} label="Your application" />
        </div>
      )}
      <Card className="mt-6 p-6 sm:p-8">
        {a.state === "awaiting_payment" ? (
          <AwaitingPayment application={a} activationFeeCents={activationFeeCents} backFromStripe={backFromStripe} />
        ) : null}
        {a.state === "in_review" ? (
          <Outcome icon={Hourglass} title="We're reviewing your application">
            {backFromStripe ? <Notice tone="success" className="mb-4">Payment received. Thank you!</Notice> : null}
            <p>
              Your {a.feeCents === null ? "" : `${formatUsd(a.feeCents)} `}activation fee was paid
              {a.paidAt ? ` on ${formatWhen(a.paidAt, a.timeZone)}` : ""}. Our team checks every restaurant before it
              goes live. The decision will appear on this page.
            </p>
          </Outcome>
        ) : null}
        {a.state === "approved" ? (
          <Outcome icon={BadgeCheck} title="Your restaurant is approved">
            <p>
              Approved{a.decidedAt ? ` on ${formatWhen(a.decidedAt, a.timeZone)}` : ""}. Next, set up your menu, prices
              and opening hours in your restaurant panel.
            </p>
          </Outcome>
        ) : null}
        {a.state === "declined" ? <Declined application={a} /> : null}
      </Card>
      <Details application={a} />
    </>
  );
}

function AwaitingPayment({
  application,
  activationFeeCents,
  backFromStripe,
}: {
  application: Application;
  activationFeeCents: number | null;
  backFromStripe: boolean;
}) {
  // The fee shown on an open checkout page wins over a later price change.
  const fee = application.feeCents ?? activationFeeCents;
  return (
    <Outcome icon={CreditCard} title="Pay the activation fee">
      {backFromStripe ? (
        <Notice tone="info" className="mb-4">
          Stripe hasn&apos;t confirmed a payment yet. If you paid, refresh this page in a moment.
        </Notice>
      ) : null}
      <p>
        {fee === null ? "A one-time activation fee" : `A one-time fee of ${formatUsd(fee)}`} opens your restaurant
        panel once we approve your application. If we decline it, we refund the fee in full (
        <Link href="/legal/terms#partners" className="font-bold text-primary hover:underline">
          partner terms
        </Link>
        ).
      </p>
      <div className="mt-6">
        {fee === null ? (
          <Notice tone="info">
            Card payments aren&apos;t available yet. Your application is saved; come back here to pay once they are.
          </Notice>
        ) : (
          <PayForm amount={formatUsd(fee)} />
        )}
      </div>
      <p className="mt-4 text-[13px] text-muted">Payments are handled by Stripe. We never see your card number.</p>
    </Outcome>
  );
}

function Declined({ application: a }: { application: Application }) {
  const fee = a.feeCents === null ? "activation fee" : `${formatUsd(a.feeCents)} activation fee`;
  return (
    <Outcome icon={CircleX} title="We couldn't approve this application" tone="danger">
      {a.declineReason ? (
        <blockquote className="rounded-md bg-background px-4 py-3 text-[15px] text-foreground">{a.declineReason}</blockquote>
      ) : null}
      {a.refundStatus === "succeeded" ? (
        <p className="mt-4">Your {fee} has been refunded to your card. It can take 5 to 10 business days to appear.</p>
      ) : null}
      {a.refundStatus === "pending" ? <p className="mt-4">We&apos;re refunding your {fee} to your card.</p> : null}
      {a.refundStatus === "failed" ? (
        <p className="mt-4">We couldn&apos;t refund your {fee} automatically. Our team will contact you to return it.</p>
      ) : null}
      <ButtonLink href="/restaurant/apply" kind="secondary" className="mt-6 w-full sm:w-auto">
        Apply again
      </ButtonLink>
    </Outcome>
  );
}

function Outcome({
  icon: Icon,
  title,
  tone = "primary",
  children,
}: {
  icon: LucideIcon;
  title: string;
  tone?: "primary" | "danger";
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="outcome-title">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={`grid size-11 shrink-0 place-items-center rounded-[14px] ${tone === "danger" ? "bg-background text-danger" : "bg-tint-primary text-primary"}`}
        >
          <Icon className="size-5" strokeWidth={2.25} />
        </span>
        <h2 id="outcome-title" className="text-[22px] leading-tight tracking-[-0.02em]">
          {title}
        </h2>
      </div>
      <div className="mt-4 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

function Details({ application: a }: { application: Application }) {
  const zone = US_TIME_ZONES.find(([z]) => z === a.timeZone)?.[1] ?? a.timeZone;
  const rows: [string, string][] = [
    ["Business", a.legalName],
    ["Contact", `${a.contactName}, ${formatPhone(a.phone)}`],
    [
      "Address",
      [a.address.line1, a.address.line2, `${a.address.city}, ${stateName(a.address.state)} ${a.address.postalCode}`]
        .filter(Boolean)
        .join(", "),
    ],
    ["Time zone", zone],
    ["Applied", formatWhen(a.createdAt, a.timeZone)],
  ];
  return (
    <section className="mt-8">
      <h2 className="mb-2.5 px-1 font-sans text-[13px] font-bold text-muted">Your application</h2>
      <Card>
        <dl className="divide-y divide-border/20">
          {rows.map(([term, value]) => (
            <div key={term} className="grid gap-0.5 px-5 py-3.5 sm:grid-cols-[140px_1fr] sm:gap-4">
              <dt className="text-[14px] font-bold">{term}</dt>
              <dd className="text-[15px] text-muted">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  );
}
