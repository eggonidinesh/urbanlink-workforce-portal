import { ActionForm, SelectField, TextField } from "@/components/ui/form";
import { label } from "@/lib/format";
import { getPeople, toOptions } from "@/lib/queries";
import type { Project } from "@/lib/types";
import { saveProject } from "./actions";

export async function ProjectForm({ project, stay }: { project?: Project; stay?: boolean }) {
  const people = await getPeople();
  return (
    <ActionForm action={saveProject} submit={project ? "Save project" : "Add project"} resetOnDone={!project}
      hidden={{ ...(project && { id: project.id }), ...(stay && { stay: "1" }) }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label="Project ID" name="code" defaultValue={project?.code} required />
        <TextField label="Project name" name="name" defaultValue={project?.name} required />
        <TextField label="Client name" name="client_name" defaultValue={project?.client_name ?? ""} />
        <SelectField label="Project manager" name="manager_id" empty="None" defaultValue={project?.manager_id ?? ""} options={toOptions(people)} />
        <TextField label="Project location" name="location" defaultValue={project?.location ?? ""} />
        <SelectField label="Project status" name="status" defaultValue={project?.status ?? "active"} options={["planned", "active", "on_hold", "completed"].map((k) => ({ value: k, label: label(k) }))} />
        <TextField label="Start date" name="start_date" type="date" defaultValue={project?.start_date ?? ""} />
        <TextField label="End date" name="end_date" type="date" defaultValue={project?.end_date ?? ""} />
      </div>
    </ActionForm>
  );
}
