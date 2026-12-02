-- Amendment v2 (2026-12-01): per-encounter clinician answers + audit hardening.
-- Answers: AF confirmation (U-01/U-02), valve confirmation (L-12), AF symptoms (R-03).
-- One current answer per (patient, visit, question). Clinicians cannot write the table directly:
-- every answer goes through save_encounter_answer(), which also writes the audit event,
-- so no answer can exist without its audit trail.

CREATE TABLE public.cdss_encounter_answers (
  patient_id text NOT NULL,
  visit_id text NOT NULL,
  question text NOT NULL,
  answer text NOT NULL,
  clinician_id uuid NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (patient_id, visit_id, question),
  CONSTRAINT cdss_encounter_answers_valid CHECK (
    (question = 'af_confirmed' AND answer IN ('true', 'false'))
    OR (question = 'af_symptoms_persistent' AND answer IN ('true', 'false'))
    OR (question = 'valve_confirmation'
        AND answer IN ('moderate_severe_ms', 'mechanical_valve', 'not_significant'))
  )
);

-- Read-only for clinicians; writes only through the function below.
GRANT SELECT ON public.cdss_encounter_answers TO authenticated;
GRANT ALL ON public.cdss_encounter_answers TO service_role;
ALTER TABLE public.cdss_encounter_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinicians can view encounter answers"
ON public.cdss_encounter_answers FOR SELECT TO authenticated
USING (true);

ALTER TABLE public.cdss_audit_events
  ADD COLUMN clinician_email text,
  ADD COLUMN defer_until date;

-- The audit action column also records clinician answers.
ALTER TABLE public.cdss_audit_events DROP CONSTRAINT IF EXISTS cdss_audit_events_action_check;
ALTER TABLE public.cdss_audit_events
  ADD CONSTRAINT cdss_audit_events_action_check
  CHECK (action IN ('accept', 'override', 'defer', 'answer'));

-- Audit identity comes from the session token, never from the client payload.
CREATE OR REPLACE FUNCTION public.stamp_cdss_audit_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.clinician_id := auth.uid();
    NEW.clinician_email := auth.jwt() ->> 'email';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER stamp_cdss_audit_identity
BEFORE INSERT ON public.cdss_audit_events
FOR EACH ROW EXECUTE FUNCTION public.stamp_cdss_audit_identity();

-- Stores an answer and its audit event in one transaction, as the signed-in clinician.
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
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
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

REVOKE ALL ON FUNCTION public.save_encounter_answer(text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_encounter_answer(text, text, text, text, text, text, text) TO authenticated;
