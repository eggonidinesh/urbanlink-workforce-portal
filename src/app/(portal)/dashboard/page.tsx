import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScopeFilters } from "@/components/scope-filters";
import { PageHeader, Panel } from "@/components/ui/page";
import { HoursChart } from "@/features/reports/charts";
import { can, requireMe } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { run } from "@/lib/db";
import { readFilters, toArgs, toQuery } from "@/lib/filters";
import { formatHours, formatNumber, formatPeriod, formatShortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

type Hours = { name?: string; period?: string; regular: number; overtime: number };
type Data = {
  employees: number; active_employees: number; hours: number; overtime: number; submitted: number; pending: number;
  approved: number; rejected: number; missing: number; by_department: Hours[]; by_project: Hours[]; weekly: Hours[]; monthly: Hours[];
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe();
  if (!me.setup_done && can(me, "settings.manage")) redirect("/setup");
  const filters = readFilters(await searchParams, todayIn(me.time_zone));
  const db = await createClient();
  const d = await run<Data>(db.rpc("dashboard", toArgs(filters)));

  const team = can(me, "team.view", "timesheets.view_all");
  const reports = can(me, "reports.view");
  const people = can(me, "employees.manage") ? "/employees" : "/team";
  const q = (extra: Record<string, string>) => toQuery(filters, extra);
  const sheets = (status: string) => (team ? `/records?${q({ status })}` : "/timesheets");
  const report = (kind: string) => (reports ? `/reports?${q({ kind })}` : "/timesheets");

  const cards: [string, string, string][] = [
    ...(team ? [["Employees", formatNumber(d.employees), people], ["Active employees", formatNumber(d.active_employees), `${people}?status=active`]] as [string, string, string][] : []),
    ["Hours worked", formatHours(d.hours), report("weekly")],
    ["Overtime hours", formatHours(d.overtime), report("overtime")],
    ["Submitted timesheets", formatNumber(d.submitted), sheets("sent")],
    ["Waiting for approval", formatNumber(d.pending), sheets("pending")],
    ["Approved timesheets", formatNumber(d.approved), sheets("approved")],
    ["Rejected or to correct", formatNumber(d.rejected), sheets("rejected")],
    ["Missing timesheets", formatNumber(d.missing), report("missing")],
  ];
  const points = (list: Hours[], name: (h: Hours) => string) => list.map((h) => ({ name: name(h), regular: Number(h.regular), overtime: Number(h.overtime) }));
  const month = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader title="Dashboard" description={`${formatPeriod(filters.from, filters.to)}. Drafts are not counted.`} />
      <ScopeFilters filters={filters} scoped={team} />
      <ul className="my-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cards.map(([name, value, href]) => (
          <li key={name}>
            <Link href={href} className="flex h-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 hover:border-link">
              <span className="text-sm text-muted-foreground">{name}</span>
              <span className="font-heading text-2xl font-semibold tabular-nums">{value}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Hours by week"><HoursChart title="Hours by week" data={points(d.weekly, (h) => formatShortDate(h.period!))} /></Panel>
        <Panel title="Hours by month"><HoursChart title="Hours by month" data={points(d.monthly, (h) => month.format(new Date(`${h.period}T00:00:00Z`)))} /></Panel>
        {team && <Panel title="Hours by department"><HoursChart horizontal title="Hours by department" data={points(d.by_department, (h) => h.name!)} /></Panel>}
        <Panel title="Hours by project"><HoursChart horizontal title="Hours by project" data={points(d.by_project, (h) => h.name ?? "Unknown")} /></Panel>
      </div>
    </>
  );
}
