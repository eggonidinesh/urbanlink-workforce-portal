-- Read models, imports and reminders.
-- Views use security_invoker and the report functions are not SECURITY DEFINER,
-- so row-level security applies: everyone gets totals for what they may see.

-- Names only, for "manager" labels and pickers. No contact or employment details.
create view public.people as
  select e.id, e.first_name || ' ' || e.last_name as name, e.status
  from public.employees e where app.is_active_user();

create view public.employee_list with (security_invoker = true) as
  select e.*, e.first_name || ' ' || e.last_name as name, d.name as department, l.name as location,
         m.name as manager, p.id as profile_id, p.active as login_active, r.role_key
  from public.employees e
  left join public.departments d on d.id = e.department_id
  left join public.locations l on l.id = e.location_id
  left join public.people m on m.id = e.manager_id
  left join public.profiles p on p.employee_id = e.id
  left join public.user_roles r on r.profile_id = p.id;

create view public.project_list with (security_invoker = true) as
  select p.*, m.name as manager,
    (select count(*) from public.project_assignments a where a.project_id = p.id)::int as people_count
  from public.projects p left join public.people m on m.id = p.manager_id;

create view public.assignment_list with (security_invoker = true) as
  select a.project_id, a.employee_id, pe.name as employee, pe.status as employee_status,
         pr.code, pr.name as project, pr.status as project_status, pr.client_name
  from public.project_assignments a
  join public.people pe on pe.id = a.employee_id
  join public.projects pr on pr.id = a.project_id;

create view public.timesheet_list with (security_invoker = true) as
  select t.*, e.first_name || ' ' || e.last_name as employee, e.employee_number, e.department_id,
         d.name as department, e.manager_id
  from public.timesheets t
  join public.employees e on e.id = t.employee_id
  left join public.departments d on d.id = e.department_id;

-- Project labels stay readable on old timesheets after someone leaves a project.
create view public.project_labels as
  select p.id, p.code, p.name from public.projects p where app.is_active_user() and (
    app.has_permission('projects.manage') or app.has_permission('timesheets.view_all') or app.assigned_to(p.id)
    or exists (select 1 from public.timesheet_entries x where x.project_id = p.id and app.can_view_timesheet(x.employee_id)));

create view public.entry_list with (security_invoker = true) as
  select x.id, x.timesheet_id, x.employee_id, x.position, x.work_date, x.project_id, x.work_type_id, x.description,
         to_char(x.start_time, 'HH24:MI') as start_time, to_char(x.end_time, 'HH24:MI') as end_time, x.break_minutes,
         x.hours, x.regular_hours, x.overtime_hours, x.billable, x.comments,
         p.code as project_code, p.name as project, w.name as work_type, t.status, t.period_start, t.period_end
  from public.timesheet_entries x
  join public.timesheets t on t.id = x.timesheet_id
  left join public.project_labels p on p.id = x.project_id
  join public.work_types w on w.id = x.work_type_id;

do $$ declare v text; begin
  foreach v in array array['people','employee_list','project_list','assignment_list','timesheet_list','project_labels','entry_list'] loop
    execute format('revoke all on public.%I from anon, authenticated', v);
    execute format('grant select on public.%I to authenticated, service_role', v);
  end loop;
end $$;

