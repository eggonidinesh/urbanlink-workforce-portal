# Going live

Production needs the owner's approval. Nothing here has been done yet.

**Test website:** `GO-LIVE.command` publishes the app on Vercel with the *development*
database, for trying it with a few people. It is not the production set-up below. Never
put real employee data in it.

**Cost:** about $45 a month: Supabase Pro from $25, Vercel Pro $20 per developer.
Supabase's free plan pauses idle projects, and Vercel's free plan is for
non-commercial use. Check current prices first.

## Before

- [ ] A few people have used the development version for a full week.
- [ ] Payroll has checked an export and the overtime rule.
- [ ] `npm run check` passes.
- [ ] A lawyer or HR adviser has confirmed how long timesheets must be kept.

## 1. Production database

1. Create a second Supabase project, `urbanlink-prod`, on the Pro plan. Never reuse
   the development project.
2. Run `supabase/setup.sql` in its SQL Editor, and turn off new sign-ups.
3. Under Database > Backups, confirm daily backups are on.

## 2. Hosting

1. Push the code to GitHub.
2. In `vercel.json`, remove the `"git"` block. It blocks releases from `main` until now.
3. In Vercel, choose **Add New > Project** and import the repository. Add these for
   **Production only**, using the production values:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `CRON_SECRET` (new random text), `APP_URL` (the live address),
   and the two email settings if used.
4. Add the same names for **Preview**, using the *development* values, so test versions
   never touch real data.
5. Deploy. **Importing a project publishes it.**
6. Optional: add a domain such as `portal.urbanlinknetworks.com` and update `APP_URL`.

`vercel.json` runs the reminder job daily at 14:00 UTC (8 or 9 am in Chicago).

## 3. First administrator

On your computer, make a file named `.env.production.local` with the production values,
then run:

```bash
node --env-file=.env.production.local scripts/create-admin.mjs you@company.com
```

Open the link, choose a password and complete the setup wizard. Then delete the file.

## 4. Check it

- [ ] A test employee can submit, and their manager can approve.
- [ ] That employee can't open someone else's timesheet address.
- [ ] A deactivated person can't sign in.

## Later database changes

Add a file in `supabase/migrations`, test it in development, then:

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROD-REF
npx supabase db push
```

To undo a bad release, use **Instant Rollback** in Vercel. Database changes are not
rolled back, so make them backwards-compatible.
