import { ActionButton, ActionForm, Checkbox, Input, SelectField, TextField } from "@/components/ui/form";
import { DAY_NAMES } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import type { Named, Settings } from "@/lib/types";
import {
  addHoliday, addListItem, removeHoliday, removeListItem, renameListItem, restoreListItem,
  saveCompany, saveNotificationSettings, saveTimesheetSettings,
} from "./actions";

const US_ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];

export function CompanyForm({ settings }: { settings: Settings }) {
  const zones = [...new Set([settings.time_zone, ...US_ZONES, ...Intl.supportedValuesOf("timeZone")])];
  return (
    <ActionForm action={saveCompany} submit="Save company details">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Company name" name="company_name" defaultValue={settings.company_name} required />
        <SelectField label="Time zone" name="time_zone" defaultValue={settings.time_zone} options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} />
        <TextField label="Standard hours per day" name="standard_daily_hours" type="number" step="0.25" min="1" max="24" defaultValue={settings.standard_daily_hours} required />
        <TextField label="Standard hours per week" name="standard_weekly_hours" type="number" step="0.25" min="1" max="168" defaultValue={settings.standard_weekly_hours} required />
        <TextField label="Replace logo" hint="PNG, JPG or WebP, up to 1 MB. Leave empty to keep the current logo." name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Working days</legend>
        <div className="flex flex-wrap gap-x-5">
          {DAY_NAMES.map((day, i) => <Checkbox key={day} label={day} name="working_days" value={i} defaultChecked={settings.working_days.includes(i)} />)}
        </div>
      </fieldset>
    </ActionForm>
  );
}

export function TimesheetSettingsForm({ settings }: { settings: Settings }) {
  return (
    <ActionForm action={saveTimesheetSettings} submit="Save timesheet settings">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Submission period" name="period_type" defaultValue={settings.period_type}
          options={[{ value: "weekly", label: "Weekly" }, { value: "biweekly", label: "Every two weeks" }, { value: "monthly", label: "Monthly" }]} />
        <SelectField label="Week starts on" name="week_start" defaultValue={settings.week_start} options={DAY_NAMES.map((d, i) => ({ value: String(i), label: d }))} />
        <TextField label="A date in the first two-week period" name="period_anchor" type="date" defaultValue={settings.period_anchor} hint="Only used for two-week periods." required />
        <SelectField label="Who can approve" name="approval_mode" defaultValue={settings.approval_mode}
          options={[{ value: "manager", label: "Reporting manager" }, { value: "manager_or_hr", label: "Reporting manager or HR" }]} hint="Super Admins can always approve. Nobody can approve their own." />
        <TextField label="Days to submit after the period ends" name="deadline_days" type="number" min="0" max="31" defaultValue={settings.deadline_days} required />
        <TextField label="Deadline time" name="deadline_time" type="time" defaultValue={settings.deadline_time.slice(0, 5)} required />
        <SelectField label="Overtime" name="overtime_rule" defaultValue={settings.overtime_rule}
          options={[{ value: "weekly", label: "Counted per week" }, { value: "daily", label: "Counted per day" }, { value: "none", label: "Not tracked" }]} hint="Check this with your payroll provider. State rules differ." />
        <TextField label="Overtime starts after (hours)" name="overtime_after" type="number" step="0.25" min="1" max="168" defaultValue={settings.overtime_after} required />
      </div>
      <Checkbox label="Track billable and non-billable hours" name="track_billable" defaultChecked={settings.track_billable} />
    </ActionForm>
  );
}

