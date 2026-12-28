import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui/page";
import { getImportContext } from "@/features/imports/context";
import { Importer } from "@/features/imports/importer";
import { requireMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Upload employees" };

export default async function ImportEmployeesPage() {
  await requireMe("employees.manage");
  return (
    <>
      <PageHeader title="Upload employees" description="To update people in bulk, export the list, edit it, then upload it here." />
      <Panel><Importer kind="employees" context={await getImportContext("employees")} /></Panel>
    </>
  );
}
