-- Timesheet rules. These functions are the only way to change a timesheet.
set search_path = public, extensions;

create function app.week_start(d date) returns date
language sql stable set search_path = public, pg_temp as $$
  select d - ((extract(dow from d)::int - week_start + 7) % 7) from company_settings
$$;

create function app.period_for(d date, out period_start date, out period_end date)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s company_settings;
begin
  select * into s from company_settings;
  if s.period_type = 'monthly' then
    period_start := date_trunc('month', d)::date;
    period_end := (period_start + interval '1 month' - interval '1 day')::date;
  else
    period_start := app.week_start(d);
    if s.period_type = 'biweekly' then
      if abs((period_start - app.week_start(s.period_anchor)) / 7) % 2 = 1 then period_start := period_start - 7; end if;
      period_end := period_start + 13;
    else
      period_end := period_start + 6;
    end if;
  end if;
end $$;

create function app.today() returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone time_zone)::date from company_settings
$$;

create function app.deadline(p_end date) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select ((p_end + deadline_days) + deadline_time) at time zone time_zone from company_settings
$$;

-- Defence in depth: even privileged code cannot edit a locked timesheet.
create function app.guard_entries() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_status text;
begin
  select status into v_status from timesheets where id = coalesce(new.timesheet_id, old.timesheet_id);
  if v_status is not null and v_status not in ('draft','rejected','correction_requested') then
    raise exception 'This timesheet is locked.';
  end if;
  return coalesce(new, old);
end $$;
create trigger guard before insert or update or delete on public.timesheet_entries
  for each row execute function app.guard_entries();

