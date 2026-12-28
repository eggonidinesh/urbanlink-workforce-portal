import { Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { can, requireMe } from "@/lib/auth";
import { getProjects } from "@/lib/queries";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const me = await requireMe("projects.manage", "projects.view_hours");
  const manage = can(me, "projects.manage");
  const projects = (await getProjects()).filter((p) => manage || p.manager_id === me.employee_id);
  return (
    <>
      <PageHeader title="Projects" description={manage ? undefined : "Projects you manage."}>
        {manage && <><Link href="/projects/import" className={buttonVariants({ variant: "outline" })}><Upload aria-hidden="true" />Bulk upload</Link>
          <Link href="/projects/new" className={buttonVariants()}><Plus aria-hidden="true" />Add project</Link></>}
      </PageHeader>
      <DataTable rows={projects} empty={manage ? "No projects yet. Add one, or upload a file." : "You don't manage a project yet."}
        columns={[
          { key: "code", label: "Project ID", href: "/projects/{id}" }, { key: "name", label: "Project", href: "/projects/{id}" }, { key: "client_name", label: "Client" }, { key: "manager", label: "Project manager" },
          { key: "people_count", label: "People", type: "number" }, { key: "end_date", label: "Ends", type: "date" }, { key: "status", label: "Status", type: "status" },
        ]} />
    </>
  );
}
