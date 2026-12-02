-- Only accounts with a clinician (or admin) role may read or write CDSS data.
-- The role lives in app_metadata, which users cannot change themselves; set it per account:
--   UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"clinician"}'
--   WHERE email = 'clinician@example.com';
-- (The user must sign out and in again to get a token with the role.)

CREATE OR REPLACE FUNCTION public.is_clinician()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('clinician', 'admin');
$$;

-- Research timelines
DROP POLICY IF EXISTS "Clinicians can view research timelines" ON public.cdss_research_timelines;
DROP POLICY IF EXISTS "Clinicians can create research timelines" ON public.cdss_research_timelines;
DROP POLICY IF EXISTS "Timeline creators can update timelines" ON public.cdss_research_timelines;
CREATE POLICY "Clinicians can view research timelines"
ON public.cdss_research_timelines FOR SELECT TO authenticated
USING (public.is_clinician());
CREATE POLICY "Clinicians can create research timelines"
ON public.cdss_research_timelines FOR INSERT TO authenticated
WITH CHECK (public.is_clinician() AND created_by = auth.uid());
CREATE POLICY "Timeline creators can update timelines"
ON public.cdss_research_timelines FOR UPDATE TO authenticated
USING (public.is_clinician() AND created_by = auth.uid())
WITH CHECK (public.is_clinician() AND created_by = auth.uid());

-- Audit events
DROP POLICY IF EXISTS "Clinicians can view audit events" ON public.cdss_audit_events;
DROP POLICY IF EXISTS "Clinicians can create audit events" ON public.cdss_audit_events;
CREATE POLICY "Clinicians can view audit events"
ON public.cdss_audit_events FOR SELECT TO authenticated
USING (public.is_clinician());
CREATE POLICY "Clinicians can create audit events"
ON public.cdss_audit_events FOR INSERT TO authenticated
WITH CHECK (public.is_clinician() AND clinician_id = auth.uid());

-- Encounter answers (writes only via save_encounter_answer)
DROP POLICY IF EXISTS "Clinicians can view encounter answers" ON public.cdss_encounter_answers;
CREATE POLICY "Clinicians can view encounter answers"
ON public.cdss_encounter_answers FOR SELECT TO authenticated
USING (public.is_clinician());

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
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_clinician() THEN
    RAISE EXCEPTION 'not authorised' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.cdss_encounter_answers (patient_id, visit_id, question, answer, clinician_id, answered_at)
  VALUES (p_patient_id, p_visit_id, p_question, p_answer, auth.uid(), now())
  ON CONFLICT (patient_id, visit_id, question)
  DO UPDATE SET answer = EXCLUDED.answer, clinician_id = EXCLUDED.clinician_id, answered_at = EXCLUDED.answered_at;

  INSERT INTO public.cdss_audit_events (
    patient_id, mrn, visit_id, clinician_id, clinician_email, event_category,
    alert_id, alert_title, action, engine_version, rule_version
  ) VALUES (
    p_patient_id, coalesce(p_mrn, ''), p_visit_id, auth.uid(), auth.jwt() ->> 'email', 'clinician-answer',
    'answer:' || p_question, 'Clinician answered ' || p_question || ' = ' || p_answer, 'answer',
    p_engine_version, p_rule_version
  );
END;
$$;
