import { addDays, isDate } from "@/lib/dates";

export type Filters = { from: string; to: string; employee: string; department: string; project: string };
type Params = Record<string, string | string[] | undefined> | URLSearchParams;

const read = (params: Params, key: string) => {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  return typeof v === "string" ? v : "";
};
const uuid = (v: string) => (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v) ? v : "");

/** Reads filters from the address. Defaults to the last 90 days. */
export function readFilters(params: Params, today: string): Filters {
  const to = isDate(read(params, "to")) ? read(params, "to") : today;
  const from = isDate(read(params, "from")) ? read(params, "from") : addDays(to, -89);
  return {
    from: from <= to ? from : to, to: from <= to ? to : from,
    employee: uuid(read(params, "employee")), department: uuid(read(params, "department")), project: uuid(read(params, "project")),
  };
}

export const toQuery = (f: Filters, extra: Record<string, string> = {}) =>
  new URLSearchParams(Object.entries({ ...f, ...extra }).filter(([, v]) => v)).toString();

export const toArgs = (f: Filters) => ({
  p_from: f.from, p_to: f.to, p_employee: f.employee || null, p_department: f.department || null, p_project: f.project || null,
});
