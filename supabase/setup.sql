-- AFCArE: full database setup for a NEW Supabase project (run once in SQL Editor).
-- Generated from supabase/migrations/ in order. Do not edit here; edit the migrations.

-- ===== migrations/20260826042755_c1d6b511-6ab1-48d1-90a4-ca87576304d8.sql =====
CREATE TABLE public.cdss_research_timelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id text NOT NULL,
  mrn text NOT NULL,
  visit_id text NOT NULL,
  index_alert_date date NOT NULL,
  pre_alert_start date NOT NULL,
  pre_alert_end date NOT NULL,
  post_alert_start date NOT NULL,
  post_alert_end date NOT NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, visit_id)
);
GRANT SELECT, INSERT, UPDATE ON public.cdss_research_timelines TO authenticated;
GRANT ALL ON public.cdss_research_timelines TO service_role;
ALTER TABLE public.cdss_research_timelines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinicians can view research timelines"
ON public.cdss_research_timelines FOR SELECT TO authenticated
USING (true);
CREATE POLICY "Clinicians can create research timelines"
ON public.cdss_research_timelines FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());
CREATE POLICY "Timeline creators can update timelines"
ON public.cdss_research_timelines FOR UPDATE TO authenticated
USING (created_by = auth.uid())
WITH CHECK (created_by = auth.uid());

CREATE TABLE public.cdss_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id text NOT NULL,
  mrn text NOT NULL,
  visit_id text NOT NULL,
  clinician_id uuid NOT NULL DEFAULT auth.uid(),
  request_id text,
  engine_version text NOT NULL,
  rule_version text NOT NULL,
  index_alert_date date,
  research_window text CHECK (research_window IN ('pre-alert', 'index', 'post-alert', 'outside')),
  event_category text NOT NULL,
  alert_id text,
  alert_title text,
  action text CHECK (action IN ('accept', 'override', 'defer')),
  reason_code text,
  reason_text text,
  notes text,
  doctor_plan text,
  monitoring_plan text,
  next_appointment_date date,
  medication_change jsonb,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.cdss_audit_events TO authenticated;
GRANT ALL ON public.cdss_audit_events TO service_role;
ALTER TABLE public.cdss_audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinicians can view audit events"
ON public.cdss_audit_events FOR SELECT TO authenticated
USING (true);
CREATE POLICY "Clinicians can create audit events"
ON public.cdss_audit_events FOR INSERT TO authenticated
WITH CHECK (clinician_id = auth.uid());

CREATE INDEX cdss_audit_events_patient_occurred_idx
ON public.cdss_audit_events (patient_id, occurred_at DESC);
CREATE INDEX cdss_audit_events_visit_idx
ON public.cdss_audit_events (visit_id);
CREATE INDEX cdss_audit_events_index_date_idx
ON public.cdss_audit_events (index_alert_date);

CREATE OR REPLACE FUNCTION public.set_cdss_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER set_cdss_research_timelines_updated_at
BEFORE UPDATE ON public.cdss_research_timelines
FOR EACH ROW EXECUTE FUNCTION public.set_cdss_updated_at();
-- ===== migrations/20261201000000_cdss_encounter_answers.sql =====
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

-- ===== migrations/20261201010000_clinician_role.sql =====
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

-- ===== migrations/20261203000000_open_access_guests.sql =====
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

