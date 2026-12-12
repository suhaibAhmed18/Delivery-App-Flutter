import {
  BellRing,
  Bike,
  ChefHat,
  Clock3,
  CreditCard,
  MapPinned,
  PauseCircle,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
  UtensilsCrossed,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} for restaurants` },
  description: `Bring your restaurant to ${SITE_NAME}: manage your menu, take orders and follow every courier from one panel.`,
  // Restaurants should find this page in search. The root layout keeps
  // sign-in and private pages out of search results.
  robots: { index: true, follow: true },
};

const STEPS = [
  { icon: UserRoundPlus, title: "Create your account", body: "An email and a password. We send a code to confirm the email is yours." },
  { icon: UtensilsCrossed, title: "Tell us about your restaurant", body: "Name, address, phone and cuisine, so we can check where you deliver." },
  { icon: CreditCard, title: "Pay the activation fee", body: "One fee, shown in full before you pay. Card payments go through Stripe." },
  { icon: ShieldCheck, title: "We review and switch you on", body: "Our team checks every restaurant before it goes live, then opens your panel." },
];

const FEATURES = [
  { icon: ChefHat, title: "Menu and prices", body: "Categories, dishes, photos, options and prices. Changes reach customers at once." },
  { icon: BellRing, title: "Orders that ring", body: "New orders sound until someone accepts them. Accept, set a prep time, mark ready." },
  { icon: MapPinned, title: "Follow every courier", body: "See who is coming for each order and where they are on the map." },
  { icon: PauseCircle, title: "Pause when it's busy", body: "Stop new orders for a while, or mark a dish sold out, in one tap." },
  { icon: Clock3, title: "Hours and prep times", body: "Set opening hours for each day and how long your kitchen usually needs." },
  { icon: Sparkles, title: "Built for the rush", body: "Clear, large controls that work on a counter tablet, light or dark." },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <section className="grid items-center gap-12 pb-20 pt-8 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-tint-primary px-3 py-1 text-[13px] font-bold text-primary">
              <Bike aria-hidden className="size-4" strokeWidth={2.25} />
              For restaurants
            </p>
            <h1 className="mt-5 text-[44px] leading-[1.02] tracking-[-0.035em] sm:text-[60px]">
              Your kitchen, delivered across town.
            </h1>
            <p className="mt-5 max-w-xl text-[18px] leading-relaxed text-muted">
              Put your menu in front of nearby customers. Take orders, set prep times and follow each courier from one
              calm panel.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/sign-up">Partner with us</ButtonLink>
              <ButtonLink href="/sign-in" kind="secondary">
                Sign in to your panel
              </ButtonLink>
            </div>
          </div>
          <OrderPreview />
        </section>

        <section aria-labelledby="how" className="pb-20">
          <h2 id="how" className="text-[32px] tracking-[-0.025em]">
            How it works
          </h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title}>
                <Card className="h-full p-6">
                  <div className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-md bg-tint-primary text-primary">
                      <Icon aria-hidden className="size-5" strokeWidth={2.25} />
                    </span>
                    <span aria-hidden className="tabular font-display text-[28px] font-extrabold text-border/50">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 text-[19px] tracking-[-0.015em]">
                    <span className="sr-only">Step {i + 1}: </span>
                    {title}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="panel" className="pb-20">
          <h2 id="panel" className="text-[32px] tracking-[-0.025em]">
            Everything in your restaurant panel
          </h2>
          <ul className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface text-primary shadow-card">
                  <Icon aria-hidden className="size-5" strokeWidth={2.25} />
                </span>
                <div>
                  <h3 className="text-[17px] tracking-[-0.01em]">{title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="start">
          <div className="relative overflow-hidden rounded-sheet bg-linear-to-br from-[#27805A] to-[#163F2B] px-7 py-12 text-white sm:px-12">
            <div aria-hidden className="absolute -right-16 -top-20 size-72 rounded-full bg-[#F2C230]/25 blur-3xl" />
            <h2 id="start" className="relative max-w-xl text-[34px] leading-tight tracking-[-0.03em]">
              Ready when your kitchen is.
            </h2>
            <p className="relative mt-3 max-w-lg text-[17px] leading-relaxed text-white/85">
              Create your account now. You can fill in your restaurant&apos;s details at your own pace.
            </p>
            <div className="relative mt-7">
              <Link
                href="/sign-up"
                className="inline-flex h-12 items-center rounded-full bg-white px-6 text-[15px] font-extrabold text-[#163F2B] transition-transform active:scale-[0.98]"
              >
                Partner with us
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** A still picture of the panel's live orders, drawn in markup. */
function OrderPreview() {
  const orders = [
    { id: "1042", items: "2 items", total: "$28.40", state: "Preparing", tone: "bg-tint-accent text-on-accent dark:text-accent" },
    { id: "1041", items: "1 item", total: "$12.90", state: "Courier arriving", tone: "bg-tint-primary text-primary" },
    { id: "1040", items: "4 items", total: "$61.15", state: "Picked up", tone: "bg-background text-muted" },
  ];
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end">
      <div className="absolute -inset-6 -z-10 rounded-[40px] bg-surface/40 blur-2xl" />
      <Card className="rotate-[-1.5deg] p-5">
        <div className="flex items-center justify-between">
          <p className="font-display text-[20px] font-bold tracking-[-0.02em]">Live orders</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-tint-primary px-2.5 py-1 text-[12px] font-bold text-primary">
            <span className="size-2 rounded-full bg-primary" />
            Taking orders
          </span>
        </div>
        <ul className="mt-4 grid gap-2.5">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 rounded-md bg-background px-4 py-3">
              <div>
                <p className="tabular text-[15px] font-extrabold">#{o.id}</p>
                <p className="tabular text-[13px] text-muted">
                  {o.items} · {o.total}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${o.tone}`}>{o.state}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-md bg-background p-4">
          <div className="flex items-center justify-between text-[13px] font-bold">
            <span className="flex items-center gap-2">
              <Bike className="size-4 text-primary" strokeWidth={2.25} />
              Courier for #1041
            </span>
            <span className="tabular text-muted">4 min away</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border/20">
            <div className="h-full w-[72%] rounded-full bg-primary" />
          </div>
        </div>
      </Card>
    </div>
  );
}
