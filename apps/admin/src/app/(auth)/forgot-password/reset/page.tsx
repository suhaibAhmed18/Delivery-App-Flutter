import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth-shell";
import { readPendingEmail } from "@/lib/pending-email";

import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPage() {
  const email = await readPendingEmail();
  if (!email) redirect("/forgot-password");
  return (
    <AuthCard
      title="Set a new password"
      lead={
        <>
          If <strong className="font-bold text-foreground">{email}</strong> has an account, we sent it a 6-digit code.
        </>
      }
      footer={
        <Link href="/forgot-password" className="rounded-xs font-bold text-primary hover:underline">
          Use a different email
        </Link>
      }
    >
      <ResetForm />
    </AuthCard>
  );
}
