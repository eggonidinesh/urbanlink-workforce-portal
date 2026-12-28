# Architecture and plan

The schema is in `supabase/migrations`. Phases 1 to 8 are built; Phase 9 is
[going live](DEPLOY.md).

## 1. Overview

```mermaid
flowchart LR
  B[Browser] --> N[Next.js on Vercel]
  N -->|user session| R[Row-level security]
  R --> P[(Supabase Postgres)]
  N --> A[Supabase Auth]
  N --> S[Supabase Storage: logo]
  P -->|scheduled jobs| P
  N -.optional.-> E[Email provider]
```

One application and one database.

- **Access is enforced in Postgres.** Every request carries the user's session and
  row-level security decides which rows it can touch. Page checks are for
  usability.
- **Workflow is enforced in Postgres.** Status changes run through database
  functions that check the permission, change the status, record the approval and
  write the audit entry in one transaction.
- **Mutations** use Next.js server actions with server-side validation. **Exports**
  use route handlers.
- **Secret key:** used only to invite users, in server-only code.

### Moving to AWS later

Migrations are plain SQL. Supabase-specific code stays in `src/lib/supabase` and
each feature's query files. Postgres can move to RDS and the app to a container.
Auth is the largest piece of work: the policies read the user's ID through one SQL
function, so only that function changes.

## 2. Database schema

```mermaid
erDiagram
  profiles ||--o| employees : "is"
  profiles ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  departments ||--o{ employees : contains
  locations ||--o{ employees : "works at"
  employees ||--o{ employees : manages
  employees ||--o{ projects : "manages project"
  employees ||--o{ project_assignments : assigned
  projects ||--o{ project_assignments : has
  employees ||--o{ timesheets : owns
  timesheets ||--o{ timesheet_entries : contains
  projects ||--o{ timesheet_entries : "booked to"
  work_types ||--o{ timesheet_entries : categorises
  timesheets ||--o{ approvals : "decided by"
  export_batches ||--o{ timesheets : includes
  profiles ||--o{ notifications : receives
```

`company_settings`, `holidays` and `audit_logs` stand alone.

| Table | Main columns | Rules |
|---|---|---|
| `profiles` | id (Supabase auth user), employee_id, active | One per login |
| `roles`, `permissions`, `role_permissions`, `user_roles` | keys and links | Editable by Super Admin. The last Super Admin cannot be removed |
| `company_settings` | name, logo path, time zone, working days, standard hours, period type, week start, deadline, overtime rule, setup completed | Exactly one row |
| `locations`, `departments`, `work_types` | name, active | Unique names. Deactivated, not deleted, once used |
| `holidays` | date, name, location (optional) | Unique date per location |
| `employees` | employee number, names, email, department, designation, manager, type, joining date, location, status | Unique number and email, ignoring case. Nobody manages themselves. Never deleted |
| `projects` | code, name, client, manager, location, dates, status | Unique code. End date not before start date |
| `project_assignments` | project, employee, dates | Unique pair |
| `timesheets` | employee, period start and end, status, totals, submitted at | One per employee per period |
| `timesheet_entries` | date, project, work type, description, start, end, break, hours, regular, overtime, billable, comments | Hours above 0 and at most 24. No overlapping times. No duplicates. Date inside the period |
| `approvals` | timesheet, actor, action, comment, time | Add-only. Comment required to reject or request a correction |
| `export_batches` | type, date range, created by, time | Records which timesheets went to payroll |
| `notifications` | recipient, type, link, read at | Readable by the recipient only |
| `audit_logs` | actor, action, table, record, before, after, time | Add-only, written by the database |

Foreign keys are indexed, as are `timesheets(status, period_start)` and
`timesheet_entries(work_date, project_id)`, which the dashboard and reports use.

### Who can read what

| Data | Employee | Manager | HR / Admin | Super Admin |
|---|---|---|---|---|
| Own profile and timesheets | Yes | Yes | Yes | Yes |
| Timesheets of direct reports | No | Yes | Yes | Yes |
| All employees and timesheets | No | No | Yes | Yes |
| Hours on projects | No | Those they manage | Yes | Yes |
| Settings | No | No | Yes | Yes |
| Permissions, audit log | No | No | No | Yes |

