import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth-shell";
import { readPendingEmail } from "@/lib/pending-email";

import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function ConfirmPage({ searchParams }: PageProps<"/sign-up/confirm">) {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-up");
  const resent = (await searchParams).resent === "1";
  return (
    <AuthCard
      title="Check your email"
      lead={
        <>
          We sent a 6-digit code to <strong className="font-bold text-foreground">{email}</strong>. It expires in 10
          minutes.
        </>
      }
      footer={
        <>
          Wrong email?{" "}
          <Link href="/sign-up" className="rounded-xs font-bold text-primary hover:underline">
            Start again
          </Link>
        </>
      }
    >
      <ConfirmForm resent={resent} />
    </AuthCard>
  );
}
