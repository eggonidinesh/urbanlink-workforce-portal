import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Notice, TextField } from "@/components/ui/form";
import { PageHeader, Panel, StatusBadge } from "@/components/ui/page";
import { requireMe } from "@/lib/auth";
import { all, run } from "@/lib/db";
import { formatPeriod, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Timesheet } from "@/lib/types";

export const metadata: Metadata = { title: "My timesheets" };

export default async function MyTimesheetsPage() {
  const me = await requireMe("timesheets.own");
  if (!me.employee_id) {
    return <><PageHeader title="My timesheets" /><Notice>Your login isn&apos;t linked to an employee record, so it can&apos;t hold timesheets.</Notice></>;
  }
  const db = await createClient();
  const [period, sheets] = await Promise.all([
    run<{ period_start: string; period_end: string; timesheet_id: string | null; deadline: string; today: string }>(db.rpc("period_info")),
    all<Timesheet>((a, b) => db.from("timesheet_list").select("*").eq("employee_id", me.employee_id!).order("period_start", { ascending: false }).range(a, b)),
  ]);
  const current = sheets.find((s) => s.id === period.timesheet_id);
  const open = !current || ["draft", "rejected", "correction_requested"].includes(current.status);
  return (
    <>
      <PageHeader title="My timesheets" />
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Panel title="Current period">
          <p className="flex flex-wrap items-center gap-3 text-sm">{formatPeriod(period.period_start, period.period_end)}<StatusBadge status={current?.status ?? "not_started"} /></p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Due {formatTime(period.deadline, me.time_zone)}</p>
          <Link href={open ? `/timesheets/edit?date=${period.period_start}` : `/timesheets/${current!.id}`} className={buttonVariants()}>{open ? (current ? "Continue timesheet" : "Start timesheet") : "View timesheet"}</Link>
        </Panel>
        <Panel title="Another period" description="Open the timesheet that contains a date.">
          <OpenPeriod today={period.today} />
        </Panel>
      </div>
      <h2 className="mb-3 text-lg font-semibold">History</h2>
      <DataTable
        rows={sheets}
        exportHref="/api/export/my-timesheets" empty="You haven't started a timesheet yet."
        columns={[
          { key: "period_start", label: "Starts", type: "date", href: "/timesheets/{id}" }, { key: "period_end", label: "Ends", type: "date" },
          { key: "regular_hours", label: "Regular", type: "hours" }, { key: "overtime_hours", label: "Overtime", type: "hours" },
          { key: "total_hours", label: "Total", type: "hours" }, { key: "status", label: "Status", type: "status" },
        ]}
      />
    </>
  );
}

function OpenPeriod({ today }: { today: string }) {
  return (
    <form action="/timesheets/edit" className="flex flex-wrap items-end gap-3">
      <TextField label="Date" name="date" type="date" defaultValue={today} required />
      <button className={buttonVariants({ variant: "outline" })}>Open</button>
    </form>
  );
}
