import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { ActionForm, TextareaField } from "@/components/ui/form";
import { Details, PageHeader, Panel, StatusBadge } from "@/components/ui/page";
import { reopen } from "@/features/timesheets/actions";
import { getTimesheet } from "@/features/timesheets/queries";
import { DecisionBar, MarkUnderReview } from "@/features/timesheets/review";
import { can, requireMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { formatDate, formatHours, formatPeriod, formatTime, label } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Timesheet } from "@/lib/types";

export const metadata: Metadata = { title: "Timesheet" };

export default async function TimesheetPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe();
  const found = await getTimesheet((await params).id);
  if (!found) notFound();
  const { sheet, entries, steps } = found;
  const mine = sheet.employee_id === me.employee_id;
  const waiting = ["submitted", "under_review"].includes(sheet.status);
  const db = await createClient();
  const [reviewer, previous] = await Promise.all([
    waiting && !mine ? run<boolean>(db.rpc("can_review_timesheet", { p_id: sheet.id })) : false,
    mine ? [] : run<Timesheet[]>(db.from("timesheet_list").select("*").eq("employee_id", sheet.employee_id).neq("id", sheet.id).order("period_start", { ascending: false }).limit(6)),
  ]);

  return (
    <>
      <PageHeader title={mine ? "My timesheet" : sheet.employee} description={formatPeriod(sheet.period_start, sheet.period_end)}>
        <StatusBadge status={sheet.status} />
        {mine && ["draft", "rejected", "correction_requested"].includes(sheet.status) && <Link href={`/timesheets/edit?date=${sheet.period_start}`} className={buttonVariants()}>Edit</Link>}
        <a href={`/api/timesheets/${sheet.id}/pdf`} download className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" />PDF</a>
      </PageHeader>
      {reviewer && sheet.status === "submitted" && <MarkUnderReview id={sheet.id} />}

      <div className="flex flex-col gap-6">
        <Panel>
          <Details items={[
            ["Employee ID", sheet.employee_number], ["Department", sheet.department], ["Submitted", sheet.submitted_at && formatTime(sheet.submitted_at, me.time_zone)],
            ["Regular hours", formatHours(sheet.regular_hours)], ["Overtime hours", formatHours(sheet.overtime_hours)], ["Total hours", formatHours(sheet.total_hours)],
          ]} />
        </Panel>

        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-muted-foreground">
              {["Date", "Project", "Work type", "Task", "Time"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}
              {["Regular", "Overtime"].map((h) => <th key={h} scope="col" className="px-4 text-right font-medium">{h}</th>)}
              <th scope="col" className="px-4 font-medium">Billable</th>
            </tr></thead>
            <tbody className="divide-y">
              {entries.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(e.work_date)}</td>
                  <td className="min-w-36 px-4 py-3">{e.project ? `${e.project_code}, ${e.project}` : "-"}</td>
                  <td className="px-4 py-3">{e.work_type}</td>
                  <td className="max-w-80 min-w-44 px-4 py-3 break-words">{e.description}{e.comments && <p className="mt-1 text-muted-foreground">{e.comments}</p>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{e.start_time ? `${e.start_time} to ${e.end_time}` : "-"}{e.break_minutes > 0 && <p className="text-muted-foreground">{e.break_minutes} min break</p>}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatHours(e.regular_hours)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatHours(e.overtime_hours)}</td>
                  <td className="px-4 py-3">{e.billable ? "Yes" : "No"}</td>
                </tr>
              ))}
              {!entries.length && <tr><td colSpan={8} className="p-6 text-muted-foreground">No entries yet.</td></tr>}
            </tbody>
          </table>
        </div>

        {reviewer && <DecisionBar ids={[sheet.id]} />}
        {!mine && ["approved", "exported"].includes(sheet.status) && can(me, "timesheets.reopen") && (
          <Panel title="Reopen for correction" description="Unlocks this approved timesheet for the employee. The reason and every change are kept in the audit log.">
            <ActionForm action={reopen} submit="Reopen timesheet" variant="outline" hidden={{ id: sheet.id }}>
              <TextareaField label="Reason" name="reason" required maxLength={1000} />
            </ActionForm>
          </Panel>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="History">
            <ol className="divide-y text-sm">
              {steps.map((s) => (
                <li key={s.id} className="py-2.5 first:pt-0">
                  <p><span className="font-medium">{label(s.action)}</span> by {s.actor_name}</p>
                  {s.comment && <p className="mt-0.5 break-words">{s.comment}</p>}
                  <p className="text-muted-foreground">{formatTime(s.created_at, me.time_zone)}</p>
                </li>
              ))}
              {!steps.length && <li className="text-muted-foreground">Not submitted yet.</li>}
            </ol>
          </Panel>
          {!mine && (
            <Panel title="Previous submissions">
              <ul className="divide-y text-sm">
                {previous.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                    <Link href={`/timesheets/${p.id}`} className="flex-1 text-link hover:underline">{formatPeriod(p.period_start, p.period_end)}</Link>
                    <span className="font-mono tabular-nums">{formatHours(p.total_hours)}</span><StatusBadge status={p.status} />
                  </li>
                ))}
                {!previous.length && <li className="text-muted-foreground">No other timesheets.</li>}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
