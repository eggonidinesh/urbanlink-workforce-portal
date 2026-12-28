"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { act, id, optionalId, required, type ActionResult } from "@/lib/action";
import { assertMe, UserError } from "@/lib/auth";
import { run } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

const number = (label: string, min: number, max: number) =>
  z.coerce.number({ error: `${label} must be a number.` }).min(min, `${label} must be at least ${min}.`).max(max, `${label} can be at most ${max}.`);

async function updateSettings(values: Record<string, unknown>) {
  const supabase = await createClient();
  await run(supabase.from("company_settings").update(values).eq("id", true));
}

export async function saveCompany(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const days = form.getAll("working_days").map(Number);
    if (!days.length) throw new UserError("Choose at least one working day.");
    const zone = required("Time zone").parse(form.get("time_zone"));
    try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { throw new UserError("Choose a time zone from the list."); }

    const values: Record<string, unknown> = {
      company_name: required("Company name").parse(form.get("company_name")),
      time_zone: zone,
      working_days: days,
      standard_daily_hours: number("Hours per day", 1, 24).parse(form.get("standard_daily_hours")),
      standard_weekly_hours: number("Hours per week", 1, 168).parse(form.get("standard_weekly_hours")),
    };
    const logo = form.get("logo");
    if (logo instanceof File && logo.size > 0) {
      const types: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
      const extension = types[logo.type];
      if (!extension) throw new UserError("Use a PNG, JPG or WebP image for the logo.");
      if (logo.size > 1_000_000) throw new UserError("The logo must be smaller than 1 MB.");
      const path = `logo-${Date.now()}.${extension}`;
      const supabase = await createClient();
      const { error } = await supabase.storage.from("branding").upload(path, logo, { contentType: logo.type });
      if (error) throw new UserError("The logo could not be uploaded. Try again.");
      values.logo_path = path;
    }
    await updateSettings(values);
    return { message: "Company details saved." };
  });
}

export async function saveTimesheetSettings(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    await updateSettings({
      period_type: z.enum(["weekly", "biweekly", "monthly"]).parse(form.get("period_type")),
      week_start: number("Week start", 0, 6).parse(form.get("week_start")),
      period_anchor: z.iso.date("Enter a valid first biweekly period date.").parse(form.get("period_anchor")),
      deadline_days: number("Deadline", 0, 31).parse(form.get("deadline_days")),
      deadline_time: z.string().regex(/^\d{2}:\d{2}/, "Enter a deadline time.").parse(form.get("deadline_time")),
      overtime_rule: z.enum(["weekly", "daily", "none"]).parse(form.get("overtime_rule")),
      overtime_after: number("Overtime hours", 1, 168).parse(form.get("overtime_after")),
      track_billable: form.get("track_billable") === "on",
      approval_mode: z.enum(["manager", "manager_or_hr"]).parse(form.get("approval_mode")),
    });
    return { message: "Timesheet settings saved. They apply to timesheets saved from now on." };
  });
}

const NOTIFICATION_TYPES = ["deadline", "missing", "approval_request", "decision", "correction"];

export async function saveNotificationSettings(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    await updateSettings({
      notification_prefs: Object.fromEntries(
        NOTIFICATION_TYPES.map((t) => [t, { in_app: form.get(`${t}.in_app`) === "on", email: form.get(`${t}.email`) === "on" }]),
      ),
    });
    return { message: "Notification settings saved." };
  });
}

const list = z.enum(["departments", "locations", "work_types"]);

export async function addListItem(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.from(list.parse(form.get("table"))).insert({ name: required("Name").parse(form.get("name")) }));
  });
}

export async function renameListItem(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.from(list.parse(form.get("table"))).update({ name: required("Name").parse(form.get("name")) }).eq("id", id.parse(form.get("id"))));
  });
}

/** Deletes an unused item. One that records depend on is hidden from new entries instead. */
export async function removeListItem(table: string, itemId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    const name = list.parse(table);
    const { error } = await supabase.from(name).delete().eq("id", id.parse(itemId));
    if (error?.code === "23503") await run(supabase.from(name).update({ active: false }).eq("id", itemId));
    else if (error) throw new UserError("That could not be removed. Try again.");
  });
}

export async function restoreListItem(table: string, itemId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.from(list.parse(table)).update({ active: true }).eq("id", id.parse(itemId)));
  });
}

export async function addHoliday(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.from("holidays").insert({
      holiday_date: z.iso.date("Enter a valid date.").parse(form.get("holiday_date")),
      name: required("Holiday name").parse(form.get("name")),
      location_id: optionalId.parse(form.get("location_id")),
    }));
  });
}

export async function removeHoliday(holidayId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.from("holidays").delete().eq("id", id.parse(holidayId)));
  });
}

export async function savePermissions(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("permissions.manage");
    const supabase = await createClient();
    const key = (r: { role_key: string; permission_key: string }) => `${r.role_key}|${r.permission_key}`;
    const wanted = new Set(form.getAll("grant").map(String));
    const current = (await run<{ role_key: string; permission_key: string }[]>(
      supabase.from("role_permissions").select("role_key, permission_key").neq("role_key", "super_admin"),
    ));
    const have = new Set(current.map(key));
    const add = [...wanted].filter((k) => !have.has(k) && !k.startsWith("super_admin|")).map((k) => {
      const [role_key, permission_key] = k.split("|");
      return { role_key, permission_key };
    });
    if (add.length) await run(supabase.from("role_permissions").insert(add));
    for (const r of current.filter((r) => !wanted.has(key(r)))) {
      await run(supabase.from("role_permissions").delete().eq("role_key", r.role_key).eq("permission_key", r.permission_key));
    }
    return { message: "Permissions saved." };
  });
}

export async function changeRole(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("permissions.manage");
    const supabase = await createClient();
    await run(supabase.rpc("set_user_role", { p_profile: id.parse(form.get("profile_id")), p_role: String(form.get("role")) }));
    return { message: "Role changed." };
  });
}

export async function finishSetup(): Promise<ActionResult> {
  return act(async () => {
    await assertMe("settings.manage");
    const supabase = await createClient();
    await run(supabase.rpc("complete_setup"));
    redirect("/dashboard");
  });
}
