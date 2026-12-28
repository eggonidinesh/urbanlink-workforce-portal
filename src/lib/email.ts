import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
/** APP_URL if set, else the address Vercel gave the live site, else this computer. */
export const appUrl = () => {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
};

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendEmail(to: string, subject: string, body: string, link: string, action: string): Promise<boolean> {
  if (!emailConfigured) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      text: `${body}\n\n${action}: ${link}`,
      html: `<p>${escape(body)}</p><p><a href="${escape(link)}">${escape(action)}</a></p>`,
    }),
  }).catch(() => null);
  if (!response?.ok) console.error("Email was not sent", response?.status);
  return Boolean(response?.ok);
}

/** Sends notification emails that are waiting. Does nothing without an email provider. */
export async function sendPendingEmails(): Promise<number> {
  if (!emailConfigured || !process.env.SUPABASE_SECRET_KEY) return 0;
  const admin = createAdminClient();
  const { data } = await admin.rpc("claim_emails");
  let sent = 0;
  for (const n of (data ?? []) as { id: string; email: string; title: string; body: string; link: string }[]) {
    const ok = await sendEmail(n.email, n.title, n.body || n.title, appUrl() + n.link, "Open in the Workforce Portal");
    await admin.rpc("finish_email", { p_id: n.id, p_ok: ok });
    if (ok) sent++;
  }
  return sent;
}
