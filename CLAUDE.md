# UrbanLink Workforce Portal

Timesheet management for UrbanLink Networks. Read `docs/ARCHITECTURE.md` before
changing anything, and `docs/SPEC.md` for the full requirements.

**Status: Phases 1 to 8 are built. Phase 9 (production) waits for the owner's approval;
follow `docs/DEPLOY.md`.**

@AGENTS.md

## How to work with the owner

- Before each step, say in plain words what you will do and why.
- After a change, show what was completed, how to test it, and which
  decisions are needed.
- Guide account setup one step at a time.
- Build the simplest version that works. No extra features, microservices or AI.

## Never do without the owner's explicit approval

- Deploy to production, push to `main`, or change `vercel.json`.
- Run a migration or script against the production database.
- Create anything that costs money.

## Security rules

- The database enforces access through row-level security. Hiding a menu item is
  not security.
- Every new table has row-level security enabled and policies in the same
  migration that creates it, plus a test that a second employee cannot read it.
- Timesheet status changes only through database functions, never a plain update.
- Check permissions inside every server action and route handler.
- On the server, verify users with `supabase.auth.getClaims()`, not `getSession()`.
- `SUPABASE_SECRET_KEY` is used only in files that import `server-only`. Never
  prefix a secret with `NEXT_PUBLIC_`.
- Development data is synthetic. Never commit real employee data or `.env.local`.
- Validate uploads on the server. Escape cells that start with `=`, `+`, `-` or
  `@` when exporting, so a spreadsheet does not run them as formulas.

## Code conventions

- TypeScript strict. No `any`.
- `src/app`: routes only, kept thin.
- `src/features/<name>`: one folder per feature, holding its components, queries,
  actions and validation. Supabase queries live here, not in components.
- `src/components/ui`: shadcn-style components on native HTML controls. `components.json` lets
  `npx shadcn add` add more. `src/components/layout`: the shell.
- Server Components by default. Add `"use client"` only for interaction.
- Colours come from the tokens in `src/app/globals.css`. No hex codes elsewhere.
- Use the `font-mono` and `tabular-nums` classes for hours and totals.
- Database changes are new files in `supabase/migrations`. Never edit one that has
  been applied.
- Next.js 16 uses `proxy.ts`, not `middleware.ts`.
- TypeScript stays at 6.0 and ESLint at 9 until `eslint-config-next` and its
  plugins support newer versions.
- Pages cannot pass functions to client components such as `DataTable` or the form fields.
  Tables are described with plain `Column` objects.
- Queries use flat views (`*_list`) instead of embedded joins. Views need
  `security_invoker = true` unless they expose names only.
- After changing a migration before first release, run `scripts/build-setup-sql.sh`.

## Before saying something is done

Run `npm run check` and `npm run test:e2e`. For database changes, also run
`tests/db/rules.sql` against development. Report failures honestly.
