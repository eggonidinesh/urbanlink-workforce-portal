import type { Metadata } from "next";
import { ScopeFilters } from "@/components/scope-filters";
import { DataTable } from "@/components/ui/data-table";
import { ActionButton, Checkbox, SelectField } from "@/components/ui/form";
import { PageHeader, Panel } from "@/components/ui/page";
import { markExported } from "@/features/reports/actions";
import { REPORTS, totalsRow } from "@/features/reports/definitions";
import { can, requireMe } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { run } from "@/lib/db";
import { readFilters, toArgs, toQuery } from "@/lib/filters";
import { formatHours, formatPeriod } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe("reports.view");
  const params = await searchParams;
  const kinds = Object.keys(REPORTS).filter((k) => k !== "payroll" || can(me, "reports.export"));
  const kind = kinds.includes(params.kind ?? "") ? params.kind! : "weekly";
  const report = REPORTS[kind]!;
  const approved = params.approved === "on";
  const filters = readFilters(params, todayIn(me.time_zone));
  const db = await createClient();
  const rows = await run<Record<string, unknown>[]>(db.rpc("report", { p_kind: kind, ...toArgs(filters), p_approved_only: approved }));
  const totals = totalsRow(report, rows)?.map((n, i) => (i === 0 ? "Total" : Number.isNaN(n) ? "" : formatHours(n)));
  const ready = kind === "payroll" ? rows.filter((r) => r.status === "approved").length : 0;

  return (
    <>
      <PageHeader title="Reports" />
      <ScopeFilters filters={filters} scoped>
        <SelectField label="Report" name="kind" defaultValue={kind} options={kinds.map((k) => ({ value: k, label: REPORTS[k]!.label }))} />
        {kind !== "missing" && kind !== "payroll" && <Checkbox label="Approved hours only" name="approved" defaultChecked={approved} />}
      </ScopeFilters>
      <div className="mt-8 mb-4">
        <h2 className="text-lg font-semibold">{report.label}</h2>
        <p className="text-sm text-muted-foreground">{report.description} {formatPeriod(filters.from, filters.to)}.</p>
      </div>
      {ready > 0 && (
        <Panel className="mb-4">
          <p className="mb-3 text-sm">Download the file first. After payroll has it, mark {ready === 1 ? "this timesheet" : `these ${ready} timesheets`} as exported so nobody is paid twice. This covers every employee in the date range, whatever the other filters say.</p>
          <ActionButton action={markExported.bind(null, filters.from, filters.to)} confirm="Mark all approved timesheets in this date range as exported?">Mark as exported</ActionButton>
        </Panel>
      )}
      <DataTable key={kind} rowKey="_" columns={report.columns} rows={rows} totals={totals} empty="No records for this selection."
        exportHref={`/api/export/report?${toQuery(filters, { kind, approved: approved ? "on" : "" })}`} />
    </>
  );
}
