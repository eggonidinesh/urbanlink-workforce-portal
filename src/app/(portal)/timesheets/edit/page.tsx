import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice } from "@/components/ui/form";
import { PageHeader, StatusBadge } from "@/components/ui/page";
import { TimesheetEditor } from "@/features/timesheets/editor";
import { requireMe } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { run } from "@/lib/db";
import { formatPeriod, formatTime } from "@/lib/format";
import { getAssignments, getList, getSettings, toOptions } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { EntryRow, Step } from "@/lib/types";

export const metadata: Metadata = { title: "Edit timesheet" };

export default async function EditTimesheetPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireMe("timesheets.own");
  if (!me.employee_id) redirect("/timesheets");
  const { date } = await searchParams;
  const db = await createClient();
  const period = await run<{ period_start: string; period_end: string; timesheet_id: string | null; deadline: string; today: string }>(
    db.rpc("period_info", { p_date: isDate(date) ? date : null }),
  );
  const [settings, assignments, workTypes, holidays, employee, sheet, entries, steps] = await Promise.all([
    getSettings(), getAssignments("employee_id", me.employee_id), getList("work_types"),
    run<{ holiday_date: string; name: string; location_id: string | null }[]>(db.from("holidays").select("*").gte("holiday_date", period.period_start).lte("holiday_date", period.period_end)),
    run<{ location_id: string | null }>(db.from("employees").select("location_id").eq("id", me.employee_id).single()),
    period.timesheet_id ? run<{ status: string }>(db.from("timesheets").select("status").eq("id", period.timesheet_id).single()) : null,
    period.timesheet_id ? run<EntryRow[]>(db.from("entry_list").select("*").eq("timesheet_id", period.timesheet_id).order("work_date").order("position")) : [],
    period.timesheet_id ? run<Step[]>(db.from("approvals").select("*").eq("timesheet_id", period.timesheet_id).order("id", { ascending: false }).limit(5)) : [],
  ]);
  if (sheet && !["draft", "rejected", "correction_requested"].includes(sheet.status)) redirect(`/timesheets/${period.timesheet_id}`);
  const feedback = sheet?.status !== "draft" ? steps.find((s) => s.comment) : undefined;
  const usedTypes = entries.filter((e) => !workTypes.some((w) => w.id === e.work_type_id)).map((e) => ({ id: e.work_type_id, name: e.work_type }));

  return (
    <>
      <PageHeader title={formatPeriod(period.period_start, period.period_end)} description={`Due ${formatTime(period.deadline, me.time_zone)}`}>
        <StatusBadge status={sheet?.status ?? "not_started"} />
      </PageHeader>
      {feedback && <div className="mb-4"><Notice tone="error"><strong>{feedback.actor_name}:</strong> {feedback.comment}</Notice></div>}
      <TimesheetEditor
        key={period.period_start} from={period.period_start} to={period.period_end} today={period.today}
        initial={entries.map((e) => ({ ...e, start_time: e.start_time ?? "", end_time: e.end_time ?? "", hours: Number(e.hours), comments: e.comments ?? "" }))}
        projects={assignments.filter((a) => a.project_status !== "planned").map((a) => ({ value: a.project_id, label: `${a.code}, ${a.project}` }))}
        workTypes={toOptions([...workTypes, ...new Map(usedTypes.map((t) => [t.id, t])).values()])}
        holidays={Object.fromEntries(holidays.filter((h) => !h.location_id || h.location_id === employee.location_id).map((h) => [h.holiday_date, h.name]))}
        workingDays={settings.working_days} trackBillable={settings.track_billable}
        overtime={{ rule: settings.overtime_rule, after: Number(settings.overtime_after), weekStart: settings.week_start }}
      />
    </>
  );
}
