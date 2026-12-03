# Supabase setup (new project)

The app uses Supabase for **login** and for **saving clinician work**: AF confirmation, valve confirmation,
AF symptom answers, Accept/Override/Defer, plans and the audit log. Patient records still come from the
EMR adapter (JSON in `src/shared/data/`).

## 1. Keys
`.env` (local) and the Cloudflare Worker variables (deploy) need:

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_SUPABASE_URL=<same as SUPABASE_URL>
VITE_SUPABASE_PUBLISHABLE_KEY=<same as SUPABASE_PUBLISHABLE_KEY>
```
Never put the service-role key in a `VITE_` variable.

## 2. Database tables
Supabase dashboard → **SQL Editor** → paste the whole of `supabase/setup.sql` → **Run** (once).
It creates `cdss_audit_events`, `cdss_research_timelines` and `cdss_encounter_answers`, all with row-level
security: only signed-in clinicians can read, and every row they write is stamped with their own user ID.
Audit events cannot be edited or deleted from the app.

(With the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`.)

## 3. Accounts
- **Authentication → Sign In / Providers → Email**: keep Email enabled, turn **off** "Allow new users to sign up".
- **Authentication → Users → Add user → Create new user**: one account per clinician (email + password,
  tick "Auto Confirm User").
- **Give each account the clinician role** (SQL Editor). Without it the account cannot sign in to the app
  or read any data, even if someone creates an account through the Supabase API:
  ```sql
  UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"clinician"}'
  WHERE email = 'clinician@example.com';
  ```
  The clinician must sign out and in again after this.
- The audit log shows each clinician's email; the stored ID is their Supabase user ID.

**Already ran `setup.sql` before 2026-12-01 10:30 pm?** Also run
`supabase/migrations/20261201010000_clinician_role.sql` once (it adds the role check).

## 4. Check
`npm run dev`, open http://localhost:8080 → you are sent to `/login` → sign in → Patients list loads.
Open P001 → confirm AF → alerts appear; refresh the page → AF stays confirmed (saved in Supabase).

## No login (current mode, researcher decision 2026-12-03)
The app has no login page; anyone with the link can use it. Its server uses the public key.
1. SQL Editor → run `supabase/optional/no_login.sql` once (lets the public key read the CDSS data,
   add audit events and save answers). Without it, pages open but nothing can be saved.
2. The audit log shows "Open access (no login)" for every action.

Use only with the fictional benchmark cases. To require login again: run
`supabase/optional/login_required_again.sql` and restore the login code from git history
(the commit before "feat(auth): remove the login system").
