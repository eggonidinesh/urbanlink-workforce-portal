-- Tries to break the access and timesheet rules, then rolls everything back.
-- Run against a DEVELOPMENT database only:  psql "$DEV_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/db/rules.sql
begin;
set local client_min_messages = notice;
create schema t;
create table t.ids (k text primary key, id uuid not null);
grant usage on schema t to authenticated; grant select, insert on t.ids to authenticated;
create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where k = p $$;
create function t.login(p text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', t.id('u_' || p), 'role', 'authenticated')::text, true); end $$;
create function t.ok(p boolean, m text) returns void language plpgsql as $$ begin
  if p is not true then raise exception 'FAILED: %', m; end if; raise notice 'ok  %', m; end $$;
create function t.fails(q text, expected text, m text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then
    if sqlerrm ilike '%' || expected || '%' then raise notice 'ok  %', m; return; end if;
    raise exception 'FAILED: % (got: %)', m, sqlerrm; end;
  raise exception 'FAILED: % (was allowed)', m; end $$;
create function t.entry(d date, proj text, s text, e text, brk int, h numeric, descr text) returns jsonb language sql stable as $$
  select jsonb_build_object('work_date', d, 'project_id', t.id(proj), 'work_type_id', t.id('wt'), 'description', descr,
    'start_time', s, 'end_time', e, 'break_minutes', brk, 'hours', h, 'billable', true) $$;
grant execute on all functions in schema t to authenticated;

update company_settings set period_type='weekly', week_start=1, overtime_rule='weekly', overtime_after=40, approval_mode='manager', setup_completed_at='2026-10-01';
insert into t.ids select 'wt', id from work_types limit 1;
insert into t.ids select 'u_' || k, gen_random_uuid() from unnest(array['admin','hr','boss','ann','bob','boss2']) k;
insert into auth.users (id, email) select id, k || '@test.example' from t.ids where k like 'u\_%';
with e as (insert into employees (employee_number, first_name, last_name, email, joining_date)
  select 'T-' || k, initcap(k), 'Test', 'u_' || k || '@test.example', '2025-01-01' from unnest(array['hr','boss','ann','bob','boss2']) k returning id, employee_number)
insert into t.ids select 'e_' || substr(employee_number, 3), id from e;
update employees set manager_id = t.id('e_boss') where id in (t.id('e_ann'), t.id('e_boss2'));
update employees set manager_id = t.id('e_boss2') where id = t.id('e_bob');
update profiles p set employee_id = i2.id from t.ids i1 join t.ids i2 on i2.k = 'e_' || substr(i1.k, 3) where p.id = i1.id and i1.k like 'u\_%';
insert into user_roles select id, case when k='u_admin' then 'super_admin' when k='u_hr' then 'hr_admin' when k like 'u_boss%' then 'manager' else 'employee' end from t.ids where k like 'u\_%';
with p as (insert into projects (code, name, manager_id) values ('T-1','Test one',t.id('e_boss')),('T-2','Test two',null) returning id, code)
insert into t.ids select 'p' || right(code,1), id from p;
insert into project_assignments select t.id('p1'), id from t.ids where k in ('e_ann','e_bob','e_boss','e_hr');

set local role authenticated;
select t.login('ann');
insert into t.ids select 'ts', save_timesheet('2026-11-02', jsonb_build_array(
  t.entry('2026-11-02','p1','08:00','18:30',30,null,'Mon'), t.entry('2026-11-03','p1','08:00','18:30',30,null,'Tue'),
  t.entry('2026-11-04','p1',null,null,0,10,'Wed'), t.entry('2026-11-05','p1','22:00','06:30',30,null,'Night'), t.entry('2026-11-06','p1',null,null,0,5.5,'Fri')));
select t.ok((select total_hours=43.5 and regular_hours=40 and overtime_hours=3.5 from timesheets where id=t.id('ts')), 'hours, overnight shift and weekly overtime are calculated');
select t.ok((select overtime_hours=3.5 from timesheet_entries where description='Fri'), 'overtime lands on the last hours worked');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1','08:00','12:00',0,null,'a'), t.entry('2026-11-02','p1','11:00','13:00',0,null,'b'))), 'Row 2: this time overlaps', 'overlapping times are refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1','22:00','06:00',0,null,'a'), t.entry('2026-11-03','p1','05:00','07:00',0,null,'b'))), 'Row 2: this time overlaps', 'overlap after midnight is refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1',null,null,0,2,'Same'), t.entry('2026-11-02','p1',null,null,0,3,'same '))), 'duplicate', 'duplicate entries are refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1',null,null,0,-2,'a'))), 'more than 0', 'negative hours are refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1',null,null,0,20,'a'), t.entry('2026-11-02','p1',null,null,0,5,'b'))), 'more than 24 hours', 'over 24 hours in a day is refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-02','p2',null,null,0,2,'a'))), 'assigned to', 'unassigned project is refused');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02', jsonb_build_array(t.entry('2026-11-20','p1',null,null,0,2,'a'))), 'outside this timesheet', 'a date outside the period is refused');
select t.ok((select total_hours=43.5 from timesheets where id=t.id('ts')), 'a refused save leaves the draft untouched');
select t.fails('update timesheets set status=''approved''', 'permission denied', 'an employee cannot approve by direct update');
select t.fails('insert into timesheet_entries (hours) values (1)', 'permission denied', 'an employee cannot write entries directly');
select t.ok((select count(*)=1 from employees), 'an employee sees only their own record');
select t.ok((select count(*)=0 from audit_logs), 'an employee cannot read the audit log');
select t.fails(format('select set_user_role(%L,%L)', t.id('u_ann'),'super_admin'), 'Only a Super Admin', 'an employee cannot promote themselves');
select t.fails(format('insert into user_roles values(%L,%L)', t.id('u_ann'),'super_admin'), 'permission denied', 'or insert a role directly');
select t.fails(format('select bootstrap_admin(%L)', t.id('u_ann')), 'permission denied', 'or call the setup function');
select t.fails('select run_reminders()', 'permission denied', 'or run scheduled jobs');
select t.fails('select report(''payroll'',''2026-11-01'',''2026-11-30'')', 'permission', 'an employee cannot run the payroll report');
select submit_timesheet(t.id('ts'));
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02','[]'), 'locked', 'a submitted timesheet is locked');
select t.fails(format('select decide_timesheets(array[%L::uuid],''approved'')', t.id('ts')), 'cannot review', 'an employee cannot approve their own');

