import "server-only";
import type { ImportContext } from "@/lib/import";
import { getEmployees, getList, getProjects } from "@/lib/queries";

export async function getImportContext(kind: "employees" | "projects"): Promise<Omit<ImportContext, "allowUpdate">> {
  const [employees, departments, locations, projects] = await Promise.all([
    getEmployees(), getList("departments", false), getList("locations", false), kind === "projects" ? getProjects() : [],
  ]);
  return {
    existingIds: kind === "employees" ? employees.map((e) => e.employee_number) : projects.map((p) => p.code),
    existingEmails: Object.fromEntries(employees.map((e) => [e.email.toLowerCase(), e.employee_number])),
    departments: departments.map((d) => d.name),
    locations: locations.map((l) => l.name),
  };
}