-- Splits hours into regular and overtime in the order they were worked.
-- Weekly overtime also counts hours that sit on a neighbouring timesheet (monthly periods).
create function app.recalculate(p_timesheet uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s company_settings; t timesheets;
begin
  select * into s from company_settings;
  select * into t from timesheets where id = p_timesheet;
  with running as (
    select e.id, e.timesheet_id, e.hours,
      sum(e.hours) over (
        partition by case when s.overtime_rule = 'daily' then e.work_date else app.week_start(e.work_date) end
        order by e.work_date, e.start_time nulls last, e.position, e.id) as so_far
    from timesheet_entries e
    where e.employee_id = t.employee_id
      and e.work_date between app.week_start(t.period_start) and app.week_start(t.period_end) + 6
  ), split as (
    select id, hours, case when s.overtime_rule = 'none' then 0
      else least(hours, greatest(0, so_far - s.overtime_after)) end as ot
    from running where timesheet_id = p_timesheet
  )
  update timesheet_entries e set overtime_hours = split.ot, regular_hours = split.hours - split.ot
  from split where split.id = e.id;

  update timesheets set (total_hours, regular_hours, overtime_hours, billable_hours) = (
    select coalesce(sum(hours),0), coalesce(sum(regular_hours),0), coalesce(sum(overtime_hours),0),
           coalesce(sum(hours) filter (where billable),0)
    from timesheet_entries where timesheet_id = p_timesheet), updated_at = now()
  where id = p_timesheet;
end $$;

create function app.notify(p_profile uuid, p_type text, p_title text, p_body text, p_link text, p_key text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare pref jsonb;
begin
  select notification_prefs -> p_type into pref from company_settings;
  if p_profile is null or not (coalesce((pref->>'in_app')::boolean, true) or coalesce((pref->>'email')::boolean, false)) then return; end if;
  insert into notifications (recipient_id, type, title, body, link, dedupe_key, in_app, email_state)
  values (p_profile, p_type, p_title, p_body, p_link, p_key, coalesce((pref->>'in_app')::boolean, true),
          case when coalesce((pref->>'email')::boolean, false) then 'pending' else 'none' end)
  on conflict do nothing;
end $$;

create function app.log_step(p_timesheet uuid, p_action text, p_comment text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into approvals (timesheet_id, actor_id, actor_name, action, comment)
  values (p_timesheet, app.uid(), app.actor_name(), p_action, nullif(btrim(p_comment), ''));
$$;

create function app.audit_timesheet() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into audit_logs (actor_id, actor_name, action, table_name, record_id, summary, before, after)
  select app.uid(), app.actor_name(), 'status', 'timesheets', new.id::text,
    e.first_name || ' ' || e.last_name || ', ' || new.period_start || ' to ' || new.period_end,
    jsonb_build_object('status', old.status, 'total_hours', old.total_hours),
    jsonb_build_object('status', new.status, 'total_hours', new.total_hours)
  from employees e where e.id = new.employee_id;
  return null;
end $$;
create trigger audit after update of status on public.timesheets for each row
  when (old.status is distinct from new.status) execute function app.audit_timesheet();

-- Employee: save every entry of a period in one step --------------------------------
create function public.save_timesheet(p_date date, p_entries jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_emp uuid := app.my_employee_id();
  t timesheets; p record; x jsonb; n int := 0; v_hours numeric; v_before jsonb; v_minutes numeric;
  v_start time; v_end time; v_break int; v_day date; v_project uuid;
begin
  if v_emp is null or not app.has_permission('timesheets.own') then
    raise exception 'Your login is not linked to an employee record, so it cannot hold a timesheet.';
  end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 200 then
    raise exception 'A timesheet can hold up to 200 entries.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_emp::text, 0));     -- one save at a time per person
  select * into t from timesheets where employee_id = v_emp and p_date between period_start and period_end;
  if not found then
    select * into p from app.period_for(p_date);
    if p.period_start > app.today() + 31 then raise exception 'That period is too far in the future.'; end if;
    begin
      insert into timesheets (employee_id, period_start, period_end) values (v_emp, p.period_start, p.period_end) returning * into t;
    exception when exclusion_violation then
      raise exception 'This period overlaps a timesheet you already have. Ask an administrator, because the submission period was changed.';
    end;
  end if;
  if t.status not in ('draft','rejected','correction_requested') then
    raise exception 'This timesheet is locked because it was already submitted.';
  end if;

  select jsonb_agg(to_jsonb(e) - 'worked' order by work_date, position) into v_before from timesheet_entries e where timesheet_id = t.id;
  delete from timesheet_entries where timesheet_id = t.id;

  for x in select * from jsonb_array_elements(p_entries) loop
    n := n + 1;
    v_day := (x->>'work_date')::date;
    v_project := (x->>'project_id')::uuid;
    v_start := nullif(x->>'start_time','')::time;
    v_end := nullif(x->>'end_time','')::time;
    v_break := coalesce((x->>'break_minutes')::int, 0);
    if v_day is null or v_day not between t.period_start and t.period_end then
      raise exception 'Row %: the date is outside this timesheet.', n; end if;
    if btrim(coalesce(x->>'description','')) = '' then raise exception 'Row %: add a task description.', n; end if;
    if not exists (select 1 from project_assignments a join projects pr on pr.id = a.project_id
                   where a.employee_id = v_emp and a.project_id = v_project and pr.status in ('active','on_hold','completed')) then
      raise exception 'Row %: choose a project you are assigned to.', n; end if;
    if not exists (select 1 from work_types where id = (x->>'work_type_id')::uuid) then
      raise exception 'Row %: choose a work type.', n; end if;
    if (v_start is null) <> (v_end is null) then raise exception 'Row %: enter both a start and an end time.', n; end if;
    if v_start is not null then
      if v_start = v_end then raise exception 'Row %: start and end time are the same.', n; end if;
      v_minutes := extract(epoch from (v_end - v_start)) / 60;
      if v_minutes < 0 then v_minutes := v_minutes + 1440; end if;
      v_hours := round((v_minutes - v_break) / 60, 2);
    else
      v_hours := round((x->>'hours')::numeric, 2); v_break := 0;
    end if;
    if v_break < 0 or v_hours is null or v_hours <= 0 or v_hours > 24 then
      raise exception 'Row %: hours must be more than 0 and no more than 24.', n; end if;
    begin
      insert into timesheet_entries (timesheet_id, employee_id, position, work_date, project_id, work_type_id, description,
        start_time, end_time, break_minutes, hours, billable, comments)
      values (t.id, v_emp, n, v_day, v_project, (x->>'work_type_id')::uuid, btrim(x->>'description'),
        v_start, v_end, v_break, v_hours, coalesce((x->>'billable')::boolean, true), nullif(btrim(x->>'comments'), ''));
    exception
      when exclusion_violation then raise exception 'Row %: this time overlaps another entry.', n;
      when unique_violation then raise exception 'Row %: this is a duplicate of another entry.', n;
    end;
  end loop;

  if exists (select 1 from timesheet_entries where employee_id = v_emp and timesheet_id = t.id group by work_date having sum(hours) > 24) then
    raise exception 'One day adds up to more than 24 hours.';
  end if;

  perform app.recalculate(t.id);
  if t.first_approved_at is not null then       -- a correction after approval: keep both versions
    insert into audit_logs (actor_id, actor_name, action, table_name, record_id, summary, before, after)
    select app.uid(), app.actor_name(), 'correction', 'timesheets', t.id::text,
      'Entries changed after approval, ' || t.period_start || ' to ' || t.period_end, v_before,
      (select jsonb_agg(to_jsonb(e) - 'worked' order by work_date, position) from timesheet_entries e where timesheet_id = t.id);
  end if;
  return t.id;
end $$;

create function public.submit_timesheet(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timesheets; e employees; r record; v_found boolean := false;
begin
  select * into t from timesheets where id = p_id for update;
  if not found or t.employee_id is distinct from app.my_employee_id() then raise exception 'Timesheet not found.'; end if;
  if t.status not in ('draft','rejected','correction_requested') then raise exception 'This timesheet was already submitted.'; end if;
  if t.total_hours <= 0 then raise exception 'Add at least one entry before submitting.'; end if;
  if t.period_start > app.today() then raise exception 'This period has not started yet.'; end if;
  perform app.recalculate(p_id);
  update timesheets set status = 'submitted', submitted_at = now(), decided_at = null, updated_at = now() where id = p_id;
  perform app.log_step(p_id, 'submitted', null);
  select * into e from employees where id = t.employee_id;
  for r in select id from profiles where employee_id = e.manager_id and active loop
    v_found := true;
    perform app.notify(r.id, 'approval_request', e.first_name || ' ' || e.last_name || ' submitted a timesheet',
      t.period_start || ' to ' || t.period_end || ', ' || t.total_hours || ' hours', '/timesheets/' || p_id);
  end loop;
  if not v_found then       -- nobody to approve: tell the Super Admins
    for r in select p.id from profiles p join user_roles ur on ur.profile_id = p.id
             where ur.role_key = 'super_admin' and p.active and p.employee_id is distinct from e.id loop
      perform app.notify(r.id, 'approval_request', e.first_name || ' ' || e.last_name || ' submitted a timesheet and has no manager with a login',
        t.period_start || ' to ' || t.period_end || ', ' || t.total_hours || ' hours', '/timesheets/' || p_id);
    end loop;
  end if;
end $$;

-- Manager ------------------------------------------------------------------------------
create function public.can_review_timesheet(p_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select app.can_review(employee_id) from timesheets where id = p_id), false)
$$;

create function public.start_review(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timesheets;
begin
  select * into t from timesheets where id = p_id for update;
  if not found or not app.can_review(t.employee_id) then raise exception 'You cannot review this timesheet.'; end if;
  if t.status <> 'submitted' then return; end if;
  update timesheets set status = 'under_review', updated_at = now() where id = p_id;
  perform app.log_step(p_id, 'review_started', null);
end $$;

create function public.decide_timesheets(p_ids uuid[], p_decision text, p_comment text default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timesheets; n int := 0; v_profile uuid;
begin
  if p_decision not in ('approved','rejected','correction_requested') then raise exception 'Unknown decision.'; end if;
  if p_decision <> 'approved' and btrim(coalesce(p_comment,'')) = '' then
    raise exception 'Write a comment so the employee knows what to change.';
  end if;
  for t in select * from timesheets where id = any(p_ids) order by id for update loop
    if not app.can_review(t.employee_id) then raise exception 'You cannot review one of these timesheets.'; end if;
    if t.status not in ('submitted','under_review') then
      raise exception 'One of these timesheets is no longer waiting for approval. Refresh the page.';
    end if;
    update timesheets set status = p_decision, decided_at = now(), updated_at = now(),
      first_approved_at = case when p_decision = 'approved' then coalesce(first_approved_at, now()) else first_approved_at end
      where id = t.id;
    perform app.log_step(t.id, p_decision, p_comment);
    select id into v_profile from profiles where employee_id = t.employee_id and active;
    perform app.notify(v_profile, case when p_decision = 'correction_requested' then 'correction' else 'decision' end,
      case p_decision when 'approved' then 'Timesheet approved' when 'rejected' then 'Timesheet rejected' else 'Correction requested' end,
      t.period_start || ' to ' || t.period_end || coalesce(': ' || nullif(btrim(p_comment),''), ''), '/timesheets/' || t.id);
    n := n + 1;
  end loop;
  if n <> cardinality(p_ids) then raise exception 'One of these timesheets was not found.'; end if;
  return n;
end $$;

create function public.reopen_timesheet(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timesheets; v_profile uuid;
begin
  if not app.has_permission('timesheets.reopen') then raise exception 'You do not have permission to reopen timesheets.'; end if;
  if btrim(coalesce(p_reason,'')) = '' then raise exception 'Give a reason for reopening.'; end if;
  select * into t from timesheets where id = p_id for update;
  if not found then raise exception 'Timesheet not found.'; end if;
  if t.employee_id = app.my_employee_id() then raise exception 'Someone else must reopen your own timesheet.'; end if;
  if t.status not in ('approved','exported') then raise exception 'Only approved timesheets can be reopened.'; end if;
  update timesheets set status = 'correction_requested', export_batch_id = null, updated_at = now() where id = p_id;
  perform app.log_step(p_id, 'reopened', p_reason);
  select id into v_profile from profiles where employee_id = t.employee_id and active;
  perform app.notify(v_profile, 'correction', 'Approved timesheet reopened',
    t.period_start || ' to ' || t.period_end || ': ' || btrim(p_reason), '/timesheets/' || p_id);
end $$;

-- Payroll: marks approved timesheets that END in the range as exported -------------------
create function public.mark_exported(p_from date, p_to date) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_batch uuid; t record; n int := 0;
begin
  if not app.has_permission('reports.export') then raise exception 'You do not have permission to export payroll hours.'; end if;
  for t in select id from timesheets where status = 'approved' and period_end between p_from and p_to for update loop
    if v_batch is null then
      insert into export_batches (from_date, to_date, created_by) values (p_from, p_to, app.uid()) returning id into v_batch;
    end if;
    update timesheets set status = 'exported', export_batch_id = v_batch, updated_at = now() where id = t.id;
    perform app.log_step(t.id, 'exported', null);
    n := n + 1;
  end loop;
  return n;
end $$;
