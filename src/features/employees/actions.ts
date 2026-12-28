"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { act, id, optional, optionalId, required, type ActionResult } from "@/lib/action";
import { assertMe, can, UserError } from "@/lib/auth";
import { run } from "@/lib/db";
import { appUrl, sendEmail } from "@/lib/email";
import type { Row } from "@/lib/import";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/lib/types";

const schema = z.object({
  employee_number: required("Employee ID"),
  first_name: required("First name"),
  last_name: required("Last name"),
  email: z.email("Enter a valid work email.").trim().toLowerCase(),
  department_id: optionalId,
  designation: optional,
  manager_id: optionalId,
  employment_type: z.enum(["full_time", "part_time", "contract", "intern"]),
  joining_date: z.iso.date("Enter a valid joining date."),
  location_id: optionalId,
  status: z.enum(["active", "on_leave", "inactive"]),
});

export async function saveEmployee(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("employees.manage");
    const values = schema.parse(Object.fromEntries(form));
    const db = await createClient();
    const existing = form.get("id");
    if (existing) {
      if (values.manager_id === existing) throw new UserError("An employee can't be their own manager.");
      await run(db.from("employees").update(values).eq("id", id.parse(existing)));
      return { message: "Employee saved." };
    }
    const row = await run<{ id: string }>(db.from("employees").insert(values).select("id").single());
    if (form.get("stay")) return { message: `${values.first_name} ${values.last_name} added.` };
    redirect(`/employees/${row.id}`);
  });
}

export async function setEmployeeStatus(employeeId: string, status: "active" | "inactive"): Promise<ActionResult> {
  return act(async () => {
    await assertMe("employees.manage");
    const db = await createClient();
    await run(db.from("employees").update({ status }).eq("id", id.parse(employeeId)));
  });
}

export async function importEmployees(rows: Row[], update: boolean): Promise<ActionResult> {
  return act(async () => {
    await assertMe("employees.manage");
    const db = await createClient();
    const r = await run<{ added: number; changed: number }>(db.rpc("import_employees", { p_rows: rows, p_update: update }));
    return { message: `${r.added} added, ${r.changed} updated.` };
  });
}

/** Creates a login if needed and returns a one-time link for choosing a password. */
export async function createLoginLink(form: FormData): Promise<ActionResult<{ link: string; emailed: boolean }>> {
  return act(async () => {
    const me = await assertMe("employees.manage");
    const employeeId = id.parse(form.get("employee_id"));
    const db = await createClient();
    const allowed = await run<boolean>(db.rpc("can_manage_login", { p_employee: employeeId }));
    if (!allowed) throw new UserError("Only a Super Admin can do this for HR and Super Admin accounts.");
    const employee = await run<Employee | null>(db.from("employee_list").select("*").eq("id", employeeId).maybeSingle());
    if (!employee) throw new UserError("Employee not found.");
    if (employee.status === "inactive") throw new UserError("Reactivate this employee first.");

    const admin = createAdminClient();
    let type: "invite" | "recovery" = "recovery";
    let email = employee.email;
    if (employee.profile_id) {
      const { data } = await admin.auth.admin.getUserById(employee.profile_id);
      email = data.user?.email ?? email;
    } else {
      const role = z.enum(["super_admin", "hr_admin", "manager", "employee"]).parse(form.get("role"));
      if ((role === "super_admin" || role === "hr_admin") && !can(me, "permissions.manage")) {
        throw new UserError("Only a Super Admin can give someone that role.");
      }
      type = "invite";
    }

    let result = await admin.auth.admin.generateLink({ type, email } as { type: "invite"; email: string });
    if (result.error && type === "invite") {
      // The login exists but was never linked, for example after an interrupted attempt.
      type = "recovery";
      result = await admin.auth.admin.generateLink({ type, email });
    }
    if (result.error || !result.data.user) throw new UserError("The login could not be created. Check the email address and try again.");
    if (!employee.profile_id) {
      await run(db.rpc("link_login", { p_user: result.data.user.id, p_employee: employeeId, p_role: String(form.get("role")) }));
    }
    const link = `${appUrl()}/auth/confirm?type=${type}&token_hash=${result.data.properties.hashed_token}`;
    const emailed = await sendEmail(email, "Your Workforce Portal login", "Use this link to choose your password. It works once and expires soon.", link, "Choose a password");
    return { data: { link, emailed } };
  });
}