select t.login('bob');
select t.ok((select count(*)=0 from timesheets) and (select count(*)=0 from timesheet_entries) and (select count(*)=0 from approvals), 'another employee sees none of it');
select t.ok((select jsonb_array_length(report('weekly','2026-11-01','2026-11-30'))=0), 'nor through a report');
select t.fails(format('select submit_timesheet(%L)', t.id('ts')), 'not found', 'nor can they submit it');
select t.fails(format('select project_hours(%L)', t.id('p1')), 'do not have access', 'nor read project hours');
select t.login('boss2');
select t.fails(format('select decide_timesheets(array[%L::uuid],''approved'')', t.id('ts')), 'cannot review', 'a different manager cannot approve');
select t.ok((select count(*)=0 from timesheets), 'a different manager cannot see it');
select t.login('hr');
select t.ok((select count(*)=1 from timesheets), 'HR can track it');
select t.fails(format('select decide_timesheets(array[%L::uuid],''approved'')', t.id('ts')), 'cannot review', 'HR cannot approve by default');
select t.ok(not can_manage_login(t.id('e_hr')), 'HR cannot issue login links for HR or Super Admin accounts');
select t.fails(format('select set_user_role(%L,%L)', t.id('u_hr'),'super_admin'), 'Only a Super Admin', 'HR cannot promote themselves');
select t.fails('insert into role_permissions values (''hr_admin'',''permissions.manage'')', 'row-level security', 'HR cannot widen role permissions');

