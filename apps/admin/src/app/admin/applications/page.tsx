import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";

import { AccountHeader } from "@/components/account-header";
import { SiteFooter } from "@/components/site-footer";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { ServiceError, callService } from "@/lib/api";
import {
  type Application,
  type ApplicationState,
  formatPhone,
  formatUsd,
  formatWhen,
  stateName,
} from "@/lib/onboarding";
import { requireViewer } from "@/lib/session";

import { RetryRefund, ReviewActions } from "./review-actions";

const TABS: readonly (readonly [ApplicationState, string])[] = [
  ["in_review", "In review"],
  ["awaiting_payment", "Awaiting payment"],
  ["approved", "Approved"],
  ["declined", "Declined"],
];

const EMPTY: Record<ApplicationState, string> = {
  in_review: "No applications are waiting for review.",
  awaiting_payment: "No applications are waiting for payment.",
  approved: "No applications have been approved yet.",
  declined: "No applications have been declined.",
};

/**
 * One list call per request, shared by the title and the page. Null when the
 * caller holds admin but hasn't used a second factor; "forbidden" when the
 * caller isn't staff.
 */
const load = cache(async (state: ApplicationState): Promise<Application[] | null | "forbidden"> => {
  const viewer = await requireViewer("/admin/applications");
  try {
    const { applications } = await callService<{ applications: Application[] }>(
      `/v1/admin/applications?state=${state}`,
      { token: viewer.token },
    );
    return applications;
  } catch (error) {
    if (error instanceof ServiceError && error.code === "forbidden") return "forbidden";
    if (error instanceof ServiceError && error.code === "mfa_required") return null;
    throw error;
  }
});

function stateOf(asked: string | string[] | undefined): ApplicationState {
  return TABS.find(([s]) => s === asked)?.[0] ?? "in_review";
}

// The page doesn't exist for anyone but staff, so its tab doesn't name it either.
export async function generateMetadata({ searchParams }: PageProps<"/admin/applications">): Promise<Metadata> {
  const result = await load(stateOf((await searchParams).state));
  return { title: result === "forbidden" ? "Page not found" : "Restaurant applications" };
}

export default async function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  const state = stateOf((await searchParams).state);
  const applications = await load(state);
  // Not staff: the page doesn't exist for them.
  if (applications === "forbidden") notFound();

  return (
    <>
      <AccountHeader>
        <ButtonLink href="/account" kind="ghost" size="sm">
          Account
        </ButtonLink>
      </AccountHeader>
      <main id="main" className="mx-auto w-full max-w-4xl px-5 pb-4 pt-6 sm:px-8">
        <h1 className="text-[34px] leading-tight tracking-[-0.03em]">Restaurant applications</h1>
        {applications === null ? (
          <SecondFactorNeeded />
        ) : (
          <>
            <nav aria-label="Application state" className="mt-6 flex gap-1.5 overflow-x-auto pb-1">
              {TABS.map(([s, label]) => (
                <Link
                  key={s}
                  href={`/admin/applications?state=${s}`}
                  aria-current={s === state ? "page" : undefined}
                  className={cn(
                    "shrink-0 rounded-full px-4 py-2 text-[14px] font-bold transition-colors",
                    s === state ? "bg-primary text-on-primary" : "bg-surface text-foreground shadow-card hover:bg-surface-raised",
                  )}
                >
                  {label}
                </Link>
              ))}
            </nav>
            {applications.length === 0 ? (
              <Card className="mt-6 px-6 py-10 text-center text-[15px] text-muted">{EMPTY[state]}</Card>
            ) : (
              <ul className="mt-6 grid gap-5" aria-label={TABS.find(([s]) => s === state)?.[1]}>
                {applications.map((a) => (
                  <li key={a.merchantId}>
                    <ApplicationCard application={a} />
                  </li>
                ))}
              </ul>
            )}
            {applications.length === 200 ? (
              <p className="mt-4 text-[13px] text-muted">Showing the 200 most recent.</p>
            ) : null}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function SecondFactorNeeded() {
  return (
    <Card className="mt-6 flex gap-4 p-6 sm:p-8">
      <ShieldAlert aria-hidden className="size-6 shrink-0 text-warning" strokeWidth={2.25} />
      <div>
        <h2 className="text-[19px] leading-tight">An authenticator app is needed</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Operations pages open only after a second sign-in step. Add an authenticator app to this account, then sign
          in again.
        </p>
      </div>
    </Card>
  );
}

const REFUND: Record<NonNullable<Application["refundStatus"]>, string> = {
  pending: "Refund in progress",
  succeeded: "Refunded",
  failed: "Refund failed at Stripe; return the fee by hand",
};

function ApplicationCard({ application: a }: { application: Application }) {
  const z = a.timeZone;
  const rows: [string, ReactNode][] = [
    ["Business", a.legalName],
    [
      "Contact",
      <>
        {a.contactName},{" "}
        <a href={`tel:${a.phone}`} className="font-bold text-primary hover:underline">
          {formatPhone(a.phone)}
        </a>
      </>,
    ],
    [
      "Address",
      [a.address.line1, a.address.line2, `${a.address.city}, ${stateName(a.address.state)} ${a.address.postalCode}`]
        .filter(Boolean)
        .join(", "),
    ],
    ["Applied", formatWhen(a.createdAt, z)],
  ];
  if (a.paidAt) rows.push(["Paid", `${a.feeCents === null ? "" : `${formatUsd(a.feeCents)}, `}${formatWhen(a.paidAt, z)}`]);
  if (a.decidedAt) rows.push([a.state === "approved" ? "Approved" : "Declined", formatWhen(a.decidedAt, z)]);
  if (a.declineReason) rows.push(["Reason", a.declineReason]);
  if (a.refundStatus) rows.push(["Refund", REFUND[a.refundStatus]]);

  return (
    <Card className="p-6">
      <article aria-labelledby={`app-${a.merchantId}`}>
        <h2 id={`app-${a.merchantId}`} className="text-[22px] leading-tight tracking-[-0.02em]">
          {a.restaurantName}
        </h2>
        <p className="mt-1 text-[14px] text-muted">
          {a.cuisine} · {a.address.city}, {a.address.state}
        </p>
        <dl className="mt-4 grid gap-x-4 gap-y-2 sm:grid-cols-[120px_1fr]">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-[14px] font-bold">{term}</dt>
              <dd className="mb-1.5 text-[15px] text-muted sm:mb-0">{value}</dd>
            </div>
          ))}
        </dl>
        {a.state === "in_review" || a.state === "awaiting_payment" ? (
          <div className="mt-5 border-t border-border/20 pt-5">
            <ReviewActions merchantId={a.merchantId} name={a.restaurantName} paid={a.state === "in_review"} />
          </div>
        ) : null}
        {a.state === "declined" && a.refundStatus === "pending" ? (
          <div className="mt-5 border-t border-border/20 pt-5">
            <RetryRefund merchantId={a.merchantId} name={a.restaurantName} />
          </div>
        ) : null}
      </article>
    </Card>
  );
}
