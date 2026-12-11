import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth-shell";
import { safeNext } from "@/lib/safe-next";
import { getSignedIn } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next);
  if (await getSignedIn()) redirect(next ?? "/home");
  return (
    <AuthCard
      title="Welcome back"
      lead="Sign in to your restaurant panel or your account."
      footer={
        <>
          New to us?{" "}
          <Link href="/sign-up" className="rounded-xs font-bold text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm next={next} />
    </AuthCard>
  );
}
