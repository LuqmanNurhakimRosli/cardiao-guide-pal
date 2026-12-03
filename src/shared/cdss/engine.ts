/**
 * Engine orchestrator (amendment v2, 2026-12-01).
 *
 * Order: clinic scope (C-01) → AF evidence → clinician AF confirmation (U-01) →
 * corrected rules from afcare-rules.ts (L-01..L-12, R-01, R-02) merged with the unchanged
 * modules (BP, HbA1c, weight/creatinine missing, reassessment reminder).
 */
import type { CdssAlert, CdssResult, Patient, ScoreBreakdown } from "./types";
import { detectAfEvidence } from "./rules/afDetection";
import { evaluateBP, parseBP } from "./rules/bloodPressure";
import { evaluateHbA1c } from "./rules/hba1c";
import { detectMissingData } from "./rules/missingData";
import { buildAlert } from "./rules/alertBuilder";
import { reconcileOacReminder } from "./oacConsistency";
import {
  RULES,
  DRUGS,
  clcrCockcroftGault,
  clinicType,
  findDrug,
  fromEmrPatient,
  hasDoseAlert,
  runCorrectedRules,
  sortAlerts,
  type CdssAlert as RuleAlert,
  type PatientInput,
  type ScoreResult,
} from "./afcare-rules";

export const NOT_RUN_CLINIC_REASON = "Encounter not at Cardiology or INR Clinic — CDSS not run";
export const AWAITING_CONFIRMATION_REASON = "CDSS not run — confirm AF to continue";

/** Reminders from detectMissingData() that already name the missing CrCl input. */
const KEPT_MISSING_DATA = new Set(["weight-missing", "creatinine-missing"]);

export function detectAF(p: Patient) {
  const evidence = detectAfEvidence(p);
  return {
    hasAF: evidence.length > 0,
    reasons: evidence.map((e) => `${e.source}: ${e.value}`),
    evidence,
  };
}

export interface EvaluateOptions {
  /**
   * Overrides the stored encounter answer. null = awaiting, true = confirmed, false = rejected.
   * Omit to use patient.encounter_answers.af_confirmed.
   */
  afConfirmed?: boolean | null;
  indexDate?: string;
}

/** Drop unparseable BP readings such as "/" so no rule counts them (L-03, D-02). */
function withValidBp(p: Patient): Patient {
  const valid = (v?: string) => (v && parseBP(v) ? v : undefined);
  return {
    ...p,
    vitals: {
      ...p.vitals,
      bp_latest: valid(p.vitals?.bp_latest),
      bp_second: valid(p.vitals?.bp_second),
      bp_readings: p.vitals?.bp_readings?.filter((r) => parseBP(r.value)),
    },
  };
}

/** Patient → reference rule input. Creatinine is normalised to µmol/L. */
export function toRuleInput(p: Patient, indexDate: string): PatientInput {
  const cr =
    p.labs?.creatinine_record ??
    (p.labs?.creatinine != null
      ? { value: p.labs.creatinine, unit: p.labs.creatinine_unit ?? "umol/L" }
      : undefined);
  const creatinineUmol = cr ? (cr.unit === "mg/dL" ? cr.value * 88.4 : cr.value) : undefined;

  return fromEmrPatient({
    ...p,
    encounter: { ...p.encounter, clinic_date: p.encounter?.clinic_date ?? indexDate },
    labs: {
      ...p.labs,
      creatinine_record: creatinineUmol != null ? { value: creatinineUmol } : undefined,
      creatinine: undefined,
    },
    valve_confirmation: p.encounter_answers?.valve_confirmation ?? null,
    af_symptoms_persistent: p.encounter_answers?.af_symptoms_persistent ?? null,
  });
}

function score(s: ScoreResult, calculatedAt: string): ScoreBreakdown {
  return { ...s, source: "auto", calculated_at: calculatedAt };
}

const reassessmentReminder = (): CdssAlert =>
  buildAlert({
    id: "af-reevaluation-reassessment",
    severity: "reminder",
    category: "stroke-risk",
    group: "General",
    title: "Reevaluation and Reassessment",
    detail:
      "Please reassess the patient’s risk factors and comorbidities, stroke and bleeding risks, AF symptoms, rate/rhythm control, and current management at the next appointment.",
    rationale: [
      "Patient has confirmed Atrial Fibrillation.",
      "Routine dynamic reassessment is required to detect evolving stroke/bleeding risks and optimize therapy.",
    ],
    guideline: "ESC 2024 AF Guidelines",
    recommendation:
      "Reassess risk factors, stroke/bleeding risks, AF rate/rhythm control, and update ongoing management plan.",
    priority: RULES.priority.reassessment,
    action: { kind: "review" },
  });

