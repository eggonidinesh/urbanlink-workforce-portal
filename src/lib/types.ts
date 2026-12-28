export type Named = { id: string; name: string; active?: boolean };
export type Person = { id: string; name: string; status: string };

export type Settings = {
  company_name: string; logo_path: string | null; time_zone: string; working_days: number[];
  standard_daily_hours: number; standard_weekly_hours: number;
  period_type: "weekly" | "biweekly" | "monthly"; week_start: number; period_anchor: string;
  deadline_days: number; deadline_time: string;
  overtime_rule: "weekly" | "daily" | "none"; overtime_after: number; track_billable: boolean;
  approval_mode: "manager" | "manager_or_hr";
  notification_prefs: Record<string, { in_app: boolean; email: boolean }>;
  setup_completed_at: string | null;
};

export type Employee = {
  id: string; employee_number: string; first_name: string; last_name: string; name: string; email: string;
  department_id: string | null; department: string | null; designation: string | null;
  manager_id: string | null; manager: string | null; employment_type: string; joining_date: string;
  location_id: string | null; location: string | null; status: string;
  profile_id: string | null; login_active: boolean | null; role_key: string | null;
};

export type Project = {
  id: string; code: string; name: string; client_name: string | null; manager_id: string | null; manager: string | null;
  location: string | null; start_date: string | null; end_date: string | null; status: string; people_count: number;
};

export type Assignment = {
  project_id: string; employee_id: string; employee: string; employee_status: string;
  code: string; project: string; project_status: string; client_name: string | null;
};

export type Timesheet = {
  id: string; employee_id: string; employee: string; employee_number: string; department: string | null; manager_id: string | null;
  period_start: string; period_end: string; status: string;
  total_hours: number; regular_hours: number; overtime_hours: number; billable_hours: number;
  submitted_at: string | null; decided_at: string | null;
};

export type EntryRow = {
  id: string; work_date: string; project_id: string; project: string | null; project_code: string | null;
  work_type_id: string; work_type: string; description: string; start_time: string | null; end_time: string | null;
  break_minutes: number; hours: number; regular_hours: number; overtime_hours: number; billable: boolean; comments: string | null;
};

export type Step = { id: number; actor_name: string; action: string; comment: string | null; created_at: string };
