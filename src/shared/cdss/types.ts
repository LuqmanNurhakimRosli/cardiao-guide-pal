export interface Medication {
  name: string;
  indication?: string;
  dose?: string;
  frequency?: string;
  start_date?: string;
  stop_date?: string;
  order_date?: string;
  change_date?: string;
}

export interface DatedValue<T> {
  value: T;
  date: string;
}

export interface Encounter {
  visit_id: string;
  clinic_date: string;
  clinician_id?: string;
  encounter_type?: string;
  appointment_date?: string;
  patient_record_opened: boolean;
}

export interface Patient {
  patient_id: string;
  mrn?: string;
  /** Set on fictional scenario patients that are not part of the spec's 10-case table. */
  scenario_label?: string;
  name: string;
  age: number;
  dob?: string;
  age_at_encounter?: number;
  sex: "male" | "female";
  ethnicity?: string;
  nationality?: string;
  clinic_location: string;
  encounter?: Encounter;
  diagnoses: string[];
  ecg_results: string[];
  medications: Medication[];
  vitals: {
    bp_latest?: string; // "150/95"
    bp_second?: string;
    weight?: number; // kg
    bp_readings?: DatedValue<string>[];
    weight_record?: DatedValue<number>;
    /** D-03: latest resting heart rate (vital signs or ECG ventricular rate). */
    heart_rate?: number;
    heart_rate_date?: string;
  };
  /** D-03: latest uploaded echocardiography report (date only). */
  echo?: { latest_date?: string };
  /** Clinician answers stored for this encounter (Supabase). */
  encounter_answers?: EncounterAnswers;
  /** Data-quality caveats from the source extract, shown on the dashboard. */
  data_notes?: string[];
  labs: {
    creatinine?: number;
    creatinine_unit?: "umol/L" | "mg/dL";
    egfr?: number; // mL/min/1.73m2 directly from EMR lab report
    egfr_record?: DatedValue<number> & { unit?: string };
    hba1c?: number;
    inr_history?: number[];
    creatinine_record?: DatedValue<number> & { unit: "umol/L" | "mg/dL" };
    hba1c_record?: DatedValue<number>;
    inr_results?: DatedValue<number>[];
  };
  comorbidities: {
    chf?: boolean;
    hypertension?: boolean;
    diabetes?: boolean;
    stroke?: boolean;
    vascular?: boolean;
  };
  clinician_plan?: {
    doctor_plan?: string;
    medication_plan?: string;
    monitoring_plan?: string;
    next_appointment_date?: string;
  };
  hospitalisations?: Array<{
    admission_date: string;
    discharge_date?: string;
    diagnosis?: string;
    discharge_summary?: string;
    cause?: string;
  }>;
}

export type ValveConfirmation = "moderate_severe_ms" | "mechanical_valve" | "not_significant";

/** Answers a clinician gives inside the CDSS, stored per encounter. */
export interface EncounterAnswers {
  af_confirmed?: boolean;
  valve_confirmation?: ValveConfirmation;
  af_symptoms_persistent?: boolean;
}

export type AlertSeverity = "alert" | "reminder";

export type AlertGroup =
  | "Stroke Prevention"
  | "Bleeding Risk"
  | "Drug Safety"
  | "BP"
  | "HbA1c"
  | "Renal Function"
  | "Missing Data"
  | "Data Completeness"
  | "Rate Control"
  | "General"
  | "Other";

export interface CdssAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  rationale: string[];
  category:
    | "stroke-risk"
    | "bleeding-risk"
    | "renal"
    | "bp"
    | "glycaemic"
    | "anticoagulant"
    | "drug-dose"
    | "data"
    | "data-quality"
    | "monitoring"
    | "rate-control";
  /** Optional grouping label for the alert panel. */
  group?: AlertGroup;
  /** Clinical guideline reference (e.g. "ESC 2020 AF Guideline"). */
  guideline?: string;
  /** Suggested clinician action. */
  recommendation?: string;
  /** Structured values that drove the alert; used in audit snapshots. */
  supporting_values?: Record<string, string | number | boolean>;
  /** Higher values take precedence for mutually exclusive findings. */
  priority?: number;
  rule_id?: string;
  action?: {
    kind: "medication" | "monitoring" | "review";
    medication?: string;
    current_dose?: string;
    suggested_dose?: string;
    prompt_order?: string;
  };
}

export interface AfEvidence {
  source: "ICD-10" | "ICD-11" | "ECG" | "Medication" | "PMH";
  value: string;
}

/**
 * Why the CDSS did or did not produce findings for this encounter.
 * - not_run_clinic: encounter not at a Cardiology or INR Clinic (U-06)
 * - no_af: no AF evidence in any domain (workflow terminated)
 * - awaiting_confirmation: AF evidence found, clinician has not confirmed (U-01)
 * - af_rejected: clinician answered "No" to AF confirmation
 * - complete: full CDSS ran
 */
