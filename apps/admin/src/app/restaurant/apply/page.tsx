import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccountHeader } from "@/components/account-header";
import { SiteFooter } from "@/components/site-footer";
import { Card } from "@/components/ui/card";
import { callService } from "@/lib/api";
import { type Application, formatPhone } from "@/lib/onboarding";
import { requireViewer } from "@/lib/session";

import { ApplyForm } from "./apply-form";

export const metadata: Metadata = { title: "Apply as a restaurant" };

export default async function ApplyPage() {
  const viewer = await requireViewer("/restaurant/apply");
  const { application } = await callService<{ application: Application | null }>("/v1/merchant/application", {
    token: viewer.token,
  });
  // One application at a time: an open or approved one is shown, not replaced.
  if (application && application.state !== "declined") redirect("/restaurant");

  return (
    <>
      <AccountHeader />
      <main id="main" className="mx-auto w-full max-w-2xl px-5 pb-4 pt-6 sm:px-8">
        <Link
          href="/restaurant"
          className="inline-flex items-center gap-1.5 rounded-md text-[15px] font-bold text-primary hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" strokeWidth={2.5} />
          Back
        </Link>
        <h1 className="mt-4 text-[34px] leading-tight tracking-[-0.03em]">Apply as a restaurant</h1>
        <p className="mt-2.5 text-[17px] leading-relaxed text-muted">
          {application
            ? "We've filled in your last application. Update anything that has changed, then send it again."
            : "Tell us about your restaurant. You'll pay the activation fee on the next step."}
        </p>
        <Card className="mt-8 p-6 sm:p-8">
          <ApplyForm start={application ? startFrom(application) : undefined} />
        </Card>
      </main>
      <SiteFooter />
    </>
  );
}

function startFrom(a: Application): Record<string, string> {
  return {
    restaurantName: a.restaurantName,
    cuisine: a.cuisine,
    legalName: a.legalName,
    contactName: a.contactName,
    phone: formatPhone(a.phone),
    addressLine1: a.address.line1,
    addressLine2: a.address.line2 ?? "",
    city: a.address.city,
    state: a.address.state,
    postalCode: a.address.postalCode,
    timeZone: a.timeZone,
  };
}
