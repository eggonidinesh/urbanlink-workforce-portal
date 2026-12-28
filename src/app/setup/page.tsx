import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { buttonVariants } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/form";
import { Details, Panel } from "@/components/ui/page";
import { EmployeeForm } from "@/features/employees/employee-form";
import { getImportContext } from "@/features/imports/context";
import { Importer } from "@/features/imports/importer";
import { ProjectForm } from "@/features/projects/project-form";
import { finishSetup } from "@/features/settings/actions";
import { CompanyForm, HolidayEditor, ListEditor, TimesheetSettingsForm, type Holiday } from "@/features/settings/forms";
import { can, requireMe } from "@/lib/auth";
import { DAY_NAMES } from "@/lib/dates";
import { run } from "@/lib/db";
import { logoUrl } from "@/lib/logo";
import { getEmployees, getList, getProjects, getSettings } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Set up your company" };

const STEPS = ["Company", "Departments", "Employees", "Projects", "Timesheets", "Review"];

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const me = await requireMe("settings.manage");
  const step = Math.min(STEPS.length, Math.max(1, Math.trunc(Number((await searchParams).step)) || 1));
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <Brand name={me.company_name} logoUrl={logoUrl(me.logo_path)} />
      <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">Set up your company</h1>
      <p className="mt-1.5 text-muted-foreground">Everything is saved as you go. You can change it later in Settings.</p>
      <nav aria-label="Setup steps" className="my-6 overflow-x-auto">
        <ol className="flex gap-1.5">
          {STEPS.map((name, i) => (
            <li key={name}>
              <Link href={`/setup?step=${i + 1}`} aria-current={step === i + 1 ? "step" : undefined}
                className={cn("flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap", step === i + 1 ? "bg-navy text-white" : "bg-muted text-muted-foreground hover:text-foreground")}>
                {i + 1 < step ? <Check aria-hidden="true" className="size-4" /> : <span>{i + 1}</span>}{name}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-col gap-6"><Step step={step} people={can(me, "employees.manage")} projects={can(me, "projects.manage")} /></div>
      <div className="mt-6 flex justify-between">
        {step > 1 ? <Link href={`/setup?step=${step - 1}`} className={buttonVariants({ variant: "outline" })}>Back</Link> : <span />}
        {step < STEPS.length && <Link href={`/setup?step=${step + 1}`} className={buttonVariants()}>Next: {STEPS[step]}</Link>}
      </div>
    </div>
  );
}

async function Step({ step, people, projects }: { step: number; people: boolean; projects: boolean }) {
  switch (step) {
    case 1: return <><Panel title="Company information"><CompanyForm settings={await getSettings()} /></Panel><Panel title="Office locations"><ListEditor table="locations" noun="office" items={await getList("locations", false)} /></Panel></>;
    case 2: return <Panel title="Departments" description="These are suggestions. Rename, remove or add your own."><ListEditor table="departments" noun="department" items={await getList("departments", false)} /></Panel>;
    case 3: {
      const count = (await getEmployees()).length;
      if (!people) return <Panel title="Employees">You don&apos;t have permission to manage employees.</Panel>;
      return <><Panel title="Upload employees" description={`${count} ${count === 1 ? "employee" : "employees"} so far.`}><Importer kind="employees" context={await getImportContext("employees")} /></Panel><Panel title="Or add one employee"><EmployeeForm stay /></Panel></>;
    }
    case 4: {
      const count = (await getProjects()).length;
      if (!projects) return <Panel title="Projects">You don&apos;t have permission to manage projects.</Panel>;
      return <><Panel title="Upload projects" description={`${count} ${count === 1 ? "project" : "projects"} so far.`}><Importer kind="projects" context={await getImportContext("projects")} /></Panel><Panel title="Or add one project" description="Assign people from the project's page, or in the upload file."><ProjectForm stay /></Panel></>;
    }
    case 5: {
      const db = await createClient();
      const holidays = await run<Holiday[]>(db.from("holidays").select("*").order("holiday_date").limit(200));
      return <><Panel title="Timesheets and approval"><TimesheetSettingsForm settings={await getSettings()} /></Panel><Panel title="Holiday calendar"><HolidayEditor holidays={holidays} locations={await getList("locations")} /></Panel><Panel title="Work types"><ListEditor table="work_types" noun="work type" items={await getList("work_types", false)} /></Panel></>;
    }
    default: return <Review />;
  }
}

async function Review() {
  const [s, departments, locations, types, employees, projects] = await Promise.all([getSettings(), getList("departments"), getList("locations"), getList("work_types"), getEmployees(), getProjects()]);
  const edit = (n: number) => <Link href={`/setup?step=${n}`} className="mt-4 inline-block text-sm font-medium text-link hover:underline">Change</Link>;
  const names = (list: { name: string }[]) => list.map((x) => x.name).join(", ");
  const noManager = employees.filter((e) => e.status !== "inactive" && !e.manager_id).length;
  return (
    <>
      <Panel title="Company"><Details items={[["Name", s.company_name], ["Time zone", s.time_zone.replaceAll("_", " ")], ["Offices", names(locations)], ["Working days", s.working_days.map((d) => DAY_NAMES[d]).join(", ")], ["Standard hours", `${s.standard_daily_hours} a day, ${s.standard_weekly_hours} a week`]]} />{edit(1)}</Panel>
      <Panel title="Departments"><p className="text-sm">{names(departments) || "None"}</p>{edit(2)}</Panel>
      <Panel title="Employees"><p className="text-sm">{employees.length} added.{noManager > 0 && ` ${noManager} without a reporting manager: a Super Admin will approve their timesheets.`}</p>{edit(3)}</Panel>
      <Panel title="Projects"><p className="text-sm">{projects.length} added.</p>{edit(4)}</Panel>
      <Panel title="Timesheets"><Details items={[
        ["Period", { weekly: "Weekly", biweekly: "Every two weeks", monthly: "Monthly" }[s.period_type]], ["Week starts", DAY_NAMES[s.week_start]],
        ["Deadline", `${s.deadline_days} days after the period, ${s.deadline_time.slice(0, 5)}`],
        ["Overtime", s.overtime_rule === "none" ? "Not tracked" : `After ${s.overtime_after} hours per ${s.overtime_rule === "daily" ? "day" : "week"}`],
        ["Approval", s.approval_mode === "manager" ? "Reporting manager" : "Reporting manager or HR"], ["Work types", `${types.length}`],
      ]} />{edit(5)}</Panel>
      <Panel title="Ready to launch?"><ActionForm action={finishSetup} submit={s.setup_completed_at ? "Done" : "Complete setup"} /></Panel>
    </>
  );
}