export type CdssStatus =
  | "not_run_clinic"
  | "no_af"
  | "awaiting_confirmation"
  | "af_rejected"
  | "complete";

export interface ScoreBreakdown {
  total: number;
  breakdown: Record<string, number>;
  /** Items that could not be determined from EMR data. */
  unknown?: string[];
  source: "auto" | "hybrid" | "manual";
  calculated_at: string;
}

export interface TtrSummary {
  /** Rounded to 1 decimal for display. */
  percent: number;
  /** Number of INR readings used. */
  count: number;
  /** Number of days covered by interpolation. */
  days: number;
  start: string;
  end: string;
}

export interface CdssResult {
  status: CdssStatus;
  executed: boolean;
  reason?: string;
  hasAF: boolean;
  clinicEligible: boolean;
  /** 'cardiology' | 'inr' | null (C-01). */
  clinic: "cardiology" | "inr" | null;
  afEvidence: AfEvidence[];
  afConfirmed: boolean | null; // null = awaiting clinician confirmation
  scores: {
    /** CHA2DS2-VASc (with female sex point) — drives the OAC decision. */
    cha2ds2vasc?: ScoreBreakdown;
    /** CHA2DS2-VA (no sex point) — stored for research comparison. */
    cha2ds2va?: ScoreBreakdown;
    hasbled?: ScoreBreakdown;
    /** Cockcroft-Gault, actual body weight (mL/min). Shown even before AF confirmation. */
    clcr?: number;
    /** Warfarin TTR (Rosendaal); null when on warfarin with fewer than 2 INR readings. */
    ttr?: TtrSummary | null;
  };
  /** OAC decision from sex-specific CHA2DS2-VASc thresholds, or 'valvular' when confirmed. */
  oac?: "recommended" | "consider" | "not_indicated" | "valvular";
  /** Questions the UI must ask (valve_confirmation, af_symptoms_persistent). */
  questions: string[];
  /** "Dose Alert Active" flag, derived from alerts (L-08). */
  has_dose_alert: boolean;
  alerts: CdssAlert[];
  reminders: CdssAlert[];
}

export type CdssEvaluationResult = CdssResult;

/** Patient picker entry (identification fields only, S-02). */
export interface PatientSummary {
  patient_id: string;
  mrn?: string;
  name: string;
}

export type ClinicianAction = "accept" | "override" | "defer";
/** Audit actions also include clinician answers to CDSS questions. */
export type AuditAction = ClinicianAction | "answer";

export interface AuditEntry {
  id: string;
  patient_id: string;
  alert_id: string;
  alert_title: string;
  action: AuditAction;
  override_reason?: string;
  override_reason_code?: string;
  override_notes?: string;
  defer_until?: string;
  med_change?: { name: string; new_dose: string };
  snapshot?: {
    cha2ds2va?: number;
    cha2ds2vasc?: number;
    hasbled?: number;
    clcr?: number;
    ttr?: number | null;
    clinicEligible?: boolean;
    afConfirmed?: boolean | null;
    values_used?: Record<string, string | number | boolean>;
    alert_evidence?: string[];
    recommendation?: string;
    clinician_plan?: Patient["clinician_plan"];
    /** Release provenance stamped on new events (snapshot JSON, no migration). */
    app_version?: string;
    rules_version?: string;
  };
  /** Request ID that produced the alert being actioned. */
  request_id?: string;
  /** Engine version used at the time of the action. */
  engine_version?: string;
  /** Encounter/visit identifier — defaults to timestamp when not supplied. */
  visit_id?: string;
  mrn?: string;
  /** Supabase user ID of the signed-in clinician, taken from the verified session. */
  clinician_id?: string;
  clinician_email?: string;
  rule_version?: string;
  index_alert_date?: string;
  research_window?: "pre-alert" | "index" | "post-alert" | "outside";
  clinician_plan?: Patient["clinician_plan"];
  timestamp: string;
}

export type ResearchWindowType = "pre-alert" | "index" | "post-alert" | "outside";

export interface TimelineEvent {
  id: string;
  date: string;
  window: ResearchWindowType;
  category: "vitals" | "labs" | "medications" | "admissions" | "cdss_action" | "plan";
  title: string;
  detail: string;
  values?: Record<string, string | number | boolean>;
}

export interface ResearchTimelineSummary {
  patient_id: string;
  mrn?: string;
  index_alert_date: string;
  pre_alert_window: {
    start: string;
    end: string;
    events_count: number;
    completeness: "Complete" | "Partial" | "Missing";
  };
  index_encounter_window: {
    date: string;
    events_count: number;
    completeness: "Complete" | "Partial" | "Missing";
  };
  post_alert_window: {
    start: string;
    end: string;
    events_count: number;
    completeness: "Complete" | "Partial" | "Missing";
  };
  events: TimelineEvent[];
}
