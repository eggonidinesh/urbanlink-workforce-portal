import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui/page";
import { EmployeeForm } from "@/features/employees/employee-form";
import { requireMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage() {
  await requireMe("employees.manage");
  return <><PageHeader title="Add employee" /><Panel><EmployeeForm /></Panel></>;
}
