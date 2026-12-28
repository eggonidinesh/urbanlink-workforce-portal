import type { Metadata } from "next";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { requireMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { getEmployees } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My team" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requireMe("team.view");
  const { status } = await searchParams;
  const db = await createClient();
  const period = await run<{ period_start: string; period_end: string }>(db.rpc("period_info"));
  const [employees, sheets] = await Promise.all([
    getEmployees(),
    run<{ employee_id: string; status: string; total_hours: number }[]>(db.from("timesheets").select("employee_id, status, total_hours").lte("period_start", period.period_end).gte("period_end", period.period_start)),
  ]);
  const current = new Map(sheets.map((s) => [s.employee_id, s]));
  const team = employees.filter((e) => me.employee_id && e.manager_id === me.employee_id && (!status || e.status === status));
  return (
    <>
      <PageHeader title="My team" description="People who report to you, with this period's timesheet." />
      <DataTable empty="Nobody reports to you yet." rows={team.map((e) => ({ ...e, sheet: current.get(e.id)?.status ?? "not_started", hours: current.get(e.id)?.total_hours ?? 0 }))}
        columns={[
          { key: "name", label: "Name", href: "/employees/{id}" }, { key: "designation", label: "Designation" }, { key: "email", label: "Work email" },
          { key: "status", label: "Status", type: "status" }, { key: "hours", label: "Hours so far", type: "hours" }, { key: "sheet", label: "Timesheet", type: "status" },
        ]} />
    </>
  );
}
