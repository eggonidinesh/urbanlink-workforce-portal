import writeXlsxFile from "write-excel-file/node";
import { assertMe } from "@/lib/auth";
import { fileResponse } from "@/lib/export";
import { EMPLOYEE_FIELDS, PROJECT_FIELDS, type Field } from "@/lib/import";
import { getList } from "@/lib/queries";
import { respond } from "@/lib/route";

const EMPLOYEES = [
  ["EMP-001", "Jordan", "Sample", "jordan.sample@example.com", "Project Management", "Operations Manager", "", "Full-time", "2024-03-01", "", "Active"],
  ["EMP-002", "Riley", "Example", "riley.example@example.com", "Field Operations", "Field Technician", "EMP-001", "Full-time", "2025-06-16", "", "Active"],
];
const PROJECTS = [["PRJ-001", "Sample fiber survey", "Example Client", "EMP-001", "EMP-001, EMP-002", "Austin, TX", "2026-01-05", "2026-12-18", "Active"]];

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  return respond(async () => {
    const { kind } = await params;
    const employees = kind === "employees";
    await assertMe(employees ? "employees.manage" : "projects.manage");
    const fields: Field[] = employees ? EMPLOYEE_FIELDS : PROJECT_FIELDS;
    const [departments, locations] = await Promise.all([getList("departments"), getList("locations")]);
    const help = (f: Field) =>
      f.options ? `One of: ${Object.values(f.options).join(", ")}`
      : f.kind === "date" ? "A date such as 2026-01-15"
      : f.key === "department" ? `One of: ${departments.map((d) => d.name).join(", ")}`
      : f.key === "location" && employees ? (locations.length ? `One of: ${locations.map((l) => l.name).join(", ")}` : "Add offices in Settings first, or leave empty")
      : f.key === "manager" ? "The manager's employee ID or work email"
      : f.key === "employees" ? "Employee IDs or work emails, separated by commas" : "Text";
    const bold = (value: string) => ({ value, fontWeight: "bold" as const });
    const buffer = await writeXlsxFile([
      { sheet: employees ? "Employees" : "Projects", data: [fields.map((f) => bold(f.label)), ...(employees ? EMPLOYEES : PROJECTS).map((r) => r.map((v) => (v ? { value: v, type: String } : null)))], columns: fields.map(() => ({ width: 24 })) },
      { sheet: "Help", data: [[bold("Column"), bold("Required"), bold("What to enter")], ...fields.map((f) => [{ value: f.label }, { value: f.required ? "Yes" : "No" }, { value: help(f) }]), [{ value: "Delete the sample rows before uploading." }]], columns: [{ width: 24 }, { width: 12 }, { width: 90 }] },
    ]).toBuffer();
    return fileResponse(buffer, "xlsx", `${employees ? "employee" : "project"}-import-template`);
  });
}
