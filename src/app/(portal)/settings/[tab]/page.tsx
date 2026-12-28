import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, SelectField } from "@/components/ui/form";
import { PageHeader, Panel, Tabs } from "@/components/ui/page";
import { changeRole, savePermissions } from "@/features/settings/actions";
import { CompanyForm, HolidayEditor, ListEditor, NotificationForm, TimesheetSettingsForm, type Holiday } from "@/features/settings/forms";
import { can, requireMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { getEmployees, getList, getSettings } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const TABS = [
  ["company", "Company"], ["timesheets", "Timesheets"], ["departments", "Departments"], ["locations", "Offices"],
  ["work-types", "Work types"], ["holidays", "Holidays"], ["notifications", "Notifications"], ["permissions", "Permissions"],
] as const;

export default async function SettingsTab({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  const me = await requireMe(tab === "permissions" ? "permissions.manage" : "settings.manage");
  const tabs = TABS.filter(([key]) => key !== "permissions" || can(me, "permissions.manage"));
  if (!tabs.some(([key]) => key === tab)) notFound();
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs current={`/settings/${tab}`} items={tabs.map(([key, label]) => ({ href: `/settings/${key}`, label }))} />
      <div className="max-w-4xl"><Content tab={tab} /></div>
    </>
  );
}

async function Content({ tab }: { tab: string }) {
  switch (tab) {
    case "company": return <Panel title="Company"><CompanyForm settings={await getSettings()} /></Panel>;
    case "timesheets": return <Panel title="Timesheets and approval"><TimesheetSettingsForm settings={await getSettings()} /></Panel>;
    case "departments": return <Panel title="Departments"><ListEditor table="departments" noun="department" items={await getList("departments", false)} /></Panel>;
    case "locations": return <Panel title="Office locations"><ListEditor table="locations" noun="office" items={await getList("locations", false)} /></Panel>;
    case "work-types": return <Panel title="Work types" description="The categories employees choose from in a timesheet."><ListEditor table="work_types" noun="work type" items={await getList("work_types", false)} /></Panel>;
    case "holidays": {
      const db = await createClient();
      const holidays = await run<Holiday[]>(db.from("holidays").select("*").order("holiday_date", { ascending: false }).limit(200));
      return <Panel title="Holiday calendar" description="Holidays are marked in the timesheet editor."><HolidayEditor holidays={holidays} locations={await getList("locations")} /></Panel>;
    }
    case "notifications": return <Panel title="Notifications"><NotificationForm settings={await getSettings()} emailReady={emailConfigured} /></Panel>;
    default: return <Permissions />;
  }
}

async function Permissions() {
  const db = await createClient();
  const [roles, permissions, grants, employees] = await Promise.all([
    run<{ key: string; name: string }[]>(db.from("roles").select("*").order("position")),
    run<{ key: string; name: string }[]>(db.from("permissions").select("*").order("position")),
    run<{ role_key: string; permission_key: string }[]>(db.from("role_permissions").select("*")),
    getEmployees(),
  ]);
  const has = new Set(grants.map((g) => `${g.role_key}|${g.permission_key}`));
  const withLogin = employees.filter((e) => e.profile_id);
  return (
    <div className="flex flex-col gap-6">
      <Panel title="What each role can do" description="Super Admin always has every permission.">
        <ActionForm action={savePermissions} submit="Save permissions">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-muted-foreground"><th scope="col" className="py-2 pr-4 font-medium">Permission</th>{roles.map((r) => <th key={r.key} scope="col" className="px-3 font-medium whitespace-nowrap">{r.name}</th>)}</tr></thead>
              <tbody className="divide-y">
                {permissions.map((p) => (
                  <tr key={p.key}>
                    <td className="min-w-52 py-2.5 pr-4">{p.name}</td>
                    {roles.map((r) => (
                      <td key={r.key} className="px-3"><input type="checkbox" name="grant" value={`${r.key}|${p.key}`} disabled={r.key === "super_admin"} defaultChecked={has.has(`${r.key}|${p.key}`)} aria-label={`${r.name}: ${p.name}`} className="size-4 accent-link" /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ActionForm>
      </Panel>
      <Panel title="Change someone's role" description="People appear here once they have a login. Create logins from an employee's page.">
        <ActionForm action={changeRole} submit="Change role">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Person" name="profile_id" required empty="Choose a person" options={withLogin.map((e) => ({ value: e.profile_id!, label: `${e.name} (${roles.find((r) => r.key === e.role_key)?.name ?? "No role"})` }))} />
            <SelectField label="New role" name="role" required empty="Choose a role" options={roles.map((r) => ({ value: r.key, label: r.name }))} />
          </div>
        </ActionForm>
      </Panel>
    </div>
  );
}
