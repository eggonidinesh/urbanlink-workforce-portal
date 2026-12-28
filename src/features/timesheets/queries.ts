import "server-only";
import { run } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import type { EntryRow, Step, Timesheet } from "@/lib/types";

/** Null when it doesn't exist or the person may not see it. The two look the same on purpose. */
export async function getTimesheet(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await createClient();
  const sheet = await run<Timesheet | null>(db.from("timesheet_list").select("*").eq("id", id).maybeSingle());
  if (!sheet) return null;
  const [entries, steps] = await Promise.all([
    run<EntryRow[]>(db.from("entry_list").select("*").eq("timesheet_id", id).order("work_date").order("position")),
    run<Step[]>(db.from("approvals").select("*").eq("timesheet_id", id).order("id")),
  ]);
  return { sheet, entries, steps };
}
