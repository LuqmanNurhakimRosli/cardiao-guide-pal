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
- The audit log shows each clinician's email; the stored ID is their Supabase user ID.

## 4. Check
`npm run dev`, open http://localhost:8080 → you are sent to `/login` → sign in → Patients list loads.
Open P001 → confirm AF → alerts appear; refresh the page → AF stays confirmed (saved in Supabase).
