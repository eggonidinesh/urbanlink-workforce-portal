"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { act, type ActionResult } from "@/lib/action";
import { UserError } from "@/lib/auth";
import { appUrl, emailConfigured, sendEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Only addresses inside this app, never another site. */
const safePath = (value: FormDataEntryValue | null) => {
  const path = String(value ?? "");
  return /^\/(?![/\\])/.test(path) ? path : "/dashboard";
};

export async function signIn(form: FormData): Promise<ActionResult> {
  return act(async () => {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      throw new UserError(
        error.status === 429 ? "Too many attempts. Wait a few minutes and try again."
        : error.status === 400 ? "The email or password is incorrect."
        : "Sign-in is not available right now. Try again shortly.",
      );
    }
    redirect(safePath(form.get("next")));
  });
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

/** Always gives the same answer, so nobody can test which emails have accounts. */
export async function requestReset(form: FormData): Promise<ActionResult> {
  return act(async () => {
    if (!emailConfigured) {
      throw new UserError("Email isn't set up yet. Ask your administrator for a new sign-in link.");
    }
    const email = z.email("Enter a valid email address.").parse(String(form.get("email") ?? "").trim());
    const admin = createAdminClient();
    const { data: allowed } = await admin.rpc("claim_password_reset", { p_email: email });
    if (allowed) {
      const { data } = await admin.auth.admin.generateLink({ type: "recovery", email });
      const token = data?.properties?.hashed_token;
      if (token) {
        await sendEmail(email, "Reset your password", "Use this link to choose a new password. It works once and expires soon.",
          `${appUrl()}/auth/confirm?type=recovery&token_hash=${token}`, "Choose a new password");
      }
    }
    return { message: "If that email has an account, a reset link is on its way." };
  });
}

export async function confirmLink(form: FormData): Promise<ActionResult> {
  return act(async () => {
    const type = String(form.get("type"));
    if (type !== "invite" && type !== "recovery") throw new UserError("This link is not valid.");
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: String(form.get("token_hash") ?? "") });
    if (error) throw new UserError("This link has expired or was already used. Ask your administrator for a new one.");
    redirect("/update-password");
  });
}

export async function updatePassword(form: FormData): Promise<ActionResult> {
  return act(async () => {
    const password = String(form.get("password") ?? "");
    if (password.length < 12) throw new UserError("Use at least 12 characters.");
    if (password !== form.get("confirm")) throw new UserError("The two passwords don't match.");
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new UserError(error.message);
    redirect("/dashboard");
  });
}
