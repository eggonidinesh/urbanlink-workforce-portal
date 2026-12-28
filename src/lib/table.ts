/** Search and sort, shared by on-screen tables and exports so they always match. */
import { label } from "@/lib/format";

export type TableRow = Record<string, unknown>;

export function matchesSearch(row: TableRow, keys: string[], query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = keys.map((k) => { const v = String(row[k] ?? ""); return `${v} ${label(v)}`; }).join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}

export function compareValues(a: unknown, b: unknown): number {
  const empty = (v: unknown) => v === null || v === undefined || v === "";
  if (empty(a) || empty(b)) return Number(empty(a)) - Number(empty(b));
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
}

export function searchAndSort(rows: TableRow[], keys: string[], params: URLSearchParams): TableRow[] {
  const found = rows.filter((r) => matchesSearch(r, keys, params.get("q") ?? ""));
  const sort = params.get("sort");
  if (!sort || !keys.includes(sort)) return found;
  const direction = params.get("dir") === "desc" ? -1 : 1;
  return found.sort((a, b) => compareValues(a[sort], b[sort]) * direction);
}
