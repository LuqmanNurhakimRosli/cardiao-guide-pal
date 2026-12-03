-- Undo no_login.sql: the public key can no longer read or write CDSS data.
-- Afterwards restore the login code from git history and re-run
-- migrations/20261201000000_cdss_encounter_answers.sql's save_encounter_answer + 20261201010000_clinician_role.sql.
DROP POLICY IF EXISTS "No login: read audit events" ON public.cdss_audit_events;
DROP POLICY IF EXISTS "No login: read answers" ON public.cdss_encounter_answers;
DROP POLICY IF EXISTS "No login: read timelines" ON public.cdss_research_timelines;
DROP POLICY IF EXISTS "No login: add audit events" ON public.cdss_audit_events;
REVOKE SELECT ON public.cdss_audit_events, public.cdss_encounter_answers, public.cdss_research_timelines FROM anon;
REVOKE INSERT ON public.cdss_audit_events FROM anon;
REVOKE EXECUTE ON FUNCTION public.save_encounter_answer(text, text, text, text, text, text, text) FROM anon;
