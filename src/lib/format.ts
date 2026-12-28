const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const HOURS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatDate = (d?: string | null) => (d ? DATE.format(new Date(`${d.slice(0, 10)}T00:00:00Z`)) : "");
export const formatShortDate = (d: string) => SHORT.format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
export const formatPeriod = (from: string, to: string) => `${formatShortDate(from)} to ${formatDate(to)}`;
export const formatHours = (n: number | string | null | undefined) => HOURS.format(Number(n ?? 0));
export const formatNumber = (n: number | string | null | undefined) => NUMBER.format(Number(n ?? 0));
export const formatTime = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));

export const LABELS: Record<string, string> = {
  // timesheets
  not_started: "Not started", draft: "Draft", submitted: "Submitted", under_review: "Under review",
  approved: "Approved", rejected: "Rejected", correction_requested: "Correction requested", exported: "Exported",
  // approval steps
  review_started: "Review started", reopened: "Reopened",
  // employees
  active: "Active", on_leave: "On leave", inactive: "Inactive",
  full_time: "Full-time", part_time: "Part-time", contract: "Contract", intern: "Intern",
  // projects
  planned: "Planned", on_hold: "On hold", completed: "Completed",
  // audit
  insert: "Added", update: "Changed", delete: "Removed", status: "Status changed", correction: "Corrected after approval",
  super_admin: "Super Admin", hr_admin: "HR / Admin", manager: "Manager", employee: "Employee",
};
export const label = (key?: string | null) => (key ? (LABELS[key] ?? key) : "");