-- The period that contains a date, for the signed-in employee.
create function public.period_info(p_date date default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d date := coalesce(p_date, app.today()); p record; t record;
begin
  if not app.is_active_user() then return null; end if;
  select id, period_start, period_end into t from timesheets
    where employee_id = app.my_employee_id() and d between period_start and period_end;
  if t.id is not null then p := t; else select * into p from app.period_for(d); end if;
  return jsonb_build_object('period_start', p.period_start, 'period_end', p.period_end, 'timesheet_id', t.id,
    'deadline', app.deadline(p.period_end), 'today', app.today());
end $$;

-- Every period that ended in the range and has nothing submitted.
-- Starts with the period in which setup was completed, so earlier weeks never count.
create function app.missing(p_from date, p_to date)
returns table (employee_id uuid, period_start date, period_end date, status text)
language sql stable set search_path = public, pg_temp as $$
  with days as (select d::date as d from generate_series(p_from, least(p_to, app.today() - 1), interval '1 day') d),
  periods as (select distinct p.period_start, p.period_end from days, lateral app.period_for(days.d) p
              where p.period_end between p_from and p_to and app.deadline(p.period_end) < now()
                and p.period_end >= (select setup_completed_at::date from company_settings))
  select e.id, p.period_start, p.period_end, coalesce(t.status, 'not_started')
  from employees e cross join periods p
  left join lateral (select ts.status from timesheets ts where ts.employee_id = e.id
     and daterange(ts.period_start, ts.period_end, '[]') && daterange(p.period_start, p.period_end, '[]')
     order by ts.period_start desc limit 1) t on true
  where e.status = 'active' and e.joining_date <= p.period_end
    and coalesce(t.status, 'draft') in ('draft','rejected','correction_requested')
$$;

create function app.filtered(p_from date, p_to date, p_employee uuid, p_department uuid, p_project uuid, p_statuses text[])
returns table (employee_id uuid, employee_number text, employee text, department text, project text, project_code text,
  work_date date, hours numeric, regular numeric, overtime numeric, billable numeric, status text, timesheet_id uuid)
language sql stable set search_path = public, pg_temp as $$
  select e.id, e.employee_number, e.first_name || ' ' || e.last_name, coalesce(d.name, 'No department'),
    p.name, p.code, x.work_date, x.hours, x.regular_hours, x.overtime_hours,
    case when x.billable then x.hours else 0 end, t.status, t.id
  from timesheet_entries x
  join timesheets t on t.id = x.timesheet_id
  join employees e on e.id = x.employee_id
  left join departments d on d.id = e.department_id
  left join project_labels p on p.id = x.project_id
  where x.work_date between p_from and p_to and t.status = any(p_statuses)
    and (p_employee is null or e.id = p_employee)
    and (p_department is null or e.department_id = p_department)
    and (p_project is null or x.project_id = p_project)
$$;

create function public.dashboard(p_from date, p_to date, p_employee uuid default null,
  p_department uuid default null, p_project uuid default null) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  with f as (select * from app.filtered(p_from, p_to, p_employee, p_department, p_project,
        array['submitted','under_review','approved','exported','rejected','correction_requested'])),
  emp as (select e.* from employees e where (p_employee is null or e.id = p_employee)
        and (p_department is null or e.department_id = p_department)
        and (p_project is null or exists (select 1 from project_assignments a where a.project_id = p_project and a.employee_id = e.id))),
  ts as (select t.* from timesheets t join emp on emp.id = t.employee_id
        where t.period_start <= p_to and t.period_end >= p_from
        and (p_project is null or exists (select 1 from timesheet_entries x where x.timesheet_id = t.id and x.project_id = p_project)))
  select jsonb_build_object(
    'employees', (select count(*) from emp),
    'active_employees', (select count(*) from emp where status <> 'inactive'),
    'hours', (select coalesce(sum(hours),0) from f),
    'overtime', (select coalesce(sum(overtime),0) from f),
    'submitted', (select count(*) from ts where submitted_at is not null),
    'pending', (select count(*) from ts where status in ('submitted','under_review')),
    'approved', (select count(*) from ts where status in ('approved','exported')),
    'rejected', (select count(*) from ts where status in ('rejected','correction_requested')),
    'missing', (select count(*) from app.missing(p_from, p_to) m join emp on emp.id = m.employee_id),
    'by_department', (select coalesce(jsonb_agg(q), '[]') from (
        select department as name, sum(regular) as regular, sum(overtime) as overtime from f group by 1 order by sum(hours) desc) q),
    'by_project', (select coalesce(jsonb_agg(q), '[]') from (
        select project as name, sum(regular) as regular, sum(overtime) as overtime from f group by 1 order by sum(hours) desc limit 12) q),
    'weekly', (select coalesce(jsonb_agg(q), '[]') from (
        select app.week_start(work_date) as period, sum(regular) as regular, sum(overtime) as overtime from f group by 1 order by 1) q),
    'monthly', (select coalesce(jsonb_agg(q), '[]') from (
        select date_trunc('month', work_date)::date as period, sum(regular) as regular, sum(overtime) as overtime from f group by 1 order by 1) q))
$$;

create function public.report(p_kind text, p_from date, p_to date, p_employee uuid default null,
  p_department uuid default null, p_project uuid default null, p_approved_only boolean default false) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  r jsonb;
  v_statuses text[] := case when p_approved_only then array['approved','exported']
    else array['submitted','under_review','approved','exported','rejected','correction_requested'] end;
begin
  if p_to < p_from or p_to - p_from > 1100 then raise exception 'Choose a date range of up to three years.'; end if;
  if p_kind = 'missing' then
    select jsonb_agg(q) into r from (
      select e.employee_number, e.first_name || ' ' || e.last_name as employee, coalesce(d.name,'No department') as department,
        pe.name as manager, m.period_start, m.period_end, m.status
      from app.missing(p_from, p_to) m join employees e on e.id = m.employee_id
      left join departments d on d.id = e.department_id left join people pe on pe.id = e.manager_id
      where (p_employee is null or e.id = p_employee) and (p_department is null or e.department_id = p_department)
        and (p_project is null or exists (select 1 from project_assignments a where a.project_id = p_project and a.employee_id = e.id))
      order by m.period_start desc, 2) q;
  elsif p_kind = 'payroll' then      -- whole approved timesheets, by period end, matching mark_exported
    if not app.has_permission('reports.export') then raise exception 'You do not have permission to export payroll hours.'; end if;
    select jsonb_agg(q) into r from (
      select e.employee_number, e.first_name || ' ' || e.last_name as employee, coalesce(d.name,'No department') as department,
        t.period_start, t.period_end, t.regular_hours as regular, t.overtime_hours as overtime, t.total_hours as hours, t.status
      from timesheets t join employees e on e.id = t.employee_id left join departments d on d.id = e.department_id
      where t.status in ('approved','exported') and t.period_end between p_from and p_to
        and (p_employee is null or e.id = p_employee) and (p_department is null or e.department_id = p_department)
      order by 2, t.period_start) q;
  else
    select jsonb_agg(to_jsonb(q) - 'sort_key') into r from (
      select
        case p_kind when 'weekly' then app.week_start(f.work_date) when 'monthly' then date_trunc('month', f.work_date)::date end as period,
        case when p_kind in ('weekly','monthly','overtime','billable') then f.employee_number end as employee_number,
        case when p_kind in ('weekly','monthly','overtime','billable') then f.employee end as employee,
        case when p_kind in ('weekly','monthly','overtime','billable','department') then f.department end as department,
        case when p_kind in ('project','billable') then f.project_code end as project_code,
        case when p_kind in ('project','billable') then f.project end as project,
        count(distinct f.employee_id) as people,
        sum(f.regular) as regular, sum(f.overtime) as overtime, sum(f.billable) as billable,
        sum(f.hours) - sum(f.billable) as non_billable, sum(f.hours) as hours
      from app.filtered(p_from, p_to, p_employee, p_department, p_project, v_statuses) f
      group by 1,2,3,4,5,6
      having p_kind <> 'overtime' or sum(f.overtime) > 0
      order by 1 desc nulls last, 3, 4, 6) q;
  end if;
  return coalesce(r, '[]');
end $$;

-- Hours on one project, for its manager, who may not manage the people on it.
create function public.project_hours(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission('projects.manage') or app.has_permission('timesheets.view_all') or app.manages_project(p_project)) then
    raise exception 'You do not have access to the hours on this project.';
  end if;
  return coalesce((select jsonb_agg(q) from (
    select e.first_name || ' ' || e.last_name as employee, sum(x.hours) as hours, sum(x.overtime_hours) as overtime,
      coalesce(sum(x.hours) filter (where x.billable),0) as billable,
      coalesce(sum(x.hours) filter (where t.status in ('approved','exported')),0) as approved, max(x.work_date) as last_day
    from timesheet_entries x join timesheets t on t.id = x.timesheet_id join employees e on e.id = x.employee_id
    where x.project_id = p_project and t.status <> 'draft' group by e.id order by 2 desc) q), '[]');
end $$;

-- Imports: all rows succeed or none do -----------------------------------------------------
create function public.import_employees(p_rows jsonb, p_update boolean default false) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp as $$
declare x jsonb; n int := 0; v_dep uuid; v_loc uuid; v_id uuid; added int := 0; changed int := 0; v_mgr uuid;
begin
  if not app.has_permission('employees.manage') then raise exception 'You do not have permission to import employees.'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'Import up to 2,000 employees at a time.'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; v_dep := null; v_loc := null; v_id := null;
    if coalesce(btrim(x->>'department'),'') <> '' then
      select id into v_dep from departments where lower(name) = lower(btrim(x->>'department'));
      if v_dep is null then raise exception 'Row %: department "%" does not exist.', n, x->>'department'; end if;
    end if;
    if coalesce(btrim(x->>'location'),'') <> '' then
      select id into v_loc from locations where lower(name) = lower(btrim(x->>'location'));
      if v_loc is null then raise exception 'Row %: work location "%" does not exist.', n, x->>'location'; end if;
    end if;
    select id into v_id from employees where lower(btrim(employee_number)) = lower(btrim(x->>'employee_number'));
    if v_id is not null and not p_update then
      raise exception 'Row %: employee ID "%" already exists.', n, x->>'employee_number'; end if;
    begin
      if v_id is null then
        insert into employees (employee_number, first_name, last_name, email, department_id, designation, employment_type, joining_date, location_id, status)
        values (btrim(x->>'employee_number'), btrim(x->>'first_name'), btrim(x->>'last_name'), lower(btrim(x->>'email')), v_dep,
          nullif(btrim(x->>'designation'),''), coalesce(nullif(x->>'employment_type',''),'full_time'), (x->>'joining_date')::date, v_loc,
          coalesce(nullif(x->>'status',''),'active'));
        added := added + 1;
      else
        update employees set first_name = btrim(x->>'first_name'), last_name = btrim(x->>'last_name'), email = lower(btrim(x->>'email')),
          department_id = v_dep, designation = nullif(btrim(x->>'designation'),''),
          employment_type = coalesce(nullif(x->>'employment_type',''),'full_time'), joining_date = (x->>'joining_date')::date,
          location_id = v_loc, status = coalesce(nullif(x->>'status',''),'active') where id = v_id;
        changed := changed + 1;
      end if;
    exception when unique_violation then
      raise exception 'Row %: the email "%" is already used by another employee.', n, x->>'email';
    end;
  end loop;
  n := 0;                                   -- managers last, because they may be in the same file
  for x in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; v_mgr := null;
    if coalesce(btrim(x->>'manager'),'') <> '' then
      select id into v_mgr from employees where lower(btrim(employee_number)) = lower(btrim(x->>'manager')) or lower(email) = lower(btrim(x->>'manager')) limit 1;
      if v_mgr is null then raise exception 'Row %: reporting manager "%" was not found.', n, x->>'manager'; end if;
      if v_mgr = (select id from employees where lower(btrim(employee_number)) = lower(btrim(x->>'employee_number'))) then
        raise exception 'Row %: an employee cannot be their own manager.', n; end if;
    end if;
    update employees set manager_id = v_mgr
      where lower(btrim(employee_number)) = lower(btrim(x->>'employee_number')) and manager_id is distinct from v_mgr;
  end loop;
  return jsonb_build_object('added', added, 'changed', changed);
end $$;

create function public.import_projects(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp as $$
declare x jsonb; n int := 0; v_mgr uuid; v_id uuid; v_emp uuid; k text;
begin
  if not app.has_permission('projects.manage') then raise exception 'You do not have permission to import projects.'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Import up to 1,000 projects at a time.'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; v_mgr := null;
    if coalesce(btrim(x->>'manager'),'') <> '' then
      select id into v_mgr from employees where lower(btrim(employee_number)) = lower(btrim(x->>'manager')) or lower(email) = lower(btrim(x->>'manager')) limit 1;
      if v_mgr is null then raise exception 'Row %: project manager "%" was not found.', n, x->>'manager'; end if;
    end if;
    begin
      insert into projects (code, name, client_name, manager_id, location, start_date, end_date, status)
      values (btrim(x->>'code'), btrim(x->>'name'), nullif(btrim(x->>'client_name'),''), v_mgr, nullif(btrim(x->>'location'),''),
        nullif(x->>'start_date','')::date, nullif(x->>'end_date','')::date, coalesce(nullif(x->>'status',''),'active')) returning id into v_id;
    exception
      when unique_violation then raise exception 'Row %: project ID "%" already exists.', n, x->>'code';
      when check_violation then raise exception 'Row %: check the name, status and dates.', n;
    end;
    foreach k in array regexp_split_to_array(coalesce(x->>'employees',''), '\s*[,;]\s*') loop
      continue when btrim(k) = '';
      select id into v_emp from employees where lower(btrim(employee_number)) = lower(btrim(k)) or lower(email) = lower(btrim(k)) limit 1;
      if v_emp is null then raise exception 'Row %: assigned employee "%" was not found.', n, k; end if;
      insert into project_assignments (project_id, employee_id) values (v_id, v_emp) on conflict do nothing;
    end loop;
  end loop;
  return jsonb_build_object('added', n);
end $$;

-- Reminders: called once a day by the scheduled job ------------------------------------------
create function public.run_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; p record; n int := 0;
begin
  select * into p from app.period_for(app.today());
  if app.deadline(p.period_end) between now() and now() + interval '3 days' then
    for r in select pr.id from employees e join profiles pr on pr.employee_id = e.id and pr.active
             where e.status = 'active' and not exists (select 1 from timesheets t where t.employee_id = e.id
               and t.period_start = p.period_start and t.status not in ('draft','rejected','correction_requested')) loop
      perform app.notify(r.id, 'deadline', 'Timesheet due soon', p.period_start || ' to ' || p.period_end,
        '/timesheets/edit?date=' || p.period_start, 'deadline:' || p.period_start);
      n := n + 1;
    end loop;
  end if;
  for r in select pr.id, m.period_start, m.period_end from app.missing(app.today() - 45, app.today()) m
           join profiles pr on pr.employee_id = m.employee_id and pr.active loop
    perform app.notify(r.id, 'missing', 'Timesheet missing', r.period_start || ' to ' || r.period_end,
      '/timesheets/edit?date=' || r.period_start, 'missing:' || r.period_start);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.claim_emails(p_limit int default 50) returns table (id uuid, email text, title text, body text, link text)
language sql security definer set search_path = public, pg_temp as $$
  with picked as (select n.id from notifications n where n.email_state = 'pending' order by n.created_at limit p_limit for update skip locked)
  update notifications n set email_state = 'sending' from picked, profiles p
  where n.id = picked.id and p.id = n.recipient_id and p.email is not null
  returning n.id, p.email, n.title, n.body, n.link
$$;
create function public.finish_email(p_id uuid, p_ok boolean) returns void
language sql security definer set search_path = public, pg_temp as $$
  update notifications set email_state = case when p_ok then 'sent' else 'failed' end where id = p_id
$$;

create function public.complete_setup() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission('settings.manage') then raise exception 'You do not have permission to complete setup.'; end if;
  update company_settings set setup_completed_at = coalesce(setup_completed_at, now());
end $$;

-- Function access: nothing is callable unless listed here ---------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function app.notify(uuid,text,text,text,text,text), app.log_step(uuid,text,text), app.recalculate(uuid) from authenticated;
grant execute on function
  public.me(), public.can_manage_login(uuid), public.link_login(uuid,uuid,text), public.set_user_role(uuid,text),
  public.save_timesheet(date,jsonb), public.submit_timesheet(uuid), public.can_review_timesheet(uuid), public.start_review(uuid),
  public.decide_timesheets(uuid[],text,text), public.reopen_timesheet(uuid,text), public.mark_exported(date,date),
  public.period_info(date), public.dashboard(date,date,uuid,uuid,uuid), public.report(text,date,date,uuid,uuid,uuid,boolean),
  public.project_hours(uuid), public.import_employees(jsonb,boolean), public.import_projects(jsonb), public.complete_setup()
  to authenticated;
grant execute on function public.bootstrap_admin(uuid), public.claim_password_reset(text), public.run_reminders(),
  public.claim_emails(int), public.finish_email(uuid,boolean) to service_role;
alter default privileges in schema public revoke execute on functions from public;
