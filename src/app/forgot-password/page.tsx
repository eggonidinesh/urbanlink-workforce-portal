import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm, TextField } from "@/components/ui/form";
import { requestReset } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password">
      <ActionForm action={requestReset} submit="Send reset link">
        <TextField label="Work email" name="email" type="email" autoComplete="username" required />
      </ActionForm>
      <p className="mt-6 text-sm"><Link href="/login" className="text-link hover:underline">Back to sign in</Link></p>
    </AuthCard>
  );
}
