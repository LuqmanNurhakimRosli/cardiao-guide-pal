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

## Optional: open access without a login page
For a demo site holding only the fictional benchmark cases (never real patient data):
1. Supabase → Authentication → Sign In / Providers → turn on **Allow anonymous sign-ins**.
2. SQL Editor → run `supabase/optional/open_access_on.sql`.
3. Keep `VITE_OPEN_ACCESS="true"` (.env.production) and `OPEN_ACCESS: "true"` (wrangler.jsonc).

Visitors are signed in automatically as guests; the audit log shows "Guest".
To require login again: run `supabase/optional/open_access_off.sql` (takes effect at once and deletes
guest accounts), turn the Supabase setting off, and remove the two flags before the next deploy.
