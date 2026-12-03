-- Open-access mode (researcher request, 2026-12-03): visitors use the system without a login page.
-- The app signs each visitor in as an anonymous Supabase user; this lets those guest sessions read
-- and write CDSS data like clinicians (audit rows record clinician_id = the guest's id, no email).
-- REQUIRES: Authentication -> Sign In / Providers -> "Allow anonymous sign-ins" ON.
-- To require login again: turn that setting OFF (guest sessions can no longer be created) and
-- re-run 20261201010000_clinician_role.sql to restore the clinician-only check.
CREATE OR REPLACE FUNCTION public.is_clinician()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('clinician', 'admin')
      OR coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;
