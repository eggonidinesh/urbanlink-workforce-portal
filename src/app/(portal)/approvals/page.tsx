import type { Metadata } from "next";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader, Tabs } from "@/components/ui/page";
import { ApprovalQueue } from "@/features/timesheets/review";
import { can, requireMe } from "@/lib/auth";
import { all } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import type { Timesheet } from "@/lib/types";

export const metadata: Metadata = { title: "Approvals" };

const COLUMNS: Column[] = [
  { key: "employee", label: "Employee", href: "/timesheets/{id}" }, { key: "department", label: "Department" },
  { key: "period_start", label: "Period starts", type: "date" }, { key: "period_end", label: "Ends", type: "date" },
  { key: "overtime_hours", label: "Overtime", type: "hours" }, { key: "total_hours", label: "Total", type: "hours" }, { key: "status", label: "Status", type: "status" },
];

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireMe("timesheets.review", "timesheets.review_all", "timesheets.view_all");
  const done = (await searchParams).view === "decided";
  const db = await createClient();
  const sheets = await all<Timesheet>((a, b) => {
    const query = db.from("timesheet_list").select("*").in("status", done ? ["approved", "rejected", "correction_requested", "exported"] : ["submitted", "under_review"]);
    return query.order("submitted_at", { ascending: !done }).order("id").range(a, b);
  });
  const mine = sheets.filter((s) => s.employee_id !== me.employee_id && (can(me, "timesheets.review_all", "timesheets.view_all") || s.manager_id === me.employee_id));
  return (
    <>
      <PageHeader title="Approvals" description="Select timesheets to decide on several together, or open one to check it first." />
      <Tabs current={done ? "/approvals?view=decided" : "/approvals"} items={[{ href: "/approvals", label: "Waiting" }, { href: "/approvals?view=decided", label: "Decided" }]} />
      {done ? <DataTable columns={COLUMNS} rows={mine} empty="No decisions yet." /> : <ApprovalQueue columns={COLUMNS} rows={mine} />}
    </>
  );
}
