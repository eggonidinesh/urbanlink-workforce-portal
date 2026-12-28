import { timingSafeEqual } from "node:crypto";
import { sendPendingEmails } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

/** Called once a day by Vercel Cron, which sends CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Not allowed", { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("run_reminders");
  if (error) {
    console.error("Reminders failed", error.message);
    return new Response("Failed", { status: 500 });
  }
  return Response.json({ reminders: data, emails: await sendPendingEmails() });
}
