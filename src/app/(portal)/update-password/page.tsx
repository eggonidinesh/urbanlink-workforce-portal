import type { Metadata } from "next";
import { ActionForm, TextField } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { updatePassword } from "@/features/auth/actions";
import { requireMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a password" };

export default async function UpdatePasswordPage() {
  const me = await requireMe();
  return (
    <div className="max-w-sm">
      <PageHeader title="Choose a password" description="Use at least 12 characters." />
      <ActionForm action={updatePassword} submit="Save password">
        <input type="hidden" name="username" autoComplete="username" value={me.email} readOnly />
        <TextField label="New password" name="password" type="password" autoComplete="new-password" minLength={12} required />
        <TextField label="Repeat new password" name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      </ActionForm>
    </div>
  );
}
