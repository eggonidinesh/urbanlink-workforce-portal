# UrbanLink Workforce Portal

**Test website:** https://urbanlink-workforce-portal.vercel.app

Employee timesheets, approvals and reporting for UrbanLink Networks.

- [Architecture and database](docs/ARCHITECTURE.md)
- [Going live](docs/DEPLOY.md)
- [Original requirements](docs/SPEC.md)
- [Rules for Claude Code](CLAUDE.md)

## Set up Supabase

Do this once. It is free.

1. Sign up at [supabase.com](https://supabase.com) and create a project named
   `urbanlink-dev`. Choose a US region. Save the database password it asks for.
2. Open **SQL Editor**. Paste everything from `supabase/setup.sql` and press **Run**.
   You should see "Success". Run it only once.
3. Open **Authentication > Sign In / Providers** and turn off **Allow new users to
   sign up**. Only administrators should create logins.
4. Keep the project open. You need its **Project URL**, **publishable key** and
   **secret key** (Project Settings > API Keys).

## Start the app

You need [Node.js](https://nodejs.org) 22.13 or later. On a Mac, double-click
**START-HERE.command**. The first time, it asks for the project address, picks up the
two keys when you copy them in Supabase, and asks whether to add demo data. After that it just starts the app.

On other systems: `npm install`, copy `.env.example` to `.env.local` and fill it in,
run `npm run seed-demo` or `npm run create-admin -- you@company.com`, then `npm run dev`.

## Try it with demo data

The setup prints one password for every demo login. It is also in `.env.local`.

| Name | Role | Email |
|---|---|---|
| Dinesh Eggoni | Super Admin | dinesh.eggoni@example.com |
| Basheer Mohammed | Manager | basheer.mohammed@example.com |
| Nikhil Kurala | HR / Admin | nikhil.k@example.com |
| Jason Mckay Abshire | Employee | jason.abshire@example.com |
| Akhila Reddy | Employee | akhila.reddy@example.com |

The email addresses are sign-in names, not real inboxes. Projects and hours are invented.

1. As **Jason**, open My timesheets, add an entry and submit.
2. As **Basheer**, open Approvals and reject it with a comment.
3. As **Jason**, fix it and submit again. As **Basheer**, approve it.
4. As **Nikhil**, open Reports > Approved hours for payroll and download it.
5. As **Dinesh**, open the audit log. To see the setup wizard, open `/setup`.

Use a private browser window for each person, so they stay signed in separately.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app at http://localhost:3000 |
| `npm run check` | Code style, types, unit tests and a production build |
| `npm run test:e2e` | Browser test of submit, reject, correct, approve. Needs fresh demo data and `npx playwright install chromium` once |
| `npm run seed-demo` | Adds demo data to an empty development database |
| `npm run create-admin -- EMAIL` | Creates the first Super Admin |

`tests/db/rules.sql` checks the access and timesheet rules in a development database
and undoes its own changes.

## Email

Without email, notifications appear in the app and administrators copy login links to
people. To send email, create an account at [resend.com](https://resend.com), verify
your domain, set `RESEND_API_KEY` and `EMAIL_FROM`, then choose the events under
Settings > Notifications.

## Put it on GitHub

Create an empty **private** repository named `urbanlink-workforce-portal`, then:

```bash
git init -b main
git add .
git status        # confirm .env.local is NOT listed
git commit -m "Workforce Portal"
git remote add origin https://github.com/YOUR-ACCOUNT/urbanlink-workforce-portal.git
git push -u origin main
git switch -c develop && git push -u origin develop
```

## Known limits

- Sessions, email delivery and the daily job have been tested only against a local
  stand-in for Supabase, not yet a real project.
- Email and daily reminders do nothing until the app is deployed and configured.
- PDF files show Western European letters. Other scripts appear as "?". Excel and CSV
  files are not affected.
- Overtime is by week or by day. Rules that combine both, such as California's, are
  not supported. Confirm the rule with your payroll provider.
- Approval has one level: the reporting manager, optionally HR.
- Changing the submission period while timesheets are open can leave a period that
  overlaps an existing one. Change it between periods.
- One company per installation.
