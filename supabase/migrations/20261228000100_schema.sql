-- Tables, constraints and indexes.
create schema if not exists app;            -- internal helpers, not exposed by the API
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;

-- Company -------------------------------------------------------------------
create table public.company_settings (
  id boolean primary key default true check (id),          -- exactly one row
  company_name text not null default 'UrbanLink Networks' check (btrim(company_name) <> ''),
  logo_path text,
  time_zone text not null default 'America/Chicago',
  working_days smallint[] not null default '{1,2,3,4,5}'
    check (working_days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(working_days) > 0),
  standard_daily_hours numeric(4,2) not null default 8 check (standard_daily_hours > 0 and standard_daily_hours <= 24),
  standard_weekly_hours numeric(5,2) not null default 40 check (standard_weekly_hours > 0 and standard_weekly_hours <= 168),
  period_type text not null default 'weekly' check (period_type in ('weekly','biweekly','monthly')),
  week_start smallint not null default 1 check (week_start between 0 and 6),   -- 0 = Sunday
  period_anchor date not null default '2026-01-05',                           -- fixes which week a biweekly period starts on
  deadline_days smallint not null default 1 check (deadline_days between 0 and 31),
  deadline_time time not null default '17:00',
  overtime_rule text not null default 'weekly' check (overtime_rule in ('weekly','daily','none')),
  overtime_after numeric(5,2) not null default 40 check (overtime_after > 0),
  track_billable boolean not null default true,
  approval_mode text not null default 'manager' check (approval_mode in ('manager','manager_or_hr')),
  notification_prefs jsonb not null default '{
    "deadline":  {"in_app": true, "email": false},
    "missing":   {"in_app": true, "email": false},
    "approval_request": {"in_app": true, "email": false},
    "decision":  {"in_app": true, "email": false},
    "correction":{"in_app": true, "email": false}}',
  setup_completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true
);
create unique index locations_name_key on public.locations (lower(btrim(name)));

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true
);
create unique index departments_name_key on public.departments (lower(btrim(name)));

