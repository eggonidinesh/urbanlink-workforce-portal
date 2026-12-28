import { Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { FilterBar, SelectField } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { filterEmployees } from "@/features/employees/filter";
import { requireMe } from "@/lib/auth";
import { label } from "@/lib/format";
import { getEmployees, getList, toOptions } from "@/lib/queries";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe("employees.manage");
  const params = await searchParams;
  const [employees, departments] = await Promise.all([getEmployees(), getList("departments", false)]);
  const query = new URLSearchParams(Object.entries({ status: params.status ?? "", department: params.department ?? "" }).filter(([, v]) => v));
  return (
    <>
      <PageHeader title="Employees">
        <Link href="/employees/import" className={buttonVariants({ variant: "outline" })}><Upload aria-hidden="true" />Bulk upload or update</Link>
        <Link href="/employees/new" className={buttonVariants()}><Plus aria-hidden="true" />Add employee</Link>
      </PageHeader>
      <div className="mb-5">
        <FilterBar key={query.toString()}>
          <SelectField label="Department" name="department" empty="All departments" defaultValue={params.department} options={toOptions(departments)} />
          <SelectField label="Employment status" name="status" empty="Any status" defaultValue={params.status} options={["active", "on_leave", "inactive"].map((v) => ({ value: v, label: label(v) }))} />
        </FilterBar>
      </div>
      <DataTable rows={filterEmployees(employees, query)} empty="No employees match. Add one, or upload a file." exportHref={`/api/export/employees?${query}`}
        columns={[
          { key: "name", label: "Name", href: "/employees/{id}" }, { key: "employee_number", label: "Employee ID" }, { key: "email", label: "Work email" },
          { key: "department", label: "Department" }, { key: "designation", label: "Designation" }, { key: "manager", label: "Manager" }, { key: "status", label: "Status", type: "status" },
        ]} />
    </>
  );
}
