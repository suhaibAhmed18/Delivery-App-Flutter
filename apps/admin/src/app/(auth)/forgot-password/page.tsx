import type { Metadata } from "next";
import Link from "next/link";

import { AuthCard } from "@/components/auth-shell";

import { RequestForm } from "./request-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      lead="Enter your account's email. We'll send a code to set a new password."
      footer={
        <Link href="/sign-in" className="rounded-xs font-bold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <RequestForm />
    </AuthCard>
  );
}
