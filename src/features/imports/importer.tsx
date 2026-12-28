"use client";

import { Upload } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox, Input, Notice, Select } from "@/components/ui/form";
import { importEmployees } from "@/features/employees/actions";
import { importProjects } from "@/features/projects/actions";
import { applyMapping, checkRows, EMPLOYEE_FIELDS, matchColumns, PROJECT_FIELDS, type ImportContext, type Row } from "@/lib/import";
import { cn } from "@/lib/utils";

const MAX_ROWS = 2000;
const PAGE = 25;

async function readFile(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name)) {
    const Papa = (await import("papaparse")).default;
    return Papa.parse<string[]>((await file.text()).replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" }).data;
  }
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as unknown[][];
  }
  throw new Error("Choose an Excel (.xlsx) or CSV file.");
}

/** Choose a file, match its columns, fix problems, then import everything at once. */
export function Importer({ kind, context }: { kind: "employees" | "projects"; context: Omit<ImportContext, "allowUpdate"> }) {
  const fields = kind === "employees" ? EMPLOYEE_FIELDS : PROJECT_FIELDS;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [sheet, setSheet] = useState<{ name: string; headers: string[]; data: unknown[][] } | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [rows, setRows] = useState<Row[] | null>(null);
  const [allowUpdate, setAllowUpdate] = useState(false);
  const [onlyBad, setOnlyBad] = useState(false);
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const problems = useMemo(() => (rows ? checkRows(kind, rows, { ...context, allowUpdate }) : []), [rows, kind, context, allowUpdate]);
  const badCount = problems.filter((p) => Object.keys(p).length).length;
  const listed = (rows ?? []).map((_, i) => i).filter((i) => !onlyBad || Object.keys(problems[i] ?? {}).length > 0);
  const pages = Math.max(1, Math.ceil(listed.length / PAGE));
  const current = Math.min(page, pages - 1);

  async function choose(file?: File) {
    if (!file) return;
    setMessage(null); setRows(null); setSheet(null);
    try {
      if (file.size > 5_000_000) throw new Error("The file is larger than 5 MB.");
      const [first, ...rest] = await readFile(file);
      const data = rest.filter((r) => r.some((c) => String(c ?? "").trim()));
      const headers = (first ?? []).map((h) => String(h ?? "").trim());
      if (!data.length) throw new Error("The file has no rows under the headings.");
      if (data.length > MAX_ROWS) throw new Error(`Import up to ${MAX_ROWS} rows at a time.`);
      setSheet({ name: file.name, headers, data });
      setMapping(matchColumns(headers, fields));
    } catch (error) {
      const text = error instanceof Error && /^(Choose|The file|Import)/.test(error.message) ? error.message : "This file could not be read. Save it again as .xlsx or .csv and retry.";
      setMessage({ ok: false, text });
    }
  }

  const missing = fields.filter((f) => f.required && mapping[f.key] === undefined);
  const edit = (row: number, key: string, value: string) => setRows((old) => old!.map((r, i) => (i === row ? { ...r, [key]: value } : r)));

  function submit() {
    start(async () => {
      const result = kind === "employees" ? await importEmployees(rows!, allowUpdate) : await importProjects(rows!);
      setMessage({ ok: result.ok, text: result.ok ? `Import complete: ${result.message}` : `Nothing was imported. ${result.error}` });
      if (result.ok) { setRows(null); setSheet(null); }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      {!rows && (
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void choose(e.dataTransfer.files[0]); }}
          className={cn("flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-input p-6", over && "border-link bg-accent")}
        >
          <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Choose a file to import" tabIndex={-1}
            onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          <Button onClick={() => input.current?.click()}><Upload aria-hidden="true" />Choose file</Button>
          <a href={`/api/templates/${kind}`} download className={buttonVariants({ variant: "outline" })}>Download template</a>
          <p className="w-full text-sm text-muted-foreground">{sheet ? `${sheet.name}: ${sheet.data.length} rows found.` : "Or drag an Excel (.xlsx) or CSV file here."}</p>
        </div>
      )}

      {sheet && !rows && (
        <section>
          <h3 className="font-semibold">Match the columns</h3>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Check that each field uses the right column from your file.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((f) => (
              <label key={f.key} className="text-sm font-medium">
                {f.label}{f.required && " (required)"}
                <Select className="mt-1.5 font-normal" value={mapping[f.key] ?? ""} onChange={(e) => {
                  const next = { ...mapping };
                  if (e.target.value === "") delete next[f.key]; else next[f.key] = Number(e.target.value);
                  setMapping(next);
                }}>
                  <option value="">Not in my file</option>
                  {sheet.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </Select>
              </label>
            ))}
          </div>
          {missing.length > 0 && <p className="mt-4 text-sm text-destructive">Match these first: {missing.map((f) => f.label).join(", ")}.</p>}
          <Button className="mt-4" disabled={missing.length > 0} onClick={() => { setRows(applyMapping(sheet.data, mapping, fields)); setPage(0); }}>Preview records</Button>
        </section>
      )}

      {rows && (
        <section className="flex flex-col gap-4">
          <Notice tone={badCount ? "error" : "success"}>
            {badCount ? `${badCount} of ${rows.length} rows need attention. Fix them here, or remove the row.` : `All ${rows.length} rows are ready to import.`}
          </Notice>
          <div className="flex flex-wrap gap-x-6">
            <Checkbox label="Show only rows with problems" checked={onlyBad} onChange={(e) => { setOnlyBad(e.target.checked); setPage(0); }} />
            {kind === "employees" && <Checkbox label="Update employees whose ID already exists (replaces every field)" checked={allowUpdate} onChange={(e) => setAllowUpdate(e.target.checked)} />}
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="text-sm">
              <thead><tr className="border-b bg-muted text-left"><th scope="col" className="px-3 py-2 font-medium">Row</th>{fields.map((f) => <th key={f.key} scope="col" className="px-2 font-medium whitespace-nowrap">{f.label}</th>)}<th /></tr></thead>
              <tbody className="divide-y">
                {listed.slice(current * PAGE, (current + 1) * PAGE).map((i) => (
                  <tr key={i} className="align-top">
                    <td className="px-3 py-3.5 text-muted-foreground">{i + 1}</td>
                    {fields.map((f) => {
                      const bad = problems[i]?.[f.key];
                      const common = { "aria-label": `Row ${i + 1}, ${f.label}`, "aria-invalid": Boolean(bad), className: "h-9" };
                      const value = rows[i]![f.key] ?? "";
                      return (
                        <td key={f.key} className="min-w-40 px-2 py-2">
                          {f.options && (value === "" || value in f.options)
                            ? <Select {...common} value={value} onChange={(e) => edit(i, f.key, e.target.value)}><option value="">Default</option>{Object.entries(f.options).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Select>
                            : <Input {...common} value={value} onChange={(e) => edit(i, f.key, e.target.value)} />}
                          {bad && <p className="mt-1 text-xs text-destructive">{bad}</p>}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2"><Button variant="ghost" size="sm" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</Button></td>
                  </tr>
                ))}
                {!listed.length && <tr><td colSpan={fields.length + 2} className="p-4 text-muted-foreground">No rows to show.</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={!current} onClick={() => setPage(current - 1)}>Previous</Button>
              Page {current + 1} of {pages}
              <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending || badCount > 0 || !rows.length} onClick={submit}>{pending ? "Importing..." : `Import ${rows.length} ${rows.length === 1 ? "record" : "records"}`}</Button>
            <Button variant="outline" disabled={pending} onClick={() => setRows(null)}>Back to columns</Button>
          </div>
        </section>
      )}
    </div>
  );
}
