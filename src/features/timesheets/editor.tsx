"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Notice, SelectField, TextField } from "@/components/ui/form";
import { DAY_NAMES, eachDay, weekday } from "@/lib/dates";
import { formatHours, formatShortDate } from "@/lib/format";
import { entryHours, findProblems, overtimeHours, totalHours, type Entry, type OvertimeRule } from "@/lib/timesheet";
import { cn } from "@/lib/utils";
import { copyPrevious, saveTimesheet } from "./actions";

type Item = Entry & { key: number; byTime: boolean };
type Option = { value: string; label: string };
let nextKey = 1;
const toItem = (e: Entry): Item => ({ ...e, key: nextKey++, byTime: Boolean(e.start_time) });
const toEntry = (i: Item): Entry => ({
  work_date: i.work_date, project_id: i.project_id, work_type_id: i.work_type_id, description: i.description,
  start_time: i.byTime ? i.start_time : "", end_time: i.byTime ? i.end_time : "",
  break_minutes: i.byTime ? Number(i.break_minutes) || 0 : 0, hours: i.byTime ? 0 : Number(i.hours) || 0,
  billable: i.billable, comments: i.comments,
});

export function TimesheetEditor({ from, to, initial, projects, workTypes, holidays, workingDays, today, trackBillable, overtime }: {
  from: string; to: string; initial: Entry[]; projects: Option[]; workTypes: Option[];
  holidays: Record<string, string>; workingDays: number[]; today: string; trackBillable: boolean;
  overtime: { rule: OvertimeRule; after: number; weekStart: number };
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(() => initial.map(toItem));
  const [dirty, setDirty] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  // By day first, so row numbers match what the server reports.
  const ordered = useMemo(() => [...items].sort((a, b) => a.work_date.localeCompare(b.work_date) || a.key - b.key), [items]);
  const entries = useMemo(() => ordered.map(toEntry), [ordered]);
  const problems = useMemo(() => findProblems(entries, from, to), [entries, from, to]);
  const total = totalHours(entries);
  const over = overtimeHours(entries, overtime.rule, overtime.after, overtime.weekStart);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (key: number, patch: Partial<Item>) => {
    setItems((old) => old.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    setDirty(true); setMessage(null);
  };
  const add = (work_date: string) => {
    const last = ordered.filter((i) => i.work_date <= work_date).at(-1);
    setItems((old) => [...old, {
      ...toItem({ work_date, project_id: last?.project_id ?? (projects.length === 1 ? projects[0]!.value : ""), work_type_id: last?.work_type_id ?? "",
        description: "", start_time: "", end_time: "", break_minutes: 0, hours: 0, billable: last?.billable ?? true, comments: "" }),
      byTime: last?.byTime ?? true,
    }]);
    setDirty(true); setMessage(null);
  };

  function save(submit: boolean) {
    if (problems.size) {
      setShowProblems(true);
      setMessage({ ok: false, text: `${problems.size} ${problems.size === 1 ? "entry needs" : "entries need"} attention. The problem is shown under each one.` });
      return;
    }
    if (submit && !entries.length) { setMessage({ ok: false, text: "Add at least one entry before submitting." }); return; }
    if (submit && !window.confirm(`Submit ${formatHours(total)} hours for approval? You can't edit the timesheet while it is being reviewed.`)) return;
    start(async () => {
      const result = await saveTimesheet(from, entries, submit).catch(() => ({ ok: false as const, error: "Could not reach the server. Your entries are still here. Try again." }));
      setMessage({ ok: result.ok, text: result.ok ? (result.message ?? "Saved.") : result.error });
      if (result.ok) {
        setDirty(false); setShowProblems(false);
        if (submit && result.data) router.push(`/timesheets/${result.data.id}`);
      }
    });
  }

  function copy() {
    if (items.length && !window.confirm("Replace the entries on this page with the previous timesheet?")) return;
    start(async () => {
      const result = await copyPrevious(from, to);
      if (!result.ok) { setMessage({ ok: false, text: result.error }); return; }
      const known = new Set(projects.map((p) => p.value));
      setItems(result.data!.map((e) => toItem({ ...e, project_id: known.has(e.project_id) ? e.project_id : "" })));
      setDirty(true);
      setMessage({ ok: true, text: "Copied. Check the hours, then save." });
    });
  }

  if (!projects.length) {
    return <Notice>You aren&apos;t assigned to any active project yet. Ask your manager or administrator to assign you.</Notice>;
  }

  return (
    <div>
      <div className="mb-4"><Button variant="outline" disabled={pending} onClick={copy}>Copy previous timesheet</Button></div>
      <div className="flex flex-col gap-3">
        {eachDay(from, to).map((day) => {
          const list = ordered.filter((i) => i.work_date === day);
          const off = !workingDays.includes(weekday(day));
          return (
            <section key={day} aria-label={`${DAY_NAMES[weekday(day)]}, ${formatShortDate(day)}`} className={cn("rounded-xl border bg-card", day === today && "border-link")}>
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <h2 className={cn("text-sm font-semibold", off && !list.length && "text-muted-foreground")}>{DAY_NAMES[weekday(day)]}, {formatShortDate(day)}</h2>
                {holidays[day] && <span className="text-sm text-warning">{holidays[day]}</span>}
                <span className="ml-auto font-mono text-sm tabular-nums">{list.length ? formatHours(totalHours(list.map(toEntry))) : ""}</span>
                <Button variant="ghost" size="sm" className="text-link" aria-label={`Add entry on ${DAY_NAMES[weekday(day)]}, ${formatShortDate(day)}`} onClick={() => add(day)}><Plus aria-hidden="true" />Add</Button>
              </header>
              {list.map((item) => {
                const problem = showProblems ? problems.get(ordered.indexOf(item)) : undefined;
                return (
                  <div key={item.key} role="group" aria-label={`Entry ${ordered.indexOf(item) + 1}`} className="border-t p-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                      <SelectField fieldClassName="lg:col-span-4" label="Project" empty="Choose a project" options={projects} value={item.project_id} onChange={(e) => change(item.key, { project_id: e.target.value })} />
                      <SelectField fieldClassName="lg:col-span-3" label="Work type" empty="Choose a work type" options={workTypes} value={item.work_type_id} onChange={(e) => change(item.key, { work_type_id: e.target.value })} />
                      <TextField fieldClassName="sm:col-span-2 lg:col-span-5" label="Task description" value={item.description} maxLength={1000} onChange={(e) => change(item.key, { description: e.target.value })} />
                      <SelectField fieldClassName="lg:col-span-2" label="Enter by" value={item.byTime ? "time" : "hours"} options={[{ value: "time", label: "Start and end" }, { value: "hours", label: "Hours" }]}
                        onChange={(e) => change(item.key, { byTime: e.target.value === "time", hours: entryHours(toEntry(item)) })} />
                      {item.byTime ? (
                        <>
                          <TextField fieldClassName="lg:col-span-2" label="Start" type="time" value={item.start_time} onChange={(e) => change(item.key, { start_time: e.target.value })} />
                          <TextField fieldClassName="lg:col-span-2" label="End" type="time" value={item.end_time} onChange={(e) => change(item.key, { end_time: e.target.value })} />
                          <TextField fieldClassName="lg:col-span-2" label="Break (minutes)" type="number" min="0" step="1" value={item.break_minutes || ""} placeholder="0" onChange={(e) => change(item.key, { break_minutes: Math.trunc(Number(e.target.value)) })} />
                        </>
                      ) : (
                        <TextField fieldClassName="lg:col-span-2" label="Hours" type="number" min="0" max="24" step="0.25" value={item.hours || ""} onChange={(e) => change(item.key, { hours: Number(e.target.value) })} />
                      )}
                      <TextField fieldClassName={cn("sm:col-span-2", item.byTime ? "lg:col-span-4" : "lg:col-span-8")} label="Comments (optional)" value={item.comments} maxLength={1000} onChange={(e) => change(item.key, { comments: e.target.value })} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                      {trackBillable && <Checkbox label="Billable" checked={item.billable} onChange={(e) => change(item.key, { billable: e.target.checked })} />}
                      <span className="text-sm text-muted-foreground">Total <span className="font-mono text-foreground tabular-nums">{formatHours(Math.max(0, entryHours(toEntry(item))))}</span></span>
                      <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { setItems((old) => old.filter((i) => i.key !== item.key)); setDirty(true); setMessage(null); }}>Remove</Button>
                    </div>
                    {problem && <p role="alert" className="mt-1 text-sm text-destructive">{problem}</p>}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-0 z-5 -mx-4 mt-4 border-t bg-card px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {message && <div className="mb-3"><Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice></div>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <dl className="flex gap-6 text-sm">
            {([["Regular", total - over], ...(overtime.rule === "none" ? [] : [["Overtime", over]]), ["Total", total]] as [string, number][]).map(([name, value]) => (
              <div key={name}><dt className="text-muted-foreground">{name}</dt><dd className="font-mono text-base font-semibold tabular-nums">{formatHours(value)}</dd></div>
            ))}
          </dl>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/timesheets" className="px-2 text-sm text-muted-foreground hover:text-foreground max-sm:sr-only">{dirty ? "Leave without saving" : "Back to list"}</Link>
            <Button variant="outline" disabled={pending} onClick={() => save(false)}>{pending ? "Saving..." : "Save draft"}</Button>
            <Button disabled={pending} onClick={() => save(true)}>Submit</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
