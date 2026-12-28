"use server";

import { z } from "zod";
import { act, type ActionResult } from "@/lib/action";
import { assertMe, UserError } from "@/lib/auth";
import { run } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

export async function markExported(from: string, to: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe("reports.export");
    const db = await createClient();
    const n = await run<number>(db.rpc("mark_exported", { p_from: z.iso.date().parse(from), p_to: z.iso.date().parse(to) }));
    if (!n) throw new UserError("There are no newly approved timesheets in this range.");
  });
}