create table public.work_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true
);
create unique index work_types_name_key on public.work_types (lower(btrim(name)));

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null,
  name text not null check (btrim(name) <> ''),
  location_id uuid references public.locations(id) on delete cascade    -- null = every office
);
create unique index holidays_key on public.holidays
  (holiday_date, coalesce(location_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index holidays_location_idx on public.holidays (location_id);

-- People --------------------------------------------------------------------
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_number text not null check (btrim(employee_number) <> ''),
  first_name text not null check (btrim(first_name) <> ''),
  last_name text not null check (btrim(last_name) <> ''),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  department_id uuid references public.departments(id) on delete restrict,
  designation text,
  manager_id uuid references public.employees(id) on delete restrict check (manager_id <> id),
  employment_type text not null default 'full_time'
    check (employment_type in ('full_time','part_time','contract','intern')),
  joining_date date not null,
  location_id uuid references public.locations(id) on delete restrict,
  status text not null default 'active' check (status in ('active','on_leave','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index employees_number_key on public.employees (lower(btrim(employee_number)));
create unique index employees_email_key on public.employees (lower(btrim(email)));
create index employees_department_idx on public.employees (department_id);
create index employees_manager_idx on public.employees (manager_id);
create index employees_location_idx on public.employees (location_id);

-- Access --------------------------------------------------------------------
create table public.profiles (              -- one row per login
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  employee_id uuid unique references public.employees(id) on delete restrict,
  active boolean not null default true,
  last_reset_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.roles (key text primary key, name text not null, position smallint not null);
create table public.permissions (key text primary key, name text not null, position smallint not null);
create table public.role_permissions (
  role_key text not null references public.roles(key) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);
create index role_permissions_permission_idx on public.role_permissions (permission_key);
create table public.user_roles (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role_key text not null references public.roles(key) on delete restrict,
  primary key (profile_id, role_key)
);
create index user_roles_role_idx on public.user_roles (role_key);

-- Projects ------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null check (btrim(code) <> ''),
  name text not null check (btrim(name) <> ''),
  client_name text,
  manager_id uuid references public.employees(id) on delete restrict,
  location text,
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('planned','active','on_hold','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create unique index projects_code_key on public.projects (lower(btrim(code)));
create index projects_manager_idx on public.projects (manager_id);

create table public.project_assignments (
  project_id uuid not null references public.projects(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (project_id, employee_id)
);
create index project_assignments_employee_idx on public.project_assignments (employee_id);

-- Time ----------------------------------------------------------------------
create table public.export_batches (
  id uuid primary key default gen_random_uuid(),
  from_date date not null,
  to_date date not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
create index export_batches_created_by_idx on public.export_batches (created_by);

create table public.timesheets (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in
    ('draft','submitted','under_review','approved','rejected','correction_requested','exported')),
  total_hours numeric(7,2) not null default 0,
  regular_hours numeric(7,2) not null default 0,
  overtime_hours numeric(7,2) not null default 0,
  billable_hours numeric(7,2) not null default 0,
  submitted_at timestamptz,
  decided_at timestamptz,
  first_approved_at timestamptz,            -- set once; later edits are audited in full
  export_batch_id uuid references public.export_batches(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  constraint timesheets_one_per_period
    exclude using gist (employee_id with =, daterange(period_start, period_end, '[]') with &&)
);
create index timesheets_status_idx on public.timesheets (status, period_start);
create index timesheets_employee_idx on public.timesheets (employee_id, period_start desc);
create index timesheets_export_idx on public.timesheets (export_batch_id);

create table public.timesheet_entries (
  id uuid primary key default gen_random_uuid(),
  timesheet_id uuid not null references public.timesheets(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  position smallint not null default 0,
  work_date date not null,
  project_id uuid not null references public.projects(id) on delete restrict,
  work_type_id uuid not null references public.work_types(id) on delete restrict,
  description text not null check (btrim(description) <> ''),
  start_time time,
  end_time time,                            -- at or before start_time means the shift ended the next day
  break_minutes smallint not null default 0 check (break_minutes between 0 and 1439),
  hours numeric(5,2) not null check (hours > 0 and hours <= 24),
  regular_hours numeric(5,2) not null default 0 check (regular_hours >= 0),
  overtime_hours numeric(5,2) not null default 0 check (overtime_hours >= 0),
  billable boolean not null default true,
  comments text,
  worked tsrange generated always as (
    case when start_time is null then null
    else tsrange(work_date + start_time,
                 work_date + end_time + case when end_time <= start_time then interval '1 day' else interval '0' end)
    end) stored,
  check ((start_time is null) = (end_time is null)),
  constraint entries_no_overlap exclude using gist (employee_id with =, worked with &&) where (worked is not null)
);
create unique index entries_no_duplicates on public.timesheet_entries
  (timesheet_id, work_date, project_id, work_type_id, lower(btrim(description)), coalesce(start_time, '00:00'));
create index entries_date_project_idx on public.timesheet_entries (work_date, project_id);
create index entries_project_idx on public.timesheet_entries (project_id);
create index entries_work_type_idx on public.timesheet_entries (work_type_id);
create index entries_employee_date_idx on public.timesheet_entries (employee_id, work_date);

create table public.approvals (             -- add-only history of every step
  id bigint generated always as identity primary key,
  timesheet_id uuid not null references public.timesheets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  action text not null check (action in
    ('submitted','review_started','approved','rejected','correction_requested','reopened','exported')),
  comment text,
  created_at timestamptz not null default now(),
  check (action not in ('rejected','correction_requested','reopened') or btrim(coalesce(comment,'')) <> '')
);
create index approvals_timesheet_idx on public.approvals (timesheet_id, created_at);
create index approvals_actor_idx on public.approvals (actor_id);

-- System --------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('deadline','missing','approval_request','decision','correction')),
  title text not null,
  body text not null default '',
  link text not null default '/dashboard',
  dedupe_key text,
  in_app boolean not null default true,
  email_state text not null default 'none' check (email_state in ('none','pending','sending','sent','failed')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_email_idx on public.notifications (created_at) where email_state = 'pending';
create unique index notifications_dedupe_key on public.notifications (recipient_id, dedupe_key) where dedupe_key is not null;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,                            -- kept as a plain ID so history survives a deleted login
  actor_name text not null default 'System',
  action text not null,
  table_name text not null,
  record_id text not null,
  summary text not null default '',
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id);

-- Defaults ------------------------------------------------------------------
insert into public.company_settings default values;
insert into public.departments (name) values
  ('Telecom Engineering'),('Field Operations'),('GIS & Geospatial'),('Data & Technology'),
  ('Quality Control'),('Project Management'),('Human Resources'),('Administration');
insert into public.work_types (name) values
  ('HUB fielding'),('Pole fielding'),('JPA fielding'),('Buried fiber fielding'),('GIS mapping'),
  ('Photo documentation'),('Data processing'),('Data analysis'),('Quality control'),('Engineering support'),
  ('Dashboard development'),('Meetings'),('Training'),('Travel'),('Administrative work');
insert into public.roles (key, name, position) values
  ('super_admin','Super Admin',1),('hr_admin','HR / Admin',2),('manager','Manager',3),('employee','Employee',4);
insert into public.permissions (key, name, position) values
  ('timesheets.own','Fill in and submit own timesheets',1),
  ('projects.view_assigned','See assigned projects',2),
  ('team.view','See direct reports',3),
  ('timesheets.review','Approve timesheets of direct reports',4),
  ('timesheets.review_all','Approve anyone''s timesheets',5),
  ('timesheets.view_all','See everyone''s timesheets',6),
  ('timesheets.reopen','Reopen approved timesheets',7),
  ('projects.view_hours','See hours on projects they manage',8),
  ('projects.manage','Manage projects',9),
  ('employees.manage','Manage employees',10),
  ('reports.view','See reports',11),
  ('reports.export','Export approved hours for payroll',12),
  ('settings.manage','Change company settings',13),
  ('permissions.manage','Change roles and permissions',14),
  ('audit.view','See the audit log',15);
insert into public.role_permissions
  select 'super_admin', key from public.permissions
  union all select 'employee', unnest(array['timesheets.own','projects.view_assigned'])
  union all select 'manager', unnest(array['timesheets.own','projects.view_assigned','team.view',
    'timesheets.review','projects.view_hours','reports.view'])
  union all select 'hr_admin', unnest(array['timesheets.own','projects.view_assigned','timesheets.view_all',
    'timesheets.reopen','employees.manage','projects.manage','settings.manage','reports.view','reports.export']);
