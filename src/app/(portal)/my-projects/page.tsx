import type { Metadata } from "next";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { requireMe } from "@/lib/auth";
import { getAssignments, getProjects } from "@/lib/queries";

export const metadata: Metadata = { title: "My projects" };

export default async function MyProjectsPage() {
  const me = await requireMe("projects.view_assigned");
  const [projects, mine] = await Promise.all([getProjects(), me.employee_id ? getAssignments("employee_id", me.employee_id) : []]);
  const ids = new Set(mine.map((a) => a.project_id));
  return (
    <>
      <PageHeader title="My projects" />
      <DataTable rows={projects.filter((p) => ids.has(p.id))} empty="You aren't assigned to a project yet."
        columns={[
          { key: "code", label: "Project ID" }, { key: "name", label: "Project" }, { key: "client_name", label: "Client" }, { key: "manager", label: "Project manager" },
          { key: "location", label: "Location" }, { key: "start_date", label: "Starts", type: "date" }, { key: "end_date", label: "Ends", type: "date" }, { key: "status", label: "Status", type: "status" },
        ]} />
    </>
  );
}
