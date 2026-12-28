import type { Metadata } from "next";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm, Notice } from "@/components/ui/form";
import { confirmLink } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Confirm", referrer: "no-referrer" };

/** Needs a click, so email scanners that open links cannot use up the token. */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { type, token_hash } = await searchParams;
  if (!token_hash || (type !== "invite" && type !== "recovery")) {
    return <AuthCard title="This link isn't valid"><Notice tone="error">Ask your administrator for a new link.</Notice></AuthCard>;
  }
  return (
    <AuthCard title={type === "invite" ? "Welcome to the Workforce Portal" : "Choose a new password"}>
      <p className="mb-5 text-muted-foreground">Continue to choose your password.</p>
      <ActionForm action={confirmLink} submit="Continue" hidden={{ type, token_hash }} />
    </AuthCard>
  );
}
