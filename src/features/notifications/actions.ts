"use server";

import { redirect } from "next/navigation";
import { act, id, type ActionResult } from "@/lib/action";
import { assertMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

export async function markAllRead(): Promise<ActionResult> {
  return act(async () => {
    const me = await assertMe();
    const db = await createClient();
    await run(db.from("notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", me.user_id).is("read_at", null));
  });
}

export async function openNotification(notificationId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe();
    const db = await createClient();
    const n = await run<{ link: string }>(db.from("notifications").select("link").eq("id", id.parse(notificationId)).single());
    await run(db.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notificationId));
    redirect(n.link);
  });
}