export function evaluate(patient: Patient, opts: EvaluateOptions = {}): CdssResult {
  const p = withValidBp(patient);
  const indexDate =
    opts.indexDate ?? p.encounter?.clinic_date ?? new Date().toISOString().slice(0, 10);
  const input = toRuleInput(p, indexDate);
  const clinic = clinicType(p.clinic_location);
  const afConfirmed =
    opts.afConfirmed !== undefined ? opts.afConfirmed : (p.encounter_answers?.af_confirmed ?? null);

  const result: CdssResult = {
    status: "complete",
    executed: false,
    hasAF: false,
    clinicEligible: clinic != null,
    clinic,
    afEvidence: [],
    afConfirmed,
    scores: {},
    questions: [],
    has_dose_alert: false,
    alerts: [],
    reminders: [],
  };

  // 1. Clinic scope (C-01 / U-06): no alerts, reminders or questions outside eligible clinics.
  if (!clinic) return { ...result, status: "not_run_clinic", reason: NOT_RUN_CLINIC_REASON };

  // CrCl does not depend on AF, so it is shown before confirmation (U-01).
  const clcr = clcrCockcroftGault(input);
  if (clcr != null) result.scores.clcr = clcr;

  // 2. Five-domain AF identification.
  const af = detectAF(p);
  result.afEvidence = af.evidence;
  result.hasAF = af.hasAF;
  if (!af.hasAF) {
    return {
      ...result,
      status: "no_af",
      executed: true,
      reason: "No AF evidence in ICD, ECG, medications, or PMH.",
    };
  }

  // 3. Clinician confirmation gate.
  if (afConfirmed === null) {
    return { ...result, status: "awaiting_confirmation", reason: AWAITING_CONFIRMATION_REASON };
  }
  if (afConfirmed === false) {
    return {
      ...result,
      status: "af_rejected",
      reason: "AF diagnosis rejected by clinician. Workflow terminated.",
    };
  }

  // 4. Corrected rules + unchanged modules.
  const fix = runCorrectedRules(input);
  // The reference alert type is structurally the same, with open category/group strings.
  const corrected = [...fix.alerts, ...fix.reminders] as unknown as CdssAlert[];
  const bp = evaluateBP(p);
  const hba1c = evaluateHbA1c(p);
  const kept = [
    ...bp.alerts,
    ...bp.reminders,
    ...hba1c.alerts,
    ...hba1c.reminders,
    ...detectMissingData(p),
    reassessmentReminder(),
  ].map((a) => ({
    ...a,
    priority:
      a.priority ?? (a.severity === "alert" ? RULES.priority.monitoring : RULES.priority.reminder),
  }));

  // Corrected rules win on duplicate ids (e.g. bp-missing-second).
  const correctedIds = new Set(corrected.map((a) => a.id));
  let merged = [...corrected, ...kept.filter((a) => !correctedIds.has(a.id))];
  // The kept reminders already name the missing CrCl input; drop the generic one.
  if (merged.some((a) => KEPT_MISSING_DATA.has(a.id))) {
    merged = merged.filter((a) => a.id !== "clcr-missing");
  }
  // F3: never tell the clinician to continue an OAC that a dose alert says to stop.
  merged = reconcileOacReminder(merged);
  const sorted = sortAlerts(merged as unknown as RuleAlert[]) as unknown as CdssAlert[];

  const calculatedAt = new Date().toISOString();
  const onWarfarin = !!findDrug(input.medications, DRUGS.vka);
  const ttr = fix.scores.ttr;

  return {
    ...result,
    status: "complete",
    executed: true,
    scores: {
      cha2ds2vasc: score(fix.scores.cha2ds2vasc, calculatedAt),
      cha2ds2va: score(fix.scores.cha2ds2va, calculatedAt),
      hasbled: score(fix.scores.hasbled, calculatedAt),
      ...(fix.scores.clcr != null ? { clcr: fix.scores.clcr } : {}),
      ...(onWarfarin
        ? {
            ttr: ttr
              ? {
                  percent: ttr.percent,
                  count: ttr.count,
                  days: ttr.days,
                  start: ttr.start,
                  end: ttr.end,
                }
              : null,
          }
        : {}),
    },
    oac: fix.oac,
    questions: fix.questions,
    has_dose_alert: hasDoseAlert(sorted as unknown as RuleAlert[]),
    alerts: sorted.filter((a) => a.severity === "alert"),
    reminders: sorted.filter((a) => a.severity === "reminder"),
  };
}
