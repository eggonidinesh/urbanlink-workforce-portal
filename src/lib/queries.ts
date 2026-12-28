import "server-only";
import { all, run } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import type { Assignment, Employee, Named, Person, Project, Settings } from "@/lib/types";

export async function getSettings(): Promise<Settings> {
  const db = await createClient();
  return run<Settings>(db.from("company_settings").select("*").single());
}

export async function getList(table: "departments" | "locations" | "work_types", activeOnly = true): Promise<Named[]> {
  const db = await createClient();
  const query = db.from(table).select("id, name, active").order("name");
  return run<Named[]>(activeOnly ? query.eq("active", true) : query);
}

export async function getPeople(): Promise<Person[]> {
  const db = await createClient();
  return all<Person>((a, b) => db.from("people").select("*").neq("status", "inactive").order("name").order("id").range(a, b));
}

export async function getEmployees(): Promise<Employee[]> {
  const db = await createClient();
  return all<Employee>((a, b) => db.from("employee_list").select("*").order("name").order("id").range(a, b));
}

export async function getProjects(): Promise<Project[]> {
  const db = await createClient();
  return all<Project>((a, b) => db.from("project_list").select("*").order("code").order("id").range(a, b));
}

export async function getAssignments(by: "project_id" | "employee_id", value: string): Promise<Assignment[]> {
  const db = await createClient();
  return all<Assignment>((a, b) => db.from("assignment_list").select("*").eq(by, value).order("code").order("employee").order("employee_id").range(a, b));
}

export const toOptions = (list: { id: string; name: string }[]) => list.map((x) => ({ value: x.id, label: x.name }));
