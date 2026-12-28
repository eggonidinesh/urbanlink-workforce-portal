import type { NextRequest } from "next/server";
import { filterEmployees } from "@/features/employees/filter";
import { REPORTS, totalsRow } from "@/features/reports/definitions";
import { assertMe, UserError } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { all, run } from "@/lib/db";
import { asFormat, exportResponse, type ExportColumn } from "@/lib/export";
import { readFilters, toArgs } from "@/lib/filters";
import { formatHours, formatPeriod, label } from "@/lib/format";
import { EMPLOYEE_FIELDS } from "@/lib/import";
import { getEmployees } from "@/lib/queries";
import { respond } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { searchAndSort } from "@/lib/table";

export async function GET(request: NextRequest, { params }: { params: Promise<{ what: string }> }) {
  return respond(async () => {
    const { what } = await params;
    const query = request.nextUrl.searchParams;
    const format = asFormat(query.get("format"));
    const db = await createClient();

    if (what === "report") {
      const me = await assertMe("reports.view");
      const kind = query.get("kind") ?? "weekly";
      const report = REPORTS[kind];
      if (!report) throw new UserError("Unknown report.");
      const filters = readFilters(query, todayIn(me.time_zone));
      const data = await run<Record<string, unknown>[]>(db.rpc("report", { p_kind: kind, ...toArgs(filters), p_approved_only: query.get("approved") === "on" }));
      const rows = searchAndSort(data, report.columns.map((c) => c.key), query);
      const columns: ExportColumn[] = report.columns.map((c) => ({ key: c.key, label: c.label, numeric: c.type === "hours" || c.type === "number" }));
      const totals = format === "pdf" ? totalsRow(report, rows)?.map((n, i) => (i === 0 ? "Total" : Number.isNaN(n) ? "" : formatHours(n))) : undefined;
      return exportResponse({
        title: report.label, subtitle: formatPeriod(filters.from, filters.to), company: me.company_name, columns, totals,
        rows: rows.map((r) => ("status" in r ? { ...r, status: label(String(r.status)) } : r)),
      }, format, `${kind}-${filters.from}-to-${filters.to}`);
    }

    if (what === "employees") {
      const me = await assertMe("employees.manage");
      // The same headings as the import template, so the file can be edited and uploaded again.
      const people = await getEmployees();
      const numbers = new Map(people.map((e) => [e.id, e.employee_number]));
      const rows = searchAndSort(filterEmployees(people, query), ["name", "employee_number", "email", "department", "designation", "manager", "status"], query)
        .map((e) => ({ ...e, manager: numbers.get(String(e.manager_id)) ?? "", status: label(String(e.status)), employment_type: label(String(e.employment_type)) }));
      return exportResponse({ title: "Employees", company: me.company_name, columns: EMPLOYEE_FIELDS.map((f) => ({ key: f.key, label: f.label })), rows, weights: { email: 1.9 } }, format, "employees");
    }

    if (what === "my-timesheets") {
      const me = await assertMe("timesheets.own");
      if (!me.employee_id) throw new UserError("Your login isn't linked to an employee record.");
      const rows = await all<Record<string, unknown>>((a, b) => db.from("entry_list").select("*").eq("employee_id", me.employee_id!).order("work_date", { ascending: false }).order("position").order("id").range(a, b));
      return exportResponse({
        title: `Timesheet history, ${me.name}`, company: me.company_name,
        columns: [
          { key: "work_date", label: "Date" }, { key: "project_code", label: "Project ID" }, { key: "project", label: "Project" }, { key: "work_type", label: "Work type" }, { key: "description", label: "Task" },
          { key: "start_time", label: "Start" }, { key: "end_time", label: "End" }, { key: "break_minutes", label: "Break (minutes)", numeric: true }, { key: "regular_hours", label: "Regular", numeric: true },
          { key: "overtime_hours", label: "Overtime", numeric: true }, { key: "billable", label: "Billable" }, { key: "comments", label: "Comments" }, { key: "status", label: "Status" },
        ],
        rows: rows.map((r) => ({ ...r, billable: r.billable ? "Yes" : "No", status: label(String(r.status)) })),
      }, format, "my-timesheets");
    }
    throw new UserError("Unknown export.");
  });
}
