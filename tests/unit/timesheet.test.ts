import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { entryHours, findProblems, overtimeHours, totalHours, type Entry } from "@/lib/timesheet";

const entry = (patch: Partial<Entry> = {}): Entry => ({
  work_date: "2026-11-02", project_id: "p", work_type_id: "w", description: "Task", start_time: "08:00", end_time: "16:30",
  break_minutes: 30, hours: 0, billable: true, comments: "", ...patch,
});
const manual = (hours: number, patch: Partial<Entry> = {}) => entry({ start_time: "", end_time: "", break_minutes: 0, hours, ...patch });
const problem = (...entries: Entry[]) => [...findProblems(entries, "2026-11-02", "2026-11-08").values()][0];

describe("hours", () => {
  it("subtracts the break", () => expect(entryHours(entry())).toBe(8));
  it("handles a shift that ends after midnight", () => expect(entryHours(entry({ start_time: "22:00", end_time: "06:30" }))).toBe(8));
  it("adds manual hours without rounding drift", () => expect(totalHours([manual(0.1), manual(0.2)])).toBe(0.3));
});

describe("validation", () => {
  it("accepts a normal day", () => expect(problem(entry({ end_time: "12:00", break_minutes: 0 }), entry({ start_time: "12:00", description: "Other" }))).toBeUndefined());
  it("finds overlapping times", () => expect(problem(entry(), entry({ start_time: "16:00", end_time: "17:00", description: "Other" }))).toMatch(/overlaps/));
  it("finds an overlap after midnight", () => expect(problem(entry({ start_time: "22:00", end_time: "06:00" }), entry({ work_date: "2026-11-03", start_time: "05:00", end_time: "07:00" }))).toMatch(/overlaps/));
  it("finds duplicates", () => expect(problem(manual(2), manual(3, { description: " task" }))).toMatch(/duplicate/));
  it("refuses negative hours", () => expect(problem(manual(-1))).toMatch(/hours worked/));
  it("refuses more than 24 hours in a day", () => expect(problem(manual(20), manual(5, { description: "b" }))).toMatch(/24 hours/));
  it("needs a project and a description", () => {
    expect(problem(entry({ project_id: "" }))).toMatch(/project/);
    expect(problem(entry({ description: " " }))).toMatch(/description/);
  });
  it("refuses dates outside the period", () => expect(problem(entry({ work_date: "2026-11-09" }))).toMatch(/outside/));
});

describe("overtime", () => {
  const week = ["02", "03", "04", "05", "06"].map((d) => manual(9, { work_date: `2026-11-${d}` }));
  it("counts weekly hours over the limit", () => expect(overtimeHours(week, "weekly", 40, 1)).toBe(5));
  it("counts daily hours over the limit", () => expect(overtimeHours(week, "daily", 8, 1)).toBe(5));
  it("can be switched off", () => expect(overtimeHours(week, "none", 40, 1)).toBe(0));
  it("starts again each week", () => expect(overtimeHours([...week, ...week.map((e) => ({ ...e, work_date: addDays(e.work_date, 7) }))], "weekly", 40, 1)).toBe(10));
});
