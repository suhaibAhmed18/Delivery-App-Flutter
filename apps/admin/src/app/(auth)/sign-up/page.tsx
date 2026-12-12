import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth-shell";
import { getSignedIn } from "@/lib/session";

import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage() {
  if (await getSignedIn()) redirect("/home");
  return (
    <AuthCard
      title="Create your account"
      lead="Start with an email and a password. We'll send a code to confirm the email is yours."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/sign-in" className="rounded-xs font-bold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