select t.login('boss');
select t.ok((select count(*)=1 from notifications where type='approval_request'), 'the manager was notified');
select t.fails(format('select decide_timesheets(array[%L::uuid],''rejected'','' '')', t.id('ts')), 'comment', 'rejecting needs a comment');
select start_review(t.id('ts'));
select t.ok((select status='under_review' from timesheets where id=t.id('ts')), 'opening it starts the review');
select decide_timesheets(array[t.id('ts')], 'rejected', 'Wednesday looks wrong');
select t.login('ann');
select t.ok((select count(*)=1 from notifications where type='decision' and body like '%Wednesday%'), 'the employee sees why');
select save_timesheet('2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1',null,null,0,8,'Fixed')));
select submit_timesheet(t.id('ts'));
select t.login('boss');
select decide_timesheets(array[t.id('ts')], 'approved');
select t.ok((select jsonb_array_length(project_hours(t.id('p1')))=1), 'a project manager sees project hours');
select t.login('ann');
select t.fails(format('select save_timesheet(%L,%L)','2026-11-02','[]'), 'locked', 'an approved timesheet is locked');
select t.fails(format('select reopen_timesheet(%L,''x'')', t.id('ts')), 'permission', 'an employee cannot reopen it');
select t.login('hr');
select reopen_timesheet(t.id('ts'), 'Payroll found an error');
select t.login('ann');
select save_timesheet('2026-11-02', jsonb_build_array(t.entry('2026-11-02','p1',null,null,0,7,'Corrected')));
select submit_timesheet(t.id('ts'));
select t.login('boss'); select decide_timesheets(array[t.id('ts')], 'approved');
select t.login('admin');
select t.ok((select count(*)=1 from audit_logs where action='correction' and before::text like '%Fixed%' and after::text like '%Corrected%'), 'the correction is in the audit log, before and after');
select t.login('hr');
select t.ok(mark_exported('2026-11-01','2026-11-30') = 1, 'payroll export marks it');
select t.ok((select status='exported' from timesheets where id=t.id('ts')), 'status is exported');
select t.ok((dashboard('2026-11-01','2026-11-30')->>'hours')::numeric = 7, 'the dashboard total matches the entries');
select t.ok((report('payroll','2026-11-01','2026-11-30')->0->>'hours')::numeric = 7, 'the payroll report matches too');
select t.ok(jsonb_array_length(report('missing','2026-11-02','2026-11-08')) = 4, 'the four people who submitted nothing are listed as missing');

reset role; update company_settings set setup_completed_at='2026-11-20'; set local role authenticated;
select t.ok(jsonb_array_length(report('missing','2026-11-02','2026-11-08')) = 0, 'weeks before launch never count as missing');

-- imports
select t.ok(import_employees('[{"employee_number":"T-9","first_name":"A","last_name":"B","email":"x9@test.example","department":"quality control","joining_date":"2026-01-01","manager":"T-10"},
 {"employee_number":"T-10","first_name":"C","last_name":"D","email":"x10@test.example","joining_date":"2026-01-01"}]') = '{"added":2,"changed":0}', 'import links a manager listed later in the file');
select t.fails('select import_employees(''[{"employee_number":"T-11","first_name":"A","last_name":"B","email":"x11@test.example","joining_date":"2026-01-01"},{"employee_number":"T-12","first_name":"A","last_name":"B","email":"X9@test.example","joining_date":"2026-01-01"}]'')', 'Row 2: the email', 'a duplicate email stops the import');
select t.ok((select count(*)=0 from employees where employee_number='T-11'), 'and nothing from that file is saved');

-- deactivation
update employees set status='inactive' where id=t.id('e_ann');
select t.ok((select count(*)=1 from timesheets where employee_id=t.id('e_ann')), 'history survives deactivation');
select t.fails('delete from employees', 'permission denied', 'employees cannot be deleted');
select t.login('ann');
select t.ok(me() is null and (select count(*)=0 from timesheets) and (select count(*)=0 from departments), 'a deactivated person loses access at once');
select t.login('admin');
select t.fails(format('select set_user_role(%L,''employee'')', t.id('u_admin')), 'At least one active Super Admin', 'the last Super Admin cannot be removed') where (select count(*) from user_roles where role_key='super_admin') = 1;
reset role;
select t.fails('delete from audit_logs', 'cannot be changed', 'audit history cannot be deleted, even with full database rights');
select set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
do $$ begin perform 1 from public.employees; raise exception 'FAILED: anonymous read'; exception when insufficient_privilege then raise notice 'ok  visitors who are not signed in can read nothing'; end $$;
rollback;
