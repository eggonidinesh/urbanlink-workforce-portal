"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { act, id, optional, optionalDate, optionalId, required, type ActionResult } from "@/lib/action";
import { assertMe, UserError } from "@/lib/auth";
import { run } from "@/lib/db";
import type { Row } from "@/lib/import";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  code: required("Project ID"),
  name: required("Project name"),
  client_name: optional,
  manager_id: optionalId,
  location: optional,
  start_date: optionalDate,
  end_date: optionalDate,
  status: z.enum(["planned", "active", "on_hold", "completed"]),
});

export async function saveProject(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("projects.manage");
    const values = schema.parse(Object.fromEntries(form));
    if (values.start_date && values.end_date && values.end_date < values.start_date) throw new UserError("The end date is before the start date.");
    const db = await createClient();
    const existing = form.get("id");
    if (existing) {
      await run(db.from("projects").update(values).eq("id", id.parse(existing)));
      return { message: "Project saved." };
    }
    const row = await run<{ id: string }>(db.from("projects").insert(values).select("id").single());
    if (form.get("stay")) return { message: `${values.name} added.` };
    redirect(`/projects/${row.id}`);
  });
}

export async function assignPeople(form: FormData): Promise<ActionResult> {
  return act(async () => {
    await assertMe("projects.manage");
    const project_id = id.parse(form.get("project_id"));
    const people = z.array(id).min(1, "Choose at least one person.").parse(form.getAll("employee_id"));
    const db = await createClient();
    await run(db.from("project_assignments").insert(people.map((employee_id) => ({ project_id, employee_id }))));
  });
}

export async function unassign(projectId: string, employeeId: string): Promise<ActionResult> {
  return act(async () => {
    await assertMe("projects.manage");
    const db = await createClient();
    await run(db.from("project_assignments").delete().eq("project_id", id.parse(projectId)).eq("employee_id", id.parse(employeeId)));
  });
}

export async function importProjects(rows: Row[]): Promise<ActionResult> {
  return act(async () => {
    await assertMe("projects.manage");
    const db = await createClient();
    const r = await run<{ added: number }>(db.rpc("import_projects", { p_rows: rows }));
    return { message: `${r.added} projects added.` };
  });
}
