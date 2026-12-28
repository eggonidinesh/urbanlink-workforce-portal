import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/ui/data-table";
import { ActionButton } from "@/components/ui/form";
import { Details, PageHeader, Panel, StatusBadge } from "@/components/ui/page";
import { setEmployeeStatus } from "@/features/employees/actions";
import { EmployeeForm } from "@/features/employees/employee-form";
import { LoginLink } from "@/features/employees/login-link";
import { can, requireMe } from "@/lib/auth";
import { monthStart, todayIn } from "@/lib/dates";
import { all, run } from "@/lib/db";
import { formatDate, formatHours, label } from "@/lib/format";
import { getAssignments } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { Employee, Timesheet } from "@/lib/types";

export const metadata: Metadata = { title: "Employee" };

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe("employees.manage", "team.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const e = await run<Employee | null>(db.from("employee_list").select("*").eq("id", id).maybeSingle());
  if (!e) notFound();
  const today = todayIn(me.time_zone);
  const manage = can(me, "employees.manage");
  const [projects, sheets, year, month, loginAllowed] = await Promise.all([
    getAssignments("employee_id", id),
    all<Timesheet>((a, b) => db.from("timesheet_list").select("*").eq("employee_id", id).order("period_start", { ascending: false }).range(a, b)),
    run<{ hours: number; overtime: number }>(db.rpc("dashboard", { p_from: `${today.slice(0, 4)}-01-01`, p_to: today, p_employee: id })),
    run<{ hours: number; overtime: number }>(db.rpc("dashboard", { p_from: monthStart(today), p_to: today, p_employee: id })),
    manage ? run<boolean>(db.rpc("can_manage_login", { p_employee: id })) : false,
  ]);
  const roles = ["employee", "manager", ...(can(me, "permissions.manage") ? ["hr_admin", "super_admin"] : [])].map((r) => ({ value: r, label: label(r) }));

  return (
    <>
      <PageHeader title={e.name} description={[e.designation, e.department].filter(Boolean).join(", ")}>
        <StatusBadge status={e.status} />
        {manage && (e.status === "inactive"
          ? <ActionButton action={setEmployeeStatus.bind(null, id, "active")}>Reactivate</ActionButton>
          : <ActionButton action={setEmployeeStatus.bind(null, id, "inactive")} confirm={`Deactivate ${e.name}? They lose access immediately. Their records stay.`}>Deactivate</ActionButton>)}
      </PageHeader>
      <div className="flex flex-col gap-6">
        <Panel title="Profile">
          <Details items={[
            ["Employee ID", e.employee_number], ["Work email", e.email], ["Department", e.department], ["Designation", e.designation],
            ["Reporting manager", e.manager], ["Employment type", label(e.employment_type)], ["Joining date", formatDate(e.joining_date)], ["Work location", e.location],
            ...(manage ? [["Login", e.profile_id ? `${label(e.role_key) || "No role"}${e.login_active ? "" : ", switched off"}` : "None"] as [string, string]] : []),
          ]} />
        </Panel>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Working hours" description="Submitted and approved timesheets.">
            <Details items={[["This month", formatHours(month.hours)], ["Overtime this month", formatHours(month.overtime)], ["This year", formatHours(year.hours)], ["Overtime this year", formatHours(year.overtime)]]} />
          </Panel>
          <Panel title="Assigned projects">
            <ul className="divide-y text-sm">
              {projects.map((p) => (
                <li key={p.project_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                  {can(me, "projects.manage", "projects.view_hours") ? <Link href={`/projects/${p.project_id}`} className="text-link hover:underline">{p.code}, {p.project}</Link> : <span>{p.code}, {p.project}</span>}
                  <StatusBadge status={p.project_status} />
                </li>
              ))}
              {!projects.length && <li className="text-muted-foreground">Not assigned to a project.</li>}
            </ul>
          </Panel>
        </div>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Timesheet history</h2>
          <DataTable rows={sheets} empty="No timesheets yet."
            columns={[
              { key: "period_start", label: "Period starts", type: "date", href: "/timesheets/{id}" }, { key: "period_end", label: "Ends", type: "date" },
              { key: "overtime_hours", label: "Overtime", type: "hours" }, { key: "total_hours", label: "Total", type: "hours" }, { key: "status", label: "Status", type: "status" },
            ]} />
        </section>
        {manage && <Panel title="Edit employee"><EmployeeForm key={JSON.stringify(e)} employee={e} /></Panel>}
        {manage && loginAllowed && e.status !== "inactive" && (
          <Panel title="Login" description={e.profile_id ? "Creates a one-time link for choosing a new password." : "Lets this employee sign in with their work email."}>
            <LoginLink employeeId={id} hasLogin={Boolean(e.profile_id)} roles={roles} />
          </Panel>
        )}
      </div>
    </>
  );
}
