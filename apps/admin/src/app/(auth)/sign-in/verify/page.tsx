import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { signOut } from "@/app/actions/sign-out";
import { AuthCard } from "@/components/auth-shell";
import { safeNext } from "@/lib/safe-next";
import { secondFactorPending } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Two-step verification" };

export default async function VerifyPage({ searchParams }: PageProps<"/sign-in/verify">) {
  const next = safeNext((await searchParams).next);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/sign-in");
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) redirect("/sign-in");
  const pending = await secondFactorPending(supabase, token);
  // The error page offers a retry; never show the next page unverified.
  if (pending === null) throw new Error("Could not check the second factor");
  if (!pending) redirect(next ?? "/home");

  return (
    <AuthCard
      title="Two-step verification"
      lead="Open your authenticator app and enter the 6-digit code for this account."
      footer={
        <form action={signOut}>
          <button type="submit" className="rounded-xs font-bold text-primary hover:underline">
            Use a different account
          </button>
        </form>
      }
    >
      <VerifyForm next={next} />
    </AuthCard>
  );
}
