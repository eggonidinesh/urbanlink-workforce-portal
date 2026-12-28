import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { isConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Connect the database" };
export const dynamic = "force-dynamic";

/** Shown until the Supabase keys are in the environment. */
export default function ConnectPage() {
  if (isConfigured) redirect("/login");
  return (
    <AuthCard title="Connect the database">
      <p className="text-muted-foreground">
        The app is running, but it has no database yet. Follow &quot;Set up Supabase&quot; in README.md, add the keys to{" "}
        <code className="font-mono text-sm">.env.local</code>, then restart the app.
      </p>
    </AuthCard>
  );
}
