import { ActionForm, SelectField, TextField } from "@/components/ui/form";
import { label } from "@/lib/format";
import { getList, getPeople, toOptions } from "@/lib/queries";
import type { Employee } from "@/lib/types";
import { saveEmployee } from "./actions";

const options = (keys: string[]) => keys.map((k) => ({ value: k, label: label(k) }));

export async function EmployeeForm({ employee, stay }: { employee?: Employee; stay?: boolean }) {
  const [departments, locations, people] = await Promise.all([getList("departments"), getList("locations"), getPeople()]);
  return (
    <ActionForm action={saveEmployee} submit={employee ? "Save employee" : "Add employee"} resetOnDone={!employee}
      hidden={{ ...(employee && { id: employee.id }), ...(stay && { stay: "1" }) }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label="Employee ID" name="employee_number" defaultValue={employee?.employee_number} required />
        <TextField label="First name" name="first_name" defaultValue={employee?.first_name} required />
        <TextField label="Last name" name="last_name" defaultValue={employee?.last_name} required />
        <TextField label="Work email" name="email" type="email" defaultValue={employee?.email} required />
        <SelectField label="Department" name="department_id" empty="None" defaultValue={employee?.department_id ?? ""} options={toOptions(departments)} />
        <TextField label="Designation" name="designation" defaultValue={employee?.designation ?? ""} />
        <SelectField label="Reporting manager" name="manager_id" empty="None" defaultValue={employee?.manager_id ?? ""} options={toOptions(people.filter((p) => p.id !== employee?.id))} />
        <SelectField label="Employment type" name="employment_type" defaultValue={employee?.employment_type ?? "full_time"} options={options(["full_time", "part_time", "contract", "intern"])} />
        <TextField label="Joining date" name="joining_date" type="date" defaultValue={employee?.joining_date} required />
        <SelectField label="Work location" name="location_id" empty="None" defaultValue={employee?.location_id ?? ""} options={toOptions(locations)} />
        <SelectField label="Employment status" name="status" defaultValue={employee?.status ?? "active"} options={options(["active", "on_leave", "inactive"])} />
      </div>
    </ActionForm>
  );
}
