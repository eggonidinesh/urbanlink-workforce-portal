import type { Metadata } from "next";
import { ScopeFilters } from "@/components/scope-filters";
import { DataTable } from "@/components/ui/data-table";
import { SelectField } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { requireMe } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { all } from "@/lib/db";
import { readFilters } from "@/lib/filters";
import { formatPeriod } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Timesheet } from "@/lib/types";

export const metadata: Metadata = { title: "All timesheets" };

const GROUPS: Record<string, { label: string; statuses?: string[] }> = {
  "": { label: "Any status" },
  sent: { label: "Submitted at least once" },
  pending: { label: "Waiting for approval", statuses: ["submitted", "under_review"] },
  approved: { label: "Approved", statuses: ["approved", "exported"] },
  rejected: { label: "Rejected or to correct", statuses: ["rejected", "correction_requested"] },
  draft: { label: "Draft", statuses: ["draft"] },
};

export default async function RecordsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe("team.view", "timesheets.view_all");
  const params = await searchParams;
  const filters = readFilters(params, todayIn(me.time_zone));
  const status = params.status && params.status in GROUPS ? params.status : "";
  const db = await createClient();
  let sheets = await all<Timesheet & { department_id: string | null }>((a, b) => {
    let query = db.from("timesheet_list").select("*").lte("period_start", filters.to).gte("period_end", filters.from);
    if (GROUPS[status]!.statuses) query = query.in("status", GROUPS[status]!.statuses);
    if (status === "sent") query = query.not("submitted_at", "is", null);
    if (filters.employee) query = query.eq("employee_id", filters.employee);
    if (filters.department) query = query.eq("department_id", filters.department);
    return query.order("period_start", { ascending: false }).order("id").range(a, b);
  });
  if (filters.project) {
    const used = await all<{ timesheet_id: string }>((a, b) => db.from("entry_list").select("timesheet_id").eq("project_id", filters.project).order("id").range(a, b));
    const ids = new Set(used.map((u) => u.timesheet_id));
    sheets = sheets.filter((s) => ids.has(s.id));
  }
  return (
    <>
      <PageHeader title="All timesheets" description={formatPeriod(filters.from, filters.to)} />
      <div className="mb-6">
        <ScopeFilters filters={filters} scoped>
          <SelectField label="Status" name="status" defaultValue={status} options={Object.entries(GROUPS).map(([value, g]) => ({ value, label: g.label }))} />
        </ScopeFilters>
      </div>
      <DataTable rows={sheets} empty="No timesheets match these filters."
        columns={[
          { key: "employee", label: "Employee", href: "/timesheets/{id}" }, { key: "employee_number", label: "Employee ID" }, { key: "department", label: "Department" },
          { key: "period_start", label: "Period starts", type: "date" }, { key: "period_end", label: "Ends", type: "date" },
          { key: "overtime_hours", label: "Overtime", type: "hours" }, { key: "total_hours", label: "Total", type: "hours" }, { key: "status", label: "Status", type: "status" },
        ]} />
    </>
  );
}
