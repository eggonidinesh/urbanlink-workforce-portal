/** Timesheet arithmetic for the editor. The database repeats every check. */
import { addDays, weekday } from "@/lib/dates";
import { formatDate } from "@/lib/format";

export type Entry = {
  work_date: string;
  project_id: string;
  work_type_id: string;
  description: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  hours: number;
  billable: boolean;
  comments: string;
};
export type OvertimeRule = "weekly" | "daily" | "none";

const minutes = (time: string) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
};
const round = (n: number) => Math.round(n * 100) / 100;
export const usesTimes = (e: Entry) => Boolean(e.start_time || e.end_time);

/** Hours for one entry. An end time before the start means the next morning. */
export function entryHours(e: Entry): number {
  if (!usesTimes(e)) return round(Number(e.hours) || 0);
  if (!e.start_time || !e.end_time) return 0;
  let span = minutes(e.end_time) - minutes(e.start_time);
  if (span < 0) span += 1440;
  return round((span - (Number(e.break_minutes) || 0)) / 60);
}

export const totalHours = (entries: Entry[]) => round(entries.reduce((sum, e) => sum + entryHours(e), 0));

/** Problems by entry index. An empty map means the timesheet can be saved. */
export function findProblems(entries: Entry[], from: string, to: string): Map<number, string> {
  const problems = new Map<number, string>();
  const add = (i: number, text: string) => { if (!problems.has(i)) problems.set(i, text); };
  const seen = new Map<string, number>();
  const spans: { i: number; start: number; end: number }[] = [];
  const perDay = new Map<string, number>();

  entries.forEach((e, i) => {
    if (e.work_date < from || e.work_date > to) add(i, "The date is outside this timesheet.");
    if (!e.project_id) add(i, "Choose a project.");
    if (!e.work_type_id) add(i, "Choose a work type.");
    if (!e.description.trim()) add(i, "Add a task description.");
    if (Number(e.break_minutes) < 0) add(i, "The break can't be negative.");
    if (usesTimes(e) && (!e.start_time || !e.end_time)) add(i, "Enter both a start and an end time.");
    else if (usesTimes(e) && e.start_time === e.end_time) add(i, "Start and end time are the same.");
    const hours = entryHours(e);
    if (hours <= 0) add(i, usesTimes(e) ? "The break is longer than the time worked." : "Enter the hours worked.");
    if (hours > 24) add(i, "An entry can't be longer than 24 hours.");

    const key = [e.work_date, e.project_id, e.work_type_id, e.description.trim().toLowerCase(), e.start_time || "00:00"].join("|");
    if (seen.has(key)) add(i, "This is a duplicate of another entry.");
    seen.set(key, i);

    if (e.start_time && e.end_time) {
      const base = Date.parse(`${e.work_date}T00:00:00Z`) / 60_000;
      const start = base + minutes(e.start_time);
      let end = base + minutes(e.end_time);
      if (end <= start) end += 1440;
      if (spans.some((s) => start < s.end && s.start < end)) add(i, "This time overlaps another entry.");
      spans.push({ i, start, end });
    }
    const day = (perDay.get(e.work_date) ?? 0) + hours;
    perDay.set(e.work_date, day);
    if (day > 24) add(i, `${formatDate(e.work_date)} adds up to more than 24 hours.`);
  });
  return problems;
}

/** Overtime preview. Hours on other timesheets are added when it is saved. */
export function overtimeHours(entries: Entry[], rule: OvertimeRule, after: number, weekStart: number): number {
  if (rule === "none") return 0;
  const buckets = new Map<string, number>();
  for (const e of entries) {
    const key = rule === "daily" ? e.work_date : addDays(e.work_date, -((weekday(e.work_date) - weekStart + 7) % 7));
    buckets.set(key, (buckets.get(key) ?? 0) + entryHours(e));
  }
  return round([...buckets.values()].reduce((sum, h) => sum + Math.max(0, h - after), 0));
}
