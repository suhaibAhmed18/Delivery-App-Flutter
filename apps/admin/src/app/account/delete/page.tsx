import { CircleCheck, Trash2 } from "lucide-react";
import type { Metadata } from "next";

import { AccountHeader } from "@/components/account-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SITE_NAME } from "@/lib/site";
import { getSignedIn } from "@/lib/session";

import { DeleteForm } from "./delete-form";

export const metadata: Metadata = {
  title: "Delete your account",
  description: `How to delete your ${SITE_NAME} account and what happens to your data.`,
  // App stores link here, so people must be able to find it.
  robots: { index: true, follow: true },
};

export default async function DeleteAccountPage({ searchParams }: PageProps<"/account/delete">) {
  const signedIn = await getSignedIn();
  const done = (await searchParams).done === "1" && !signedIn;
  return (
    <>
      {signedIn ? <AccountHeader /> : <SiteHeader />}
      <main id="main" className="mx-auto w-full max-w-xl px-5 pt-6 sm:px-8">
        <Card className="p-7 sm:p-9">
          {done ? (
            <>
              <CircleCheck aria-hidden className="size-9 text-success" strokeWidth={2} />
              <h1 className="mt-4 text-[30px] tracking-[-0.03em]">Your account is deleted</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                Your sign-in, profile, saved addresses and devices are gone. Thank you for using {SITE_NAME}.
              </p>
              <ButtonLink href="/" kind="secondary" className="mt-7">
                Back to the home page
              </ButtonLink>
            </>
          ) : (
            <>
              <Trash2 aria-hidden className="size-9 text-danger" strokeWidth={2} />
              <h1 className="mt-4 text-[30px] tracking-[-0.03em]">Delete your account</h1>
              <div className="mt-3 grid gap-3 text-[15px] leading-relaxed text-muted">
                <p>
                  Deleting your account removes your sign-in, profile, saved addresses and the devices that get your
                  notifications. It can&apos;t be undone.
                </p>
                <p>
                  We keep past orders for tax and payment records, without your name or full address. You can&apos;t
                  delete your account while an order is on its way.
                </p>
                <p>
                  In the app, you can also go to <strong className="text-foreground">Account → Delete account</strong>.
                </p>
              </div>
              <div className="mt-7">
                {signedIn ? (
                  <DeleteForm />
                ) : (
                  <ButtonLink href="/sign-in?next=/account/delete" className="w-full">
                    Sign in to delete your account
                  </ButtonLink>
                )}
              </div>
            </>
          )}
        </Card>
      </main>
      <SiteFooter />
    </>
  );
}
