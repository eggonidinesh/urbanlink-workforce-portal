import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm, Notice, TextField } from "@/components/ui/form";
import { signIn } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { next, reason } = await searchParams;
  return (
    <AuthCard title="Sign in to Workforce Portal">
      {reason === "inactive" && (
        <div className="mb-4"><Notice tone="error">This account is switched off or not set up yet. Contact your administrator.</Notice></div>
      )}
      <ActionForm action={signIn} submit="Sign in" hidden={{ next: next ?? "" }}>
        <TextField label="Work email" name="email" type="email" autoComplete="username" required />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <p className="mt-6 text-sm"><Link href="/forgot-password" className="text-link hover:underline">Forgot your password?</Link></p>
    </AuthCard>
  );
}
