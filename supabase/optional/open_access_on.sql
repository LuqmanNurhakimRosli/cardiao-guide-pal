-- OPTIONAL — open-access mode (no login page), researcher request 2026-12-03.
-- Not part of setup.sql. Run in the SQL Editor only for a site that holds fictional benchmark
-- data, never real patient data. Also turn ON: Authentication -> Sign In / Providers ->
-- "Allow anonymous sign-ins". Undo with open_access_off.sql.
--
-- Guests (anonymous Supabase users) get clinician-level access ONLY while the database flag
-- below is true. The flag lives in a table no app user can read or write; only this script,
-- the SQL Editor or the service role can change it, so switching it off takes effect at once,
-- even for guest sessions that are already open.

CREATE TABLE IF NOT EXISTS public.cdss_settings (
  key text PRIMARY KEY,
  enabled boolean NOT NULL
);
ALTER TABLE public.cdss_settings ENABLE ROW LEVEL SECURITY;  -- no policies: app users see nothing
REVOKE ALL ON public.cdss_settings FROM anon, authenticated;

INSERT INTO public.cdss_settings (key, enabled) VALUES ('open_access', true)
ON CONFLICT (key) DO UPDATE SET enabled = EXCLUDED.enabled;

CREATE OR REPLACE FUNCTION public.is_clinician()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('clinician', 'admin')
      OR (
        coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
        AND coalesce((SELECT enabled FROM public.cdss_settings WHERE key = 'open_access'), false)
      );
$$;