export function ListEditor({ table, items, noun }: { table: "departments" | "locations" | "work_types"; items: Named[]; noun: string }) {
  return (
    <div className="flex flex-col gap-5">
      <ActionForm action={addListItem} submit={`Add ${noun}`} hidden={{ table }} resetOnDone className="gap-3">
        <TextField label={`New ${noun}`} name="name" required maxLength={100} fieldClassName="max-w-md" />
      </ActionForm>
      <ul className="divide-y border-t">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 py-2">
            {item.active === false ? (
              <>
                <span className="flex-1 text-sm text-muted-foreground">{item.name} (hidden, still used by records)</span>
                <ActionButton size="sm" action={restoreListItem.bind(null, table, item.id)}>Restore</ActionButton>
              </>
            ) : (
              <>
                <details className="group min-w-0 flex-1">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">{item.name}</span><span className="text-link group-open:hidden">Edit</span>
                  </summary>
                  <ActionForm action={renameListItem} submit="Save" hidden={{ table, id: item.id }} className="my-2 gap-3">
                    <Input name="name" aria-label={`Name of ${item.name}`} defaultValue={item.name} required maxLength={100} className="max-w-md" />
                  </ActionForm>
                </details>
                <ActionButton size="sm" variant="ghost" label={`Remove ${item.name}`} confirm={`Remove "${item.name}"?`} action={removeListItem.bind(null, table, item.id)}>Remove</ActionButton>
              </>
            )}
          </li>
        ))}
        {!items.length && <li className="py-4 text-sm text-muted-foreground">None added yet.</li>}
      </ul>
    </div>
  );
}

export type Holiday = { id: string; holiday_date: string; name: string; location_id: string | null };

export function HolidayEditor({ holidays, locations }: { holidays: Holiday[]; locations: Named[] }) {
  const place = new Map(locations.map((l) => [l.id, l.name]));
  return (
    <div className="flex flex-col gap-5">
      <ActionForm action={addHoliday} submit="Add holiday" resetOnDone>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Date" name="holiday_date" type="date" required />
          <TextField label="Holiday" name="name" required maxLength={100} />
          <SelectField label="Applies to" name="location_id" empty="Every office" options={locations.map((l) => ({ value: l.id, label: l.name }))} />
        </div>
      </ActionForm>
      <ul className="divide-y border-t">
        {holidays.map((h) => (
          <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="w-28 shrink-0">{formatDate(h.holiday_date)}</span>
            <span className="min-w-0 flex-1 break-words">{h.name}{h.location_id && `, ${place.get(h.location_id) ?? ""}`}</span>
            <ActionButton size="sm" variant="ghost" label={`Remove ${h.name}`} action={removeHoliday.bind(null, h.id)}>Remove</ActionButton>
          </li>
        ))}
        {!holidays.length && <li className="py-4 text-sm text-muted-foreground">No holidays added yet.</li>}
      </ul>
    </div>
  );
}

const NOTIFICATIONS: [string, string][] = [
  ["deadline", "Submission deadline is close"], ["missing", "Timesheet is missing"], ["approval_request", "Timesheet waiting for approval"],
  ["decision", "Timesheet approved or rejected"], ["correction", "Correction requested"],
];

export function NotificationForm({ settings, emailReady }: { settings: Settings; emailReady: boolean }) {
  return (
    <ActionForm action={saveNotificationSettings} submit="Save notification settings">
      <table className="w-full max-w-2xl text-sm">
        <thead><tr className="border-b text-left text-muted-foreground"><th scope="col" className="py-2 font-medium">Event</th><th scope="col" className="w-20 font-medium">In app</th><th scope="col" className="w-20 font-medium">Email</th></tr></thead>
        <tbody className="divide-y">
          {NOTIFICATIONS.map(([key, name]) => (
            <tr key={key}>
              <td className="py-3 pr-3">{name}</td>
              {(["in_app", "email"] as const).map((way) => (
                <td key={way}><input type="checkbox" name={`${key}.${way}`} aria-label={`${name}, ${way === "email" ? "email" : "in app"}`} defaultChecked={settings.notification_prefs[key]?.[way] ?? way === "in_app"} className="size-4 accent-link" /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!emailReady && <p className="text-sm text-muted-foreground">Email is off until an email provider is connected. See &quot;Email&quot; in the README.</p>}
    </ActionForm>
  );
}
