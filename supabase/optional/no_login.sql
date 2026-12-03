-- NO LOGIN (researcher decision, 2026-12-03). Run ONCE in the Supabase SQL Editor, after setup.sql.
-- The app has no login: its server uses the public (publishable) key. This lets that key read the
-- CDSS tables, add audit events and save answers. Every action is recorded under one shared
-- identity (00000000-0000-0000-0000-000000000000), so the audit log cannot say who acted.
-- Anyone holding the public key (it is in the website) can also read and add these records.
-- Use only with fictional benchmark data. Undo with login_required_again.sql.

-- Read access for the public key
GRANT SELECT ON public.cdss_audit_events, public.cdss_encounter_answers, public.cdss_research_timelines TO anon;
DROP POLICY IF EXISTS "No login: read audit events" ON public.cdss_audit_events;
CREATE POLICY "No login: read audit events" ON public.cdss_audit_events FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "No login: read answers" ON public.cdss_encounter_answers;
CREATE POLICY "No login: read answers" ON public.cdss_encounter_answers FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "No login: read timelines" ON public.cdss_research_timelines;
CREATE POLICY "No login: read timelines" ON public.cdss_research_timelines FOR SELECT TO anon USING (true);

-- Audit events: add only (never edit or delete), under the shared identity
GRANT INSERT ON public.cdss_audit_events TO anon;
DROP POLICY IF EXISTS "No login: add audit events" ON public.cdss_audit_events;
CREATE POLICY "No login: add audit events" ON public.cdss_audit_events FOR INSERT TO anon
WITH CHECK (clinician_id = '00000000-0000-0000-0000-000000000000');

-- Answers (AF confirmation, valve, symptoms): saved with their audit event in one transaction
CREATE OR REPLACE FUNCTION public.save_encounter_answer(
  p_patient_id text,
  p_visit_id text,
  p_mrn text,
  p_question text,
  p_answer text,
  p_engine_version text,
  p_rule_version text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid);
BEGIN
  INSERT INTO public.cdss_encounter_answers (patient_id, visit_id, question, answer, clinician_id, answered_at)
  VALUES (p_patient_id, p_visit_id, p_question, p_answer, v_user, now())
  ON CONFLICT (patient_id, visit_id, question)
  DO UPDATE SET answer = EXCLUDED.answer, clinician_id = EXCLUDED.clinician_id, answered_at = EXCLUDED.answered_at;

  INSERT INTO public.cdss_audit_events (
    patient_id, mrn, visit_id, clinician_id, clinician_email, event_category,
    alert_id, alert_title, action, engine_version, rule_version
  ) VALUES (
    p_patient_id, coalesce(p_mrn, ''), p_visit_id, v_user, auth.jwt() ->> 'email', 'clinician-answer',
    'answer:' || p_question, 'Clinician answered ' || p_question || ' = ' || p_answer, 'answer',
    p_engine_version, p_rule_version
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.save_encounter_answer(text, text, text, text, text, text, text) TO anon;
