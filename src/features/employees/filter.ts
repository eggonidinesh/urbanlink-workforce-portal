import type { Employee } from "@/lib/types";

export function filterEmployees(list: Employee[], params: URLSearchParams): Employee[] {
  const status = params.get("status");
  const department = params.get("department");
  return list.filter((e) => (!status || e.status === status) && (!department || e.department_id === department));
}
