"use client";

import { ArrowDown, ArrowUp, Download } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { StatusBadge } from "@/components/ui/page";
import { formatDate, formatHours, formatNumber, label as toLabel } from "@/lib/format";
import { compareValues, matchesSearch, type TableRow } from "@/lib/table";
import { cn } from "@/lib/utils";

export type Column = {
  key: string;
  label: string;
  type?: "text" | "date" | "hours" | "number" | "status" | "label";
  /** Link address, with {field} replaced from the row. */
  href?: string;
};

const PAGE = 25;
const numeric = (c: Column) => c.type === "hours" || c.type === "number";
const fill = (template: string, row: TableRow) => template.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(String(row[key] ?? "")));

function show(column: Column, value: unknown): ReactNode {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">-</span>;
  switch (column.type) {
    case "date": return formatDate(String(value));
    case "hours": return formatHours(value as number);
    case "number": return formatNumber(value as number);
    case "status": return <StatusBadge status={String(value)} />;
    case "label": return toLabel(String(value));
    default: return String(value);
  }
}

/** Search, sort and paging for any list. Rows arrive already filtered by the server. */
export function DataTable({ columns, rows, empty, exportHref, selectable, selectionBar, rowKey = "id", totals }: {
  columns: Column[];
  rows: TableRow[];
  empty: string;
  /** Adds Excel, CSV and PDF downloads. Search and sort order are passed along. */
  exportHref?: string;
  selectable?: boolean;
  selectionBar?: (ids: string[], clear: () => void) => ReactNode;
  rowKey?: string;
  totals?: string[];
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    const keys = columns.map((c) => c.key);
    const found = rows.filter((r) => matchesSearch(r, keys, query));
    return sort ? [...found].sort((a, b) => compareValues(a[sort.key], b[sort.key]) * (sort.down ? -1 : 1)) : found;
  }, [rows, columns, query, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = visible.slice(current * PAGE, (current + 1) * PAGE);
  const idOf = (r: TableRow) => String(r[rowKey]);
  // Only rows that are still listed count as selected.
  const selected = visible.map(idOf).filter((id) => picked.has(id));
  const toggle = (ids: string[], on: boolean) =>
    setPicked((old) => { const next = new Set(old); ids.forEach((id) => (on ? next.add(id) : next.delete(id))); return next; });

  const link = (format: string) => {
    const params = new URLSearchParams({ format });
    if (query) params.set("q", query);
    if (sort) { params.set("sort", sort.key); if (sort.down) params.set("dir", "desc"); }
    return `${exportHref}${exportHref!.includes("?") ? "&" : "?"}${params}`;
  };

  if (!rows.length) {
    return <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">{empty}</div>;
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input type="search" aria-label="Search this list" placeholder="Search" value={query} className="max-w-xs"
          onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        {exportHref && (
          <div className="flex items-center gap-2">
            {(["xlsx", "csv", "pdf"] as const).map((f) => (
              <a key={f} href={link(f)} download className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Download aria-hidden="true" />{f === "xlsx" ? "Excel" : f.toUpperCase()}
              </a>
            ))}
          </div>
        )}
      </div>
      {selectable && selectionBar && selected.length > 0 && selectionBar(selected, () => setPicked(new Set()))}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              {selectable && (
                <th scope="col" className="w-10 px-4 py-3">
                  <input type="checkbox" aria-label="Select all on this page" className="size-4 accent-link"
                    checked={shown.length > 0 && shown.every((r) => picked.has(idOf(r)))}
                    onChange={(e) => toggle(shown.map(idOf), e.target.checked)} />
                </th>
              )}
              {columns.map((c) => (
                <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.down ? "descending" : "ascending") : undefined}
                  className={cn("px-4 py-1.5 font-medium whitespace-nowrap", numeric(c) && "text-right")}>
                  <button type="button" className="inline-flex h-8 items-center gap-1 hover:text-foreground"
                    onClick={() => setSort((s) => ({ key: c.key, down: s?.key === c.key ? !s.down : false }))}>
                    {c.label}
                    {sort?.key === c.key && (sort.down ? <ArrowDown aria-hidden="true" className="size-3.5" /> : <ArrowUp aria-hidden="true" className="size-3.5" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r, i) => (
              <tr key={r[rowKey] ? idOf(r) : i} className="hover:bg-muted/50">
                {selectable && (
                  <td className="px-4 py-3">
                    <input type="checkbox" aria-label={`Select ${String(r[columns[0]!.key] ?? "row")}`} className="size-4 accent-link"
                      checked={picked.has(idOf(r))} onChange={(e) => toggle([idOf(r)], e.target.checked)} />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} className={cn("max-w-72 px-4 py-3 break-words", numeric(c) && "text-right font-mono tabular-nums", c.type === "date" && "whitespace-nowrap")}>
                    {c.href && r[c.key] ? <Link href={fill(c.href, r)} className="font-medium text-link hover:underline">{show(c, r[c.key])}</Link> : show(c, r[c.key])}
                  </td>
                ))}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={columns.length + (selectable ? 1 : 0)} className="px-4 py-8 text-muted-foreground">Nothing matches &quot;{query}&quot;.</td></tr>}
          </tbody>
          {totals && !query && (
            <tfoot><tr className="border-t font-semibold">
              {selectable && <td />}
              {totals.map((t, i) => <td key={i} className={cn("px-4 py-3", numeric(columns[i]!) && "text-right font-mono tabular-nums")}>{t}</td>)}
            </tr></tfoot>
          )}
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>{visible.length === 1 ? "1 record" : `${formatNumber(visible.length)} records`}</p>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
            <span>Page {current + 1} of {pages}</span>
            <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
          </div>
        )}
      </div>
    </div>
  );
}
