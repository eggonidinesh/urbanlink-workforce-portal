import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { FilterBar, SelectField, TextField } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { requireMe } from "@/lib/auth";
import { addDays, isDate } from "@/lib/dates";
import { run } from "@/lib/db";
import { formatTime, label } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit log" };

type Log = { id: number; actor_name: string; action: string; table_name: string; summary: string; before: unknown; after: unknown; created_at: string };
const PAGE = 50;
const TABLES: Record<string, string> = {
  timesheets: "Timesheets", employees: "Employees", projects: "Projects", project_assignments: "Project assignments", company_settings: "Company settings",
  departments: "Departments", locations: "Offices", work_types: "Work types", holidays: "Holidays", role_permissions: "Role permissions", user_roles: "User roles",
};

/** Only the fields that changed. Whole entry lists are shown for corrections. */
function difference(before: unknown, after: unknown): string {
  const plain = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
  if (plain(before) && plain(after)) {
    return Object.keys(after).filter((k) => k !== "updated_at" && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
      .map((k) => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`).join("\n");
  }
  return [before ? `Before:\n${JSON.stringify(before, null, 2)}` : "", after ? `After:\n${JSON.stringify(after, null, 2)}` : ""].filter(Boolean).join("\n\n");
}

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe("audit.view");
  const params = await searchParams;
  const table = params.table && params.table in TABLES ? params.table : "";
  const page = Math.max(0, Math.trunc(Number(params.page)) || 0);
  const search = (params.search ?? "").trim().slice(0, 100);
  const db = await createClient();
  let query = db.from("audit_logs").select("*").order("id", { ascending: false }).range(page * PAGE, page * PAGE + PAGE);
  if (table) query = query.eq("table_name", table);
  if (search) query = query.ilike(params.by === "person" ? "actor_name" : "summary", `%${search.replace(/[\\%_]/g, "\\$&")}%`);
  if (isDate(params.from)) query = query.gte("created_at", params.from);
  if (isDate(params.to)) query = query.lt("created_at", addDays(params.to, 1));
  const found = await run<Log[]>(query);
  const logs = found.slice(0, PAGE);
  const link = (n: number) => `?${new URLSearchParams(Object.entries({ ...params, page: String(n) }).filter((e): e is [string, string] => Boolean(e[1])))}`;

  return (
    <>
      <PageHeader title="Audit log" description="Entries can't be edited or deleted." />
      <div className="mb-5">
        <FilterBar key={JSON.stringify(params)}>
          <SelectField label="Record type" name="table" empty="Everything" defaultValue={table} options={Object.entries(TABLES).map(([value, l]) => ({ value, label: l }))} />
          <TextField label="Search" name="search" type="search" defaultValue={search} />
          <SelectField label="Search in" name="by" defaultValue={params.by} options={[{ value: "record", label: "Record name" }, { value: "person", label: "Changed by" }]} />
          <TextField label="From" name="from" type="date" defaultValue={params.from} />
          <TextField label="To" name="to" type="date" defaultValue={params.to} />
        </FilterBar>
      </div>
      <ul className="divide-y rounded-xl border bg-card text-sm">
        {logs.map((l) => (
          <li key={l.id} className="p-4">
            <p className="break-words"><span className="font-medium">{l.actor_name}</span>, {TABLES[l.table_name] ?? l.table_name}: {label(l.action).toLowerCase()}{l.summary && `, ${l.summary}`}</p>
            <p className="text-muted-foreground">{formatTime(l.created_at, me.time_zone)}</p>
            <details className="mt-1"><summary className="cursor-pointer text-link">Details</summary><pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{difference(l.before, l.after)}</pre></details>
          </li>
        ))}
        {!logs.length && <li className="p-8 text-muted-foreground">No entries match.</li>}
      </ul>
      <div className="mt-4 flex gap-2">
        {page > 0 && <Link href={link(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Newer</Link>}
        {found.length > PAGE && <Link href={link(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Older</Link>}
      </div>
    </>
  );
}
