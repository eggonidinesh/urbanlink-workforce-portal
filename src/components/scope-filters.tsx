import type { ReactNode } from "react";
import { FilterBar, SelectField, TextField } from "@/components/ui/form";
import type { Filters } from "@/lib/filters";
import { getEmployees, getList, getProjects, toOptions } from "@/lib/queries";

/** Date range, employee, department and project. Lists only what the person may see. */
export async function ScopeFilters({ filters, scoped, children }: { filters: Filters; scoped: boolean; children?: ReactNode }) {
  const [employees, departments, projects] = await Promise.all([scoped ? getEmployees() : [], scoped ? getList("departments", false) : [], getProjects()]);
  return (
    <FilterBar key={JSON.stringify(filters)}>
      <TextField label="From" name="from" type="date" defaultValue={filters.from} />
      <TextField label="To" name="to" type="date" defaultValue={filters.to} />
      {scoped && <SelectField label="Employee" name="employee" empty="Everyone" defaultValue={filters.employee} options={toOptions(employees)} />}
      {scoped && <SelectField label="Department" name="department" empty="All departments" defaultValue={filters.department} options={toOptions(departments)} />}
      <SelectField label="Project" name="project" empty="All projects" defaultValue={filters.project} options={projects.map((p) => ({ value: p.id, label: `${p.code}, ${p.name}` }))} />
      {children}
    </FilterBar>
  );
}
