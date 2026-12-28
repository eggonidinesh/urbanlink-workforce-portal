"use server";

import { after } from "next/server";
import { z } from "zod";
import { act, id, type ActionResult } from "@/lib/action";
import { assertMe, UserError } from "@/lib/auth";
import { addDays, daysBetween, isDate } from "@/lib/dates";
import { run } from "@/lib/db";
import { sendPendingEmails } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import type { Entry } from "@/lib/timesheet";
import type { EntryRow } from "@/lib/types";

const time = z.string().regex(/^(\d{2}:\d{2})?$/, "Enter times as hours and minutes.");
const entries = z.array(z.object({
  work_date: z.iso.date(),
  project_id: z.uuid("Choose a project for every entry."),
  work_type_id: z.uuid("Choose a work type for every entry."),
  description: z.string().max(1000, "A task description is too long."),
  start_time: time, end_time: time,
  break_minutes: z.number().int("Enter the break in whole minutes.").min(0).max(1439),
  hours: z.number().min(0, "Hours can't be negative.").max(24, "An entry can't be longer than 24 hours."),
  billable: z.boolean(),
  comments: z.string().max(1000, "A comment is too long."),
})).max(200, "A timesheet can hold up to 200 entries.");

export async function saveTimesheet(date: string, list: Entry[], submit: boolean): Promise<ActionResult<{ id: string }>> {
  return act(async () => {
    await assertMe("timesheets.own");
    const db = await createClient();
    const timesheetId = await run<string>(db.rpc("save_timesheet", { p_date: z.iso.date().parse(date), p_entries: entries.parse(list) }));
    if (submit) {
      await run(db.rpc("submit_timesheet", { p_id: timesheetId }));
      after(sendPendingEmails);
    }
    return { message: submit ? "Timesheet submitted." : "Draft saved.", data: { id: timesheetId } };
  });
}

/** The entries of the previous timesheet, moved to the same weekdays of this period. */
export async function copyPrevious(from: string, to: string): Promise<ActionResult<Entry[]>> {
  return act(async () => {
    const me = await assertMe("timesheets.own");
    if (!isDate(from) || !isDate(to) || !me.employee_id) throw new UserError("Nothing to copy.");
    const db = await createClient();
    const previous = await run<{ id: string; period_start: string } | null>(
      db.from("timesheets").select("id, period_start").eq("employee_id", me.employee_id).lt("period_end", from).gt("total_hours", 0)
        .order("period_start", { ascending: false }).limit(1).maybeSingle(),
    );
    if (!previous) throw new UserError("There is no earlier timesheet to copy.");
    const rows = await run<EntryRow[]>(db.from("entry_list").select("*").eq("timesheet_id", previous.id).order("work_date").order("position"));
    // A whole number of weeks keeps Monday's work on a Monday.
    const shift = Math.ceil(daysBetween(previous.period_start, from) / 7) * 7;
    const data = rows.map((r) => ({
      work_date: addDays(r.work_date, shift), project_id: r.project_id, work_type_id: r.work_type_id, description: r.description,
      start_time: r.start_time ?? "", end_time: r.end_time ?? "", break_minutes: r.break_minutes, hours: Number(r.hours), billable: r.billable, comments: "",
    })).filter((e) => e.work_date >= from && e.work_date <= to);
    if (!data.length) throw new UserError("The previous timesheet has no days that match this period.");
    return { data };
  });
}

export async function startReview(timesheetId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe();
    const db = await createClient();
    await run(db.rpc("start_review", { p_id: id.parse(timesheetId) }));
  });
}

export async function decide(ids: string[], decision: string, comment: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe();
    const db = await createClient();
    const n = await run<number>(db.rpc("decide_timesheets", {
      p_ids: z.array(id).min(1, "Choose at least one timesheet.").max(500).parse(ids),
      p_decision: z.enum(["approved", "rejected", "correction_requested"]).parse(decision),
      p_comment: comment.trim().slice(0, 1000) || null,
    }));
    after(sendPendingEmails);
    const done = { approved: "approved", rejected: "rejected", correction_requested: "sent back for correction" }[decision];
    return { message: `${n} ${n === 1 ? "timesheet" : "timesheets"} ${done}.` };
  });
}

export async function reopen(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("timesheets.reopen");
    const db = await createClient();
    await run(db.rpc("reopen_timesheet", { p_id: id.parse(form.get("id")), p_reason: String(form.get("reason") ?? "") }));
    after(sendPendingEmails);
    return { message: "Timesheet reopened. The employee can now correct it." };
  });
}