HR also manages projects and settings, as the owner decided. Permissions and the audit
log stay with Super Admin. All of this can be changed under Settings > Permissions.

## 3. Timesheet workflow

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: employee submits
  Submitted --> UnderReview: manager opens
  UnderReview --> Approved: approve
  UnderReview --> Rejected: reject with comment
  UnderReview --> CorrectionRequested: ask for a fix
  Submitted --> Approved: bulk approve
  Rejected --> Submitted: employee resubmits
  CorrectionRequested --> Submitted: employee resubmits
  Approved --> Exported: payroll export
  Approved --> CorrectionRequested: authorised reopening
```

- "Correction requested" is an addition to the original workflow. It keeps a simple
  fix separate from a formal rejection.
- Employees can edit only in Draft, Rejected and Correction requested.
- Reopening an approved timesheet needs a reason and is recorded in the audit log.
- Nobody can approve their own timesheet.

## 4. Pages

| Route | Access | Phase |
|---|---|---|
| `/login`, `/forgot-password`, `/auth/confirm` | Public | 2 |
| `/setup` | HR, Super Admin | 3 |
| `/settings` | HR, Super Admin (permissions: Super Admin) | 3 |
| `/employees`, `/employees/[id]`, `/employees/import` | HR, Super Admin | 3 and 4 |
| `/projects`, `/projects/[id]` | HR, Super Admin; managers read their own | 4 |
| `/my-projects`, `/team` | Employee; manager | 4 |
| `/timesheets`, `/timesheets/edit` | Everyone, own only | 5 |
| `/timesheets/[id]` | Its owner and reviewers | 5 |
| `/records` | Manager (team), HR, Super Admin | 6 |
| `/approvals`, `/approvals/[id]` | Manager, Super Admin | 6 |
| `/dashboard` | Everyone, varies by role | 7 |
| `/reports` | Manager (team), HR, Super Admin | 7 |
| `/notifications` | Everyone | 8 |
| `/audit-log` | Super Admin | 8 |

## 5. Development plan

| Phase | Delivers | Tested by |
|---|---|---|
| 1. Foundation | Project, brand theme, shell, navigation, checks | Menu shown per role |
| 2. Access | Schema, login, invites, roles, row-level security, synthetic data | One employee cannot read another's data |
| 3. Setup | Six-step wizard, Excel and CSV import with corrections, template | Import of a deliberately broken file |
| 4. People and projects | Directory, profiles, bulk update, assignments, deactivation | History survives deactivation |
| 5. Timesheets | Weekly editor, drafts, copy week, totals, validation, PDF | Overlap, duplicate and negative-hour cases |
| 6. Approvals | Review, bulk approve, reject, correct, lock, basic approved-hours export | Full submit, reject, fix, approve run |
| 7. Insight | Dashboard, filters, reports, Excel, CSV and PDF export | Totals match the entries |
| 8. Notifications | In-app, optional email, audit log screen | Each event reaches the right person |
| 9. Release | Security review, backups, production set-up | Owner approves before go-live |

**MVP: Phases 1 to 6.**

## 6. Decisions

| Question | Answer | Change it in |
|---|---|---|
| Can HR manage projects and settings? | Yes (owner) | Settings > Permissions |
| How is overtime counted? | Over 40 hours a week (owner) | Settings > Timesheets |
| Submission period | Weekly, from Monday (default) | Settings > Timesheets |
| Shifts past midnight | Counted on the start date (default) | - |
| Approver when a manager is away | Super Admin, or HR if switched on (default) | Settings > Timesheets |
| Email | Off until a provider is added (default) | README, Email |

## 7. Costs

Checked in December 2026. Confirm before paying.

| Stage | Supabase | Vercel | Monthly |
|---|---|---|---|
| Development | Free (two active projects, paused after a week without use) | Not needed | $0 |
| Production | Pro, from $25 | Pro, $20 per developer seat | About $45 |

- Supabase's free plan pauses idle projects, so real timesheets need Pro.
- Vercel's free Hobby plan is for personal, non-commercial use only.
- Keep the development project in a separate free Supabase organisation. Inside a
  Pro organisation it would add compute charges.
