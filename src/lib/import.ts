/** Reading, matching and checking uploaded rows. Used in the browser. */
import { isDate } from "@/lib/dates";

export type Row = Record<string, string>;
export type Field = {
  key: string;
  label: string;
  required?: boolean;
  /** Other headings that mean the same thing. */
  aliases?: string[];
  options?: Record<string, string>;
  kind?: "date" | "email";
};

export const EMPLOYEE_FIELDS: Field[] = [
  { key: "employee_number", label: "Employee ID", required: true, aliases: ["emp id", "employee number", "employee no", "id", "staff id"] },
  { key: "first_name", label: "First name", required: true, aliases: ["given name", "first"] },
  { key: "last_name", label: "Last name", required: true, aliases: ["surname", "family name", "last"] },
  { key: "email", label: "Work email", required: true, kind: "email", aliases: ["email", "email address", "e-mail"] },
  { key: "department", label: "Department", aliases: ["dept", "team"] },
  { key: "designation", label: "Designation", aliases: ["title", "job title", "position", "role"] },
  { key: "manager", label: "Reporting manager", aliases: ["manager", "manager id", "manager email", "reports to", "supervisor"] },
  { key: "employment_type", label: "Employment type", aliases: ["type"], options: { full_time: "Full-time", part_time: "Part-time", contract: "Contract", intern: "Intern" } },
  { key: "joining_date", label: "Joining date", required: true, kind: "date", aliases: ["hire date", "start date", "date of joining", "doj"] },
  { key: "location", label: "Work location", aliases: ["location", "office"] },
  { key: "status", label: "Employment status", aliases: ["status"], options: { active: "Active", on_leave: "On leave", inactive: "Inactive" } },
];

export const PROJECT_FIELDS: Field[] = [
  { key: "code", label: "Project ID", required: true, aliases: ["project code", "code", "id"] },
  { key: "name", label: "Project name", required: true, aliases: ["name", "project", "title"] },
  { key: "client_name", label: "Client name", aliases: ["client", "customer"] },
  { key: "manager", label: "Project manager", aliases: ["manager", "pm"] },
  { key: "employees", label: "Assigned employees", aliases: ["employees", "team", "assigned", "assigned to"] },
  { key: "location", label: "Project location", aliases: ["location", "site"] },
  { key: "start_date", label: "Start date", kind: "date", aliases: ["start"] },
  { key: "end_date", label: "End date", kind: "date", aliases: ["end", "due date"] },
  { key: "status", label: "Project status", aliases: ["status"], options: { planned: "Planned", active: "Active", on_hold: "On hold", completed: "Completed" } },
];

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Suggests which column holds each field. Exact names win over aliases. */
export function matchColumns(headers: string[], fields: Field[]): Record<string, number> {
  const names = headers.map(simple);
  const used = new Set<number>();
  const mapping: Record<string, number> = {};
  const claim = (field: Field, candidates: string[]) => {
    if (mapping[field.key] !== undefined) return;
    const index = names.findIndex((name, i) => !used.has(i) && candidates.includes(name));
    if (index >= 0) { mapping[field.key] = index; used.add(index); }
  };
  fields.forEach((f) => claim(f, [simple(f.label), simple(f.key)]));
  fields.forEach((f) => claim(f, (f.aliases ?? []).map(simple)));
  return mapping;
}

/** Accepts 2026-01-15, 1/15/2026 (US order) and Excel dates. */
export function toIsoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value ?? "").trim();
  const iso = text.slice(0, 10);
  if (isDate(iso)) return iso;
  const us = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (us) {
    const candidate = `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}`;
    if (isDate(candidate)) return candidate;
  }
  return text; // left as typed so the person can see and fix it
}

export function cleanValue(field: Field, value: unknown): string {
  if (field.kind === "date") return value === null || value === undefined ? "" : toIsoDate(value);
  const text = String(value ?? "").trim();
  if (field.kind === "email") return text.toLowerCase();
  if (field.options && text) {
    const hit = Object.entries(field.options).find(([key, name]) => simple(key) === simple(text) || simple(name) === simple(text));
    return hit ? hit[0] : text;
  }
  return text;
}

export function applyMapping(data: unknown[][], mapping: Record<string, number>, fields: Field[]): Row[] {
  return data.map((cells) =>
    Object.fromEntries(fields.map((f) => [f.key, mapping[f.key] === undefined ? "" : cleanValue(f, cells[mapping[f.key]!])])),
  );
}

export type ImportContext = {
  existingIds: string[];
  existingEmails: Record<string, string>; // email -> employee number
  departments: string[];
  locations: string[];
  allowUpdate: boolean;
};

/** Problems per row, by field. */
export function checkRows(kind: "employees" | "projects", rows: Row[], ctx: ImportContext): Record<string, string>[] {
  const fields = kind === "employees" ? EMPLOYEE_FIELDS : PROJECT_FIELDS;
  const idKey = kind === "employees" ? "employee_number" : "code";
  const lower = (s = "") => s.trim().toLowerCase();
  const count = (key: string) => rows.reduce((m, r) => { const v = lower(r[key]); return v ? m.set(v, (m.get(v) ?? 0) + 1) : m; }, new Map<string, number>());
  const ids = count(idKey);
  const emails = count("email");
  const existing = new Set(ctx.existingIds.map(lower));
  const departments = new Set(ctx.departments.map(lower));
  const locations = new Set(ctx.locations.map(lower));
  const people = new Set<string>([...Object.keys(ctx.existingEmails), ...Object.values(ctx.existingEmails).map(lower)]);
  if (kind === "employees") rows.forEach((r) => { people.add(lower(r.employee_number)); people.add(lower(r.email)); });

  return rows.map((row) => {
    const bad: Record<string, string> = {};
    for (const f of fields) {
      const value = row[f.key] ?? "";
      if (!value) { if (f.required) bad[f.key] = `${f.label} is missing`; continue; }
      if (f.kind === "date" && !isDate(value)) bad[f.key] = "Use a date such as 2026-01-15";
      if (f.kind === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) bad[f.key] = "Not a valid email address";
      if (f.options && !(value in f.options)) bad[f.key] = `Use ${Object.values(f.options).join(", ")}`;
    }
    const id = lower(row[idKey]);
    if (id && (ids.get(id) ?? 0) > 1) bad[idKey] = "This ID appears more than once in the file";
    else if (id && existing.has(id) && !ctx.allowUpdate) bad[idKey] = "This ID already exists";
    if (kind === "employees") {
      const email = lower(row.email);
      const owner = ctx.existingEmails[email];
      if (email && (emails.get(email) ?? 0) > 1) bad.email = "This email appears more than once in the file";
      else if (owner && lower(owner) !== id) bad.email = "This email already belongs to another employee";
      if (row.department && !departments.has(lower(row.department))) bad.department = "This department doesn't exist";
      if (row.location && !locations.has(lower(row.location))) bad.location = "This work location doesn't exist";
      if (row.manager && (lower(row.manager) === id || lower(row.manager) === email)) bad.manager = "An employee can't manage themselves";
    } else {
      if (row.start_date && row.end_date && row.end_date < row.start_date) bad.end_date ??= "The end date is before the start date";
      const missing = (row.employees ?? "").split(/[,;]/).map((s) => s.trim()).filter((s) => s && !people.has(lower(s)));
      if (missing.length) bad.employees = `Not found: ${missing.join(", ")}`;
    }
    if (row.manager && !bad.manager && !people.has(lower(row.manager))) bad.manager = "No employee has this ID or email";
    return bad;
  });
}
