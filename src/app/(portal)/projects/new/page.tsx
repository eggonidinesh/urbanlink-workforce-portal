import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui/page";
import { ProjectForm } from "@/features/projects/project-form";
import { requireMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Add project" };

export default async function NewProjectPage() {
  await requireMe("projects.manage");
  return <><PageHeader title="Add project" /><Panel><ProjectForm /></Panel></>;
}
