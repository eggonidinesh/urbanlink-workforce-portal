import type { Column } from "@/components/ui/data-table";

type Report = { label: string; description: string; columns: Column[]; sum?: string[] };

const who: Column[] = [{ key: "employee", label: "Employee" }, { key: "employee_number", label: "Employee ID" }, { key: "department", label: "Department" }];
const project: Column[] = [{ key: "project_code", label: "Project ID" }, { key: "project", label: "Project" }];
const split: Column[] = [{ key: "regular", label: "Regular", type: "hours" }, { key: "overtime", label: "Overtime", type: "hours" }];
const total: Column = { key: "hours", label: "Total", type: "hours" };
const billing: Column[] = [{ key: "billable", label: "Billable", type: "hours" }, { key: "non_billable", label: "Non-billable", type: "hours" }];
const period: Column[] = [{ key: "period_start", label: "Period starts", type: "date" }, { key: "period_end", label: "Ends", type: "date" }];
const people: Column = { key: "people", label: "People", type: "number" };
const sums = ["regular", "overtime", "billable", "non_billable", "hours"];

export const REPORTS: Record<string, Report> = {
  weekly: { label: "Weekly by employee", description: "Hours per employee for each week.", columns: [{ key: "period", label: "Week of", type: "date" }, ...who, ...split, ...billing, total], sum: sums },
  monthly: { label: "Monthly by employee", description: "Hours per employee for each month.", columns: [{ key: "period", label: "Month of", type: "date" }, ...who, ...split, ...billing, total], sum: sums },
  department: { label: "By department", description: "Hours per department.", columns: [{ key: "department", label: "Department" }, people, ...split, ...billing, total], sum: sums },
  project: { label: "By project", description: "Hours per project.", columns: [...project, people, ...split, ...billing, total], sum: sums },
  overtime: { label: "Overtime", description: "Employees with overtime.", columns: [...who, ...split, total], sum: sums },
  billable: { label: "Billable hours", description: "Billable and non-billable hours per employee and project.", columns: [...who, ...project, ...billing, total], sum: sums },
  missing: { label: "Missing timesheets", description: "Periods whose deadline has passed with nothing submitted.", columns: [...who, { key: "manager", label: "Manager" }, ...period, { key: "status", label: "Status", type: "status" }] },
  payroll: { label: "Approved hours for payroll", description: "Approved timesheets whose period ends in the date range.", columns: [...who, ...period, ...split, total, { key: "status", label: "Status", type: "status" }], sum: sums },
};

export function totalsRow(report: Report, rows: Record<string, unknown>[]): number[] | null {
  if (!report.sum || !rows.length) return null;
  return report.columns.map((c) => (report.sum!.includes(c.key) ? rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0) : NaN));
}
