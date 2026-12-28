import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui/page";
import { getImportContext } from "@/features/imports/context";
import { Importer } from "@/features/imports/importer";
import { requireMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Upload projects" };

export default async function ImportProjectsPage() {
  await requireMe("projects.manage");
  return <><PageHeader title="Upload projects" /><Panel><Importer kind="projects" context={await getImportContext("projects")} /></Panel></>;
}
