import { getTimesheet } from "@/features/timesheets/queries";
import { assertMe, UserError } from "@/lib/auth";
import { exportResponse } from "@/lib/export";
import { formatDate, formatHours, formatPeriod, formatTime, label } from "@/lib/format";
import { respond } from "@/lib/route";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    const me = await assertMe();
    const found = await getTimesheet((await params).id);
    if (!found) throw new UserError("Timesheet not found.");
    const { sheet, entries, steps } = found;
    return exportResponse({
      title: `Timesheet, ${sheet.employee}`, company: me.company_name,
      subtitle: [formatPeriod(sheet.period_start, sheet.period_end), `Employee ID ${sheet.employee_number}`, sheet.department, label(sheet.status)].filter(Boolean).join("  |  "),
      columns: [
        { key: "date", label: "Date" }, { key: "project", label: "Project" }, { key: "work_type", label: "Work type" }, { key: "task", label: "Task" }, { key: "time", label: "Time" },
        { key: "regular", label: "Regular", numeric: true }, { key: "overtime", label: "Overtime", numeric: true }, { key: "billable", label: "Billable" },
      ],
      weights: { date: 1, project: 1.8, task: 2.8, time: 1.1, billable: 0.7, regular: 0.75, overtime: 0.8 },
      rows: entries.map((e) => ({
        date: formatDate(e.work_date), project: [e.project_code, e.project].filter(Boolean).join(", "), work_type: e.work_type, task: [e.description, e.comments].filter(Boolean).join(" / "),
        time: e.start_time ? `${e.start_time} to ${e.end_time}` : "", regular: formatHours(e.regular_hours), overtime: formatHours(e.overtime_hours), billable: e.billable ? "Yes" : "No",
      })),
      totals: [`Total ${formatHours(sheet.total_hours)}`, "", "", "", "", formatHours(sheet.regular_hours), formatHours(sheet.overtime_hours), ""],
      footer: steps.map((s) => `${label(s.action)} by ${s.actor_name}, ${formatTime(s.created_at, me.time_zone)}${s.comment ? `: ${s.comment}` : ""}`),
    }, "pdf", `timesheet-${sheet.employee_number}-${sheet.period_start}`);
  });
}
