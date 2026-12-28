-- Who may read and change what. Everything is denied unless a policy allows it.

-- Helpers. SECURITY DEFINER so that policies can look up roles without recursion.
create function app.uid() returns uuid language sql stable
  as $$ select auth.uid() $$;               -- the only link to Supabase Auth; change here when moving to AWS

create function app.has_permission(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from profiles pr
    join user_roles ur on ur.profile_id = pr.id
    join role_permissions rp on rp.role_key = ur.role_key
    where pr.id = app.uid() and pr.active and rp.permission_key = p)
$$;

create function app.my_employee_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select employee_id from profiles where id = app.uid() and active
$$;

create function app.is_active_user() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = app.uid() and active)
$$;

create function app.manages(p_employee uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_permission('team.view') and exists (
    select 1 from employees where id = p_employee and manager_id = app.my_employee_id())
$$;

create function app.manages_project(p_project uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_permission('projects.view_hours') and exists (
    select 1 from projects where id = p_project and manager_id = app.my_employee_id())
$$;

create function app.assigned_to(p_project uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from project_assignments
    where project_id = p_project and employee_id = app.my_employee_id())
$$;

create function app.can_view_timesheet(p_employee uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_employee = app.my_employee_id()
      or app.has_permission('timesheets.view_all')
      or app.manages(p_employee)
$$;

create function app.can_review(p_employee uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_employee is distinct from app.my_employee_id() and (       -- never your own
    app.has_permission('timesheets.review_all')
    or (app.has_permission('timesheets.review') and app.manages(p_employee))
    or (app.has_permission('timesheets.view_all')
        and (select approval_mode = 'manager_or_hr' from company_settings)))
$$;

create function app.actor_name() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select coalesce(e.first_name || ' ' || e.last_name, p.email)
    from profiles p left join employees e on e.id = p.employee_id where p.id = app.uid()), 'System')
$$;

-- Row-level security ----------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['company_settings','locations','departments','work_types','holidays','employees',
    'profiles','roles','permissions','role_permissions','user_roles','projects','project_assignments',
    'export_batches','timesheets','timesheet_entries','approvals','notifications','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  -- Lists that people with "settings.manage" maintain and everyone reads.
  foreach t in array array['locations','departments','work_types','holidays'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read_all on public.%I for select to authenticated using ((select app.is_active_user()))', t);
    execute format('create policy manage on public.%I for all to authenticated using ((select app.has_permission(''settings.manage''))) with check ((select app.has_permission(''settings.manage'')))', t);
  end loop;
  foreach t in array array['roles','permissions','role_permissions'] loop
    execute format('create policy read_all on public.%I for select to authenticated using ((select app.is_active_user()))', t);
  end loop;
end $$;

grant usage on schema app to authenticated, service_role;
grant usage on all sequences in schema public to service_role;

create policy read_all on public.company_settings for select to authenticated using ((select app.is_active_user()));
create policy manage on public.company_settings for update to authenticated
  using ((select app.has_permission('settings.manage'))) with check ((select app.has_permission('settings.manage')));
grant update on public.company_settings to authenticated;

create policy read_own on public.profiles for select to authenticated using (
  id = (select app.uid()) or (select app.has_permission('employees.manage')) or (select app.has_permission('permissions.manage')));
create policy read_own on public.user_roles for select to authenticated using (
  profile_id = (select app.uid()) or (select app.has_permission('employees.manage')) or (select app.has_permission('permissions.manage')));

create policy manage on public.role_permissions for all to authenticated
  using ((select app.has_permission('permissions.manage')) and role_key <> 'super_admin')
  with check ((select app.has_permission('permissions.manage')) and role_key <> 'super_admin');
grant insert, delete on public.role_permissions to authenticated;

create policy read_permitted on public.employees for select to authenticated using (
  id = (select app.my_employee_id())
  or (select app.has_permission('employees.manage'))
  or (select app.has_permission('timesheets.view_all'))
  or (manager_id = (select app.my_employee_id()) and (select app.has_permission('team.view'))));
create policy add on public.employees for insert to authenticated with check ((select app.has_permission('employees.manage')));
create policy change on public.employees for update to authenticated
  using ((select app.has_permission('employees.manage'))) with check ((select app.has_permission('employees.manage')));
grant insert, update on public.employees to authenticated;      -- no delete: people are deactivated

create policy read_permitted on public.projects for select to authenticated using (
  (select app.has_permission('projects.manage')) or (select app.has_permission('timesheets.view_all'))
  or manager_id = (select app.my_employee_id()) or app.assigned_to(id));
create policy manage on public.projects for all to authenticated
  using ((select app.has_permission('projects.manage'))) with check ((select app.has_permission('projects.manage')));
grant insert, update, delete on public.projects to authenticated;

create policy read_permitted on public.project_assignments for select to authenticated using (
  employee_id = (select app.my_employee_id()) or (select app.has_permission('projects.manage'))
  or (select app.has_permission('employees.manage')) or app.manages(employee_id) or app.manages_project(project_id));
create policy manage on public.project_assignments for all to authenticated
  using ((select app.has_permission('projects.manage'))) with check ((select app.has_permission('projects.manage')));
grant insert, delete on public.project_assignments to authenticated;

-- Timesheets are read-only here. Every change goes through the functions in the next migration.
create policy read_permitted on public.timesheets for select to authenticated using (app.can_view_timesheet(employee_id));
create policy read_permitted on public.timesheet_entries for select to authenticated using (app.can_view_timesheet(employee_id));
create policy read_permitted on public.approvals for select to authenticated using (
  exists (select 1 from public.timesheets t where t.id = timesheet_id));   -- filtered by the timesheets policy
create policy read_permitted on public.export_batches for select to authenticated using ((select app.has_permission('reports.export')));

create policy read_own on public.notifications for select to authenticated using (recipient_id = (select app.uid()) and in_app);
create policy mark_read on public.notifications for update to authenticated
  using (recipient_id = (select app.uid())) with check (recipient_id = (select app.uid()));
grant update (read_at) on public.notifications to authenticated;
create policy read_permitted on public.audit_logs for select to authenticated using ((select app.has_permission('audit.view')));

-- Audit -----------------------------------------------------------------------
create function app.audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
begin
  if tg_op = 'UPDATE' and (o - 'updated_at') = (n - 'updated_at') then return null; end if;
  insert into audit_logs (actor_id, actor_name, action, table_name, record_id, summary, before, after)
  values (app.uid(), app.actor_name(), lower(tg_op), tg_table_name,
    coalesce(r->>'id', concat_ws('/', r->>'project_id', r->>'employee_id', r->>'profile_id', r->>'role_key', r->>'permission_key')),
    coalesce(r->>'name', nullif(concat_ws(' ', r->>'first_name', r->>'last_name'), ''), r->>'company_name', r->>'permission_key', r->>'role_key', ''),
    o, n);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['company_settings','locations','departments','work_types','holidays','employees',
    'role_permissions','user_roles','projects','project_assignments'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

create function app.no_changes() returns trigger language plpgsql as $$
begin raise exception 'This history cannot be changed.'; end $$;
create trigger add_only before update or delete on public.audit_logs for each row execute function app.no_changes();

create function app.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.employees for each row execute function app.touch();
create trigger touch before update on public.projects for each row execute function app.touch();
create trigger touch before update on public.company_settings for each row execute function app.touch();

-- Logins ------------------------------------------------------------------------
-- A new login has no role, so it can see nothing until an administrator links it.
create function app.on_auth_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
create trigger on_auth_user after insert or update of email on auth.users for each row execute function app.on_auth_user();

create function app.keep_one_super_admin() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from user_roles ur join profiles p on p.id = ur.profile_id
                 where ur.role_key = 'super_admin' and p.active) then
    raise exception 'At least one active Super Admin is required.';
  end if;
  return null;
end $$;
create trigger keep_admin after delete or update on public.user_roles for each row
  when (old.role_key = 'super_admin') execute function app.keep_one_super_admin();
create trigger keep_admin after update of active on public.profiles for each row
  when (old.active and not new.active) execute function app.keep_one_super_admin();

create function app.role_rank_ok(p_profile uuid) returns boolean   -- HR cannot touch logins of HR or Super Admin
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_permission('permissions.manage') or (app.has_permission('employees.manage') and not exists (
    select 1 from user_roles where profile_id = p_profile and role_key in ('super_admin','hr_admin')))
$$;

-- Deactivating an employee also switches off their login; reactivating restores it.
create function app.sync_login() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_profile uuid;
begin
  select id into v_profile from profiles where employee_id = new.id;
  if v_profile is null then return null; end if;
  if app.uid() is not null and not app.role_rank_ok(v_profile) then
    raise exception 'Only a Super Admin can change the status of this person.';
  end if;
  update profiles set active = (new.status <> 'inactive') where id = v_profile;
  return null;
end $$;
create trigger sync_login after update of status on public.employees for each row
  when (old.status is distinct from new.status) execute function app.sync_login();

create function public.can_manage_login(p_employee uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_permission('employees.manage') and coalesce(
    (select app.role_rank_ok(p.id) from profiles p where p.employee_id = p_employee), true)
$$;

create function public.link_login(p_user uuid, p_employee uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission('employees.manage') then raise exception 'You do not have permission to create logins.'; end if;
  if p_role in ('super_admin','hr_admin') and not app.has_permission('permissions.manage') then
    raise exception 'Only a Super Admin can give someone that role.';
  end if;
  if not exists (select 1 from profiles p join employees e on e.id = p_employee
                 where p.id = p_user and (p.employee_id is null) and lower(p.email) = lower(e.email)) then
    raise exception 'This login cannot be linked to that employee.';
  end if;
  update profiles set employee_id = p_employee where id = p_user;
  insert into user_roles values (p_user, p_role);
end $$;

create function public.set_user_role(p_profile uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission('permissions.manage') then raise exception 'Only a Super Admin can change roles.'; end if;
  insert into user_roles values (p_profile, p_role) on conflict do nothing;
  delete from user_roles where profile_id = p_profile and role_key <> p_role;
end $$;

-- Run once from the setup script, with the secret key.
create function public.bootstrap_admin(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from user_roles where role_key = 'super_admin') then
    raise exception 'A Super Admin already exists.';
  end if;
  insert into user_roles values (p_user, 'super_admin');
end $$;

create function public.claim_password_reset(p_email text) returns boolean   -- at most one every 5 minutes
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update profiles set last_reset_at = now()
  where lower(email) = lower(p_email) and active and coalesce(last_reset_at, '-infinity') < now() - interval '5 minutes';
  return found;
end $$;

-- Everything the app needs to know about the signed-in person, in one call.
create function public.me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'user_id', p.id, 'email', p.email, 'employee_id', p.employee_id,
    'name', coalesce(e.first_name || ' ' || e.last_name, p.email),
    'role', (select r.name from user_roles ur join roles r on r.key = ur.role_key where ur.profile_id = p.id order by r.position limit 1),
    'permissions', coalesce((select jsonb_agg(distinct rp.permission_key) from user_roles ur
        join role_permissions rp using (role_key) where ur.profile_id = p.id), '[]'),
    'unread', (select count(*) from notifications n where n.recipient_id = p.id and n.in_app and n.read_at is null),
    'company_name', s.company_name, 'logo_path', s.logo_path, 'time_zone', s.time_zone,
    'setup_done', s.setup_completed_at is not null)
  from profiles p left join employees e on e.id = p.employee_id cross join company_settings s
  where p.id = app.uid() and p.active
$$;
