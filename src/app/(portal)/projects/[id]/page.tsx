import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/ui/data-table";
import { ActionButton, ActionForm, Checkbox } from "@/components/ui/form";
import { Details, PageHeader, Panel, StatusBadge } from "@/components/ui/page";
import { assignPeople, unassign } from "@/features/projects/actions";
import { ProjectForm } from "@/features/projects/project-form";
import { can, requireMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getAssignments, getPeople } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { Project } from "@/lib/types";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe("projects.manage", "projects.view_hours");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const p = await run<Project | null>(db.from("project_list").select("*").eq("id", id).maybeSingle());
  const manage = can(me, "projects.manage");
  if (!p || (!manage && p.manager_id !== me.employee_id)) notFound();
  const [assigned, people, hours] = await Promise.all([
    getAssignments("project_id", id), manage ? getPeople() : [], run<Record<string, unknown>[]>(db.rpc("project_hours", { p_project: id })),
  ]);
  const taken = new Set(assigned.map((a) => a.employee_id));
  const free = people.filter((x) => !taken.has(x.id));
  return (
    <>
      <PageHeader title={p.name} description={[p.code, p.client_name].filter(Boolean).join(", ")}><StatusBadge status={p.status} /></PageHeader>
      <div className="flex flex-col gap-6">
        <Panel title="Details"><Details items={[["Project manager", p.manager], ["Location", p.location], ["Dates", [formatDate(p.start_date), formatDate(p.end_date)].filter(Boolean).join(" to ")]]} /></Panel>
        <section>
          <h2 className="mb-1 text-lg font-semibold">Hours worked</h2>
          <p className="mb-3 text-sm text-muted-foreground">All dates. Drafts are not counted.</p>
          <DataTable rowKey="employee" rows={hours} empty="No submitted hours yet."
            columns={[
              { key: "employee", label: "Employee" }, { key: "hours", label: "Total", type: "hours" }, { key: "overtime", label: "Overtime", type: "hours" },
              { key: "billable", label: "Billable", type: "hours" }, { key: "approved", label: "Approved", type: "hours" }, { key: "last_day", label: "Last day", type: "date" },
            ]} />
        </section>
        <Panel title="Assigned employees">
          <ul className="divide-y text-sm">
            {assigned.map((a) => (
              <li key={a.employee_id} className="flex min-h-11 items-center gap-3">
                <span className="flex-1">{a.employee}</span>
                {a.employee_status === "inactive" && <StatusBadge status="inactive" />}
                {manage && <ActionButton size="sm" variant="ghost" label={`Remove ${a.employee}`} action={unassign.bind(null, id, a.employee_id)}>Remove</ActionButton>}
              </li>
            ))}
            {!assigned.length && <li className="text-muted-foreground">Nobody is assigned yet.</li>}
          </ul>
          {manage && free.length > 0 && (
            <details className="mt-4 border-t pt-4">
              <summary className="cursor-pointer text-sm font-medium text-link">Assign people</summary>
              <ActionForm key={assigned.length} action={assignPeople} submit="Assign selected" hidden={{ project_id: id }} className="mt-3">
                <div className="grid max-h-80 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">{free.map((x) => <Checkbox key={x.id} name="employee_id" value={x.id} label={x.name} />)}</div>
              </ActionForm>
            </details>
          )}
        </Panel>
        {manage && <Panel title="Edit project"><ProjectForm key={JSON.stringify(p)} project={p} /></Panel>}
      </div>
    </>
  );
}
