-- Turn open-access mode OFF (login required again). Run in the SQL Editor, then turn OFF
-- Authentication -> Sign In / Providers -> "Allow anonymous sign-ins", and remove
-- VITE_OPEN_ACCESS (.env.production) and OPEN_ACCESS (wrangler.jsonc) before the next deploy.

UPDATE public.cdss_settings SET enabled = false WHERE key = 'open_access';

-- Guest accounts and their sessions are removed; guest rows in the audit log are kept
-- (clinician_id then points to a deleted guest; clinician_email stays empty).
DELETE FROM auth.users WHERE is_anonymous;

-- Clinician-only check, as in migrations/20261201010000_clinician_role.sql.
CREATE OR REPLACE FUNCTION public.is_clinician()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('clinician', 'admin');
$$;
