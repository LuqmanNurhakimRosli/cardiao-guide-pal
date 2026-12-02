/**
 * My HEART:AFCArE — reference implementation of the rule corrections (Dec 2026).
 *
 * Pure functions only: no database, no UI. The engine can call runCorrectedRules()
 * and merge its output with the rules that are NOT changed here
 * (AF identification, BP, HbA1c).
 *
 * Every threshold lives in RULES so it can be copied into ruleManifest.
 * Alert text is in English to match the current UI.
 */

// ───────────────────────────── Configuration ─────────────────────────────

export const RULES = {
  /** CHA2DS2-VASc thresholds by sex (ESC 2020 / ACC-AHA-ACCP-HRS 2023). */
  stroke: {
    recommend: { male: 2, female: 3 },
    consider: { male: 1, female: 2 },
  },
  hasBled: {
    highRiskThreshold: 3,
    /** H scores only if the latest systolic BP is above this value (mmHg). */
    sbpThreshold: 160,
    /** L scores only for warfarin when TTR (Rosendaal) is below this percentage. */
    labileInrBelowPercent: 60,
    /** A (renal) scores if serum creatinine is above this value (µmol/L). */
    renalCreatinineUmol: 200,
    /** E scores if age is above this value (years). */
    elderlyAgeAbove: 65,
  },
  /** Warfarin INR control: TTR by Rosendaal linear interpolation. */
  ttr: {
    lowerTherapeutic: 2.0,
    upperTherapeutic: 3.0,
    /**
     * INR-control alert fires when TTR is below this percentage.
     * MOH Malaysia AC-MTAC quality indicator: per-patient TTR ≥60 % (Rosendaal).
     */
    alertBelowPercent: 60,
    minimumReadings: 2,
    /** Only INR readings within this many months before the encounter are used. */
    windowMonths: 12,
  },
  apixaban: { clcrAvoid: 15, clcrReduceBelow: 30, criteriaAge: 80, criteriaWeight: 60, criteriaCreatinine: 133 },
  rivaroxaban: { clcrAvoid: 15, clcrReduceBelow: 50 },
  dabigatran: { clcrAvoid: 30, clcrConsiderMax: 50, ageReduce: 80, ageConsider: 75 },
  edoxaban: { clcrAvoid: 15, clcrReduceMax: 50, weightReduce: 60 },
  rate: {
    /** R1: alert when resting HR is at or above this value (target < 110 bpm). */
    hrUncontrolled: 110,
    /** R8: reminder when HR is below this value on rate-control drugs. */
    bradyReminderBelow: 60,
    /** R8: alert when HR is below this value on rate-control drugs. */
    bradyAlertBelow: 50,
    /** R4: reminder when the latest echo is older than this. */
    echoMaxAgeMonths: 12,
  },
  obesity: { weightKgAbove: 120 },
  /**
   * CDSS runs only for encounters at these clinics. Matching is case-insensitive on whole words,
   * so "Cardiology Clinic", "Klinik Kardiologi" and "INR Clinic" all match.
   * Map the EMR clinic codes to one of these names during import.
   */
  clinics: {
    cardiology: ['cardiology', 'kardiologi'],
    inr: ['inr'],
  },
  /** Sort order: higher first. */
  priority: {
    contraindicated: 500,
    doseAdjustment: 300,
    strokePrevention: 250,
    bleeding: 220,
    inrControl: 200,
    rateControl: 180,
    monitoring: 150,
    reminder: 100,
    reassessment: 50,
  },
} as const;

export const GUIDELINE = {
  esc2024: 'ESC 2024 AF Guidelines (Van Gelder et al., Eur Heart J 2024;45:3314–3414)',
  vascThresholds: 'CHA2DS2-VASc thresholds: ESC 2020 / ACC-AHA-ACCP-HRS 2023',
  hasBled: 'HAS-BLED (Pisters et al., Chest 2010) — original definitions',
} as const;

// ───────────────────────────── Types ─────────────────────────────

export type Sex = 'male' | 'female';

export interface BpReading { value: string; date: string }          // "150/95"
export interface InrResult { value: number; date: string }
export interface Medication { name: string; dose?: string; indication?: string }

export interface Comorbidities {
  chf?: boolean | null;
  hypertension?: boolean | null;
  diabetes?: boolean | null;
  stroke?: boolean | null;
  vascular?: boolean | null;
}

/** Engine input. fromEmrPatient() builds it from the current patient object. */
export interface PatientInput {
  patient_id: string;
  /** Clinic of this encounter, e.g. "Cardiology Clinic" or "INR Clinic". */
  clinic_location?: string | null;
  sex: Sex;
  /** Age on the encounter date (not today). */
  age_at_encounter: number;
  encounter_date: string;                 // YYYY-MM-DD
  weight_kg?: number | null;
  bp_readings: BpReading[];
  creatinine_umol_l?: number | null;
  inr_results: InrResult[];
  comorbidities: Comorbidities;
  medications: Medication[];
  /**
   * CONFIRMED valvular AF: moderate–severe mitral stenosis or mechanical heart valve.
   * Set true only from a clinician confirmation or a structured field, never from an ICD code alone.
   */
  is_valvular?: boolean;
  /** Diagnosis codes for this encounter (used to flag POSSIBLE valvular disease). */
  diagnoses?: string[];
  /**
   * Clinician answer to the valve question (null = not asked yet):
   * 'moderate_severe_ms' | 'mechanical_valve' → confirmed valvular AF;
   * 'not_significant' → mild mitral stenosis or bioprosthetic valve, DOAC allowed.
   */
  valve_confirmation?: ValveConfirmation | null;
  // ── New fields for the rate-control module ──
  heart_rate_bpm?: number | null;
  /** Clinician answer to "Persistent AF symptoms?" (null = not asked yet). */
  af_symptoms_persistent?: boolean | null;
  /** Date of the latest uploaded echocardiography report (null = none). */
  latest_echo_date?: string | null;
}

export type Severity = 'alert' | 'reminder';

export interface CdssAlert {
  id: string;
  severity: Severity;
  category: string;            // 'drug-dose' marks a dose/safety alert
  title: string;
  detail: string;
  rationale: string[];
  group: string;
  guideline: string;
  recommendation: string;
  priority: number;
  supporting_values?: Record<string, unknown>;
  action?: {
    kind: 'review' | 'medication' | 'monitoring';
    medication?: string;
    current_dose?: string;
    suggested_dose?: string;
    prompt_order?: string;
  };
}

export interface ScoreResult { total: number; breakdown: Record<string, number>; unknown: string[] }

/** percent = rounded for display; exact = used for every threshold comparison. */
export interface TtrResult {
  percent: number;
  exact: number;
  /** Number of INR readings used. */
  count: number;
  /** Number of days covered by the interpolation. */
  days: number;
  start: string;
  end: string;
}

export interface CorrectedOutput {
  scores: {
    cha2ds2va: ScoreResult;
    cha2ds2vasc: ScoreResult;
    hasbled: ScoreResult;
    clcr: number | null;
    /** Warfarin only; null if not on warfarin or fewer than minimumReadings in the window. */
    ttr: TtrResult | null;
  };
  oac: OacDecision | 'valvular';
  alerts: CdssAlert[];
  reminders: CdssAlert[];
  /** Questions the UI must ask the clinician (e.g. R2 symptom question). */
  questions: string[];
  has_dose_alert: boolean;
  /** False when the encounter is not at a Cardiology or INR clinic: no alerts or reminders are returned. */
  clinic_eligible: boolean;
  /** 'cardiology' | 'inr' | null (not an eligible clinic). */
  clinic: ClinicType | null;
}

export type OacDecision = 'recommended' | 'consider' | 'not_indicated';

export type ClinicType = 'cardiology' | 'inr';

export type ValveConfirmation = 'moderate_severe_ms' | 'mechanical_valve' | 'not_significant';

// ───────────────────────────── Helpers ─────────────────────────────

const lc = (s: string) => s.toLowerCase();

export function findDrug(meds: Medication[], names: readonly string[]): Medication | undefined {
  return meds.find(m => names.some(n => lc(m.name).includes(n)));
}

/** "150 mg BD" → 150; "2.5 mg BD" → 2.5. */
export function doseMg(dose?: string): number | null {
  const m = dose?.match(/(\d+(?:\.\d+)?)\s*mg/i);
  return m ? Number(m[1]) : null;
}

export function parseBp(value: string): { sbp: number; dbp: number } | null {
  const m = value.match(/^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/);
  return m ? { sbp: Number(m[1]), dbp: Number(m[2]) } : null;
}

/** Latest reading by date; for the same date, the first listed is taken as latest. */
export function latestBp(readings: BpReading[]): { sbp: number; dbp: number; date: string } | null {
  const sorted = readings
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r.date.localeCompare(a.r.date)) || (a.i - b.i));
  for (const { r } of sorted) {
    const bp = parseBp(r.value);
    if (bp) return { ...bp, date: r.date };
  }
  return null;
}

function monthsBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T00:00:00Z');
  const b = new Date(toIso + 'T00:00:00Z');
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth())
    - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export const DRUGS = {
  doac: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
  vka: ['warfarin'],
  rateControl: ['bisoprolol', 'metoprolol', 'carvedilol', 'atenolol', 'propranolol', 'nebivolol',
    'diltiazem', 'verapamil', 'digoxin', 'amiodarone'],
  antiplateletOrNsaid: ['aspirin', 'acetylsalicylic', 'clopidogrel', 'ticagrelor', 'prasugrel',
    'ibuprofen', 'diclofenac', 'naproxen', 'mefenamic', 'celecoxib', 'etoricoxib', 'indomethacin'],
} as const;

// ───────────────────────────── Scores ─────────────────────────────

export function cha2ds2va(p: PatientInput): ScoreResult {
  const c = p.comorbidities;
  const unknown = (['chf', 'hypertension', 'diabetes', 'stroke', 'vascular'] as const)
    .filter(k => c[k] === undefined || c[k] === null);
  const age = p.age_at_encounter;
  const breakdown: Record<string, number> = {
    'CHF': c.chf ? 1 : 0,
    'Hypertension': c.hypertension ? 1 : 0,
    'Age ≥75': age >= 75 ? 2 : 0,
    'Diabetes': c.diabetes ? 1 : 0,
    'Stroke/TIA': c.stroke ? 2 : 0,
    'Vascular disease': c.vascular ? 1 : 0,
    'Age 65–74': age >= 65 && age < 75 ? 1 : 0,
  };
  return { total: Object.values(breakdown).reduce((a, b) => a + b, 0), breakdown, unknown };
}

/** CHA2DS2-VA + 1 point for female sex. */
export function cha2ds2vasc(p: PatientInput): ScoreResult {
  const va = cha2ds2va(p);
  const sexPoint = p.sex === 'female' ? 1 : 0;
  return {
    total: va.total + sexPoint,
    breakdown: { ...va.breakdown, 'Sex category (female)': sexPoint },
    unknown: va.unknown,
  };
}

/** Sex-specific OAC decision from CHA2DS2-VASc. */
export function oacDecision(vascTotal: number, sex: Sex): OacDecision {
  if (vascTotal >= RULES.stroke.recommend[sex]) return 'recommended';
  if (vascTotal >= RULES.stroke.consider[sex]) return 'consider';
  return 'not_indicated';
}

/**
 * Time in therapeutic range by Rosendaal linear interpolation.
 * INR is assumed to change linearly between two consecutive readings; each day is
 * counted as in range if the interpolated INR is within [lower, upper].
 * Only readings in the last windowMonths before the encounter are used.
 * Null if fewer than minimumReadings (or no days between readings).
 */
export function ttrRosendaal(inr: InrResult[], encounterDate: string): TtrResult | null {
  const cfg = RULES.ttr;
  const day = (iso: string) => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 86400000);
  const end = new Date(encounterDate.slice(0, 10) + 'T00:00:00Z');
  const startWin = new Date(end);
  startWin.setUTCMonth(startWin.getUTCMonth() - cfg.windowMonths);
  const from = Math.round(startWin.getTime() / 86400000);
  const to = Math.round(end.getTime() / 86400000);
  const rs = inr
    .filter(r => Number.isFinite(r.value) && !!r.date)
    .map(r => ({ d: day(r.date), v: r.value, date: r.date.slice(0, 10) }))
    .filter(r => Number.isFinite(r.d) && r.d >= from && r.d <= to)
    .sort((a, b) => a.d - b.d);
  if (rs.length < cfg.minimumReadings) return null;
  let total = 0;
  let inRange = 0;
  for (let i = 0; i < rs.length - 1; i++) {
    const n = rs[i + 1].d - rs[i].d;
    for (let k = 0; k < n; k++) {
      const v = rs[i].v + ((rs[i + 1].v - rs[i].v) * k) / n;
      total++;
      if (v >= cfg.lowerTherapeutic && v <= cfg.upperTherapeutic) inRange++;
    }
  }
  if (total === 0) return null;
  const exact = (100 * inRange) / total;
  return { percent: round1(exact), exact, count: rs.length, days: total, start: rs[0].date, end: rs[rs.length - 1].date };
}

/**
 * HAS-BLED with original definitions.
 * Not available in the EMR, scored 0: dialysis/transplant, liver disease,
 * bleeding history, alcohol. Add them here if the EMR provides them.
 */
export function hasBled(p: PatientInput): ScoreResult {
  const cfg = RULES.hasBled;
  const bp = latestBp(p.bp_readings);
  const onWarfarin = !!findDrug(p.medications, DRUGS.vka);
  const t = onWarfarin ? ttrRosendaal(p.inr_results, p.encounter_date) : null;
  const unknown: string[] = [];
  if (!bp) unknown.push('Hypertension (no SBP)');
  if (p.creatinine_umol_l == null) unknown.push('Abnormal renal (no creatinine)');
  if (onWarfarin && !t) unknown.push('Labile INR (insufficient INR readings)');

  const breakdown: Record<string, number> = {
    'Hypertension (SBP >160)': bp && bp.sbp > cfg.sbpThreshold ? 1 : 0,
    'Abnormal renal': (p.creatinine_umol_l ?? 0) > cfg.renalCreatinineUmol ? 1 : 0,
    'Abnormal liver': 0,
    'Stroke': p.comorbidities.stroke ? 1 : 0,
    'Bleeding history': 0,
    'Labile INR (TTR <60%)': t && t.exact < cfg.labileInrBelowPercent ? 1 : 0,
    'Elderly >65': p.age_at_encounter > cfg.elderlyAgeAbove ? 1 : 0,
    'Drugs (antiplatelet/NSAID)': findDrug(p.medications, DRUGS.antiplateletOrNsaid) ? 1 : 0,
    'Alcohol': 0,
  };
  return { total: Object.values(breakdown).reduce((a, b) => a + b, 0), breakdown, unknown };
}

/**
 * Cockcroft-Gault with ACTUAL body weight (as in the DOAC trials).
 * Unchanged from the current engine — kept here as the reference for tests.
 */
export function clcrCockcroftGault(p: PatientInput): number | null {
  const { weight_kg: wt, creatinine_umol_l: cr } = p;
  if (!wt || !cr) return null;
  const k = p.sex === 'male' ? 1.23 : 1.04;
  return round1(((140 - p.age_at_encounter) * wt * k) / cr);
}

// ───────────────────────────── Rule builders ─────────────────────────────

type Draft = Omit<CdssAlert, 'rationale' | 'group'> & Partial<Pick<CdssAlert, 'rationale' | 'group'>>;
const mk = (a: Draft): CdssAlert => ({ rationale: [], group: 'General', ...a });

/**
 * ICD-10 codes that only SUGGEST valvular AF. A code does not show severity or valve type,
 * so these trigger a confirmation request, not a contraindication.
 */
export const MITRAL_STENOSIS_ICD10 = ['I05.0', 'I05.2', 'I34.2'] as const;   // rheumatic MS, rheumatic MS + MR, non-rheumatic MS
export const PROSTHETIC_VALVE_ICD10 = ['Z95.2'] as const;                    // prosthetic heart valve (mechanical OR bioprosthetic)

export function valveFlags(diagnoses: string[] = []): { mitralStenosis: boolean; prostheticValve: boolean } {
  const has = (codes: readonly string[]) => diagnoses.some(d => codes.some(c => d.trim().toUpperCase().startsWith(c)));
  return { mitralStenosis: has(MITRAL_STENOSIS_ICD10), prostheticValve: has(PROSTHETIC_VALVE_ICD10) };
}

/** Confirmed valvular AF (clinician-confirmed or structured field). */
export function isConfirmedValvular(p: PatientInput): boolean {
  return !!p.is_valvular || p.valve_confirmation === 'moderate_severe_ms' || p.valve_confirmation === 'mechanical_valve';
}

/** Possible valvular AF from codes, still awaiting the clinician's answer. */
export function needsValveConfirmation(p: PatientInput): boolean {
  if (isConfirmedValvular(p) || p.valve_confirmation === 'not_significant') return false;
  const f = valveFlags(p.diagnoses);
  return f.mitralStenosis || f.prostheticValve;
}

/** Stroke prevention — replaces the current "Initiate OAC" alert. */
export function strokePreventionRules(p: PatientInput, vasc: ScoreResult): CdssAlert[] {
  const oac = findDrug(p.medications, [...DRUGS.doac, ...DRUGS.vka]);
  const doac = findDrug(p.medications, DRUGS.doac);

  if (isConfirmedValvular(p)) {
    const out: CdssAlert[] = [];
    if (doac) out.push(mk({
      id: 'valvular-doac-contraindicated', severity: 'alert', category: 'drug-dose', group: 'Drug Safety',
      title: `Valvular AF: ${doac.name} not recommended`,
      detail: 'Confirmed mechanical heart valve or moderate–severe mitral stenosis. DOACs are not recommended.',
      recommendation: 'Switch to a vitamin K antagonist (warfarin) with INR monitoring.',
      guideline: GUIDELINE.esc2024, priority: RULES.priority.contraindicated,
      action: { kind: 'medication', medication: doac.name, current_dose: doac.dose, suggested_dose: 'DISCONTINUE' },
    }));
    else if (!oac) out.push(mk({
      id: 'valvular-oac-initiate', severity: 'alert', category: 'stroke-risk', group: 'Stroke Prevention',
      title: 'Valvular AF: oral anticoagulation with warfarin indicated',
      detail: 'Confirmed mechanical heart valve or moderate–severe mitral stenosis. CHA₂DS₂-VASc does not apply.',
      recommendation: 'Initiate warfarin (INR target per valve type).',
      guideline: GUIDELINE.esc2024, priority: RULES.priority.strokePrevention, action: { kind: 'review' },
    }));
    return out;
  }

  const pending: CdssAlert[] = [];
  if (needsValveConfirmation(p)) {
    const f = valveFlags(p.diagnoses);
    const what = [f.mitralStenosis && 'mitral stenosis', f.prostheticValve && 'prosthetic heart valve']
      .filter(Boolean).join(' and ');
    const confirm = [
      f.mitralStenosis && 'Confirm severity on echocardiogram: DOAC not recommended if moderate–severe.',
      f.prostheticValve && 'Confirm valve type: DOAC contraindicated if mechanical; allowed if bioprosthetic.',
    ].filter(Boolean).join(' ');
    pending.push(mk({
      id: 'valvular-confirm', severity: doac ? 'alert' : 'reminder',
      category: doac ? 'drug-dose' : 'data-quality', group: 'Drug Safety',
      title: doac ? `Possible valvular AF on ${doac.name} — confirm before continuing` : `Possible valvular AF — confirm ${what}`,
      detail: `Diagnosis code suggests ${what}. The code does not show severity or valve type.`,
      recommendation: confirm + (doac ? ' If confirmed, switch to warfarin.' : ''),
      rationale: (p.diagnoses ?? []).filter(d => valveFlags([d]).mitralStenosis || valveFlags([d]).prostheticValve),
      guideline: GUIDELINE.esc2024,
      priority: doac ? RULES.priority.doseAdjustment : RULES.priority.reminder,
    }));
  }

  const decision = oacDecision(vasc.total, p.sex);
  const scoreTxt = `CHA₂DS₂-VASc = ${vasc.total} (${p.sex})`;
  const rationale = Object.entries(vasc.breakdown).filter(([, v]) => v > 0).map(([k, v]) => `${k}: +${v}`);
  const base = { category: 'stroke-risk', group: 'Stroke Prevention', guideline: `${GUIDELINE.vascThresholds}; ${GUIDELINE.esc2024}`,
    rationale, supporting_values: { cha2ds2vasc: vasc.total, decision } };

  if (decision === 'recommended' && !oac) return [...pending, mk({ ...base, id: 'stroke-oac-initiate', severity: 'alert',
    title: 'Oral anticoagulation recommended', detail: `${scoreTxt}. OAC is recommended to reduce stroke risk.`,
    recommendation: 'Initiate oral anticoagulation (DOAC preferred over warfarin unless contraindicated).',
    priority: RULES.priority.strokePrevention, action: { kind: 'review' } })];

  if (decision === 'recommended' && oac) return [...pending, mk({ ...base, id: 'stroke-oac-continue', severity: 'reminder',
    title: `OAC indicated — continue ${oac.name}`, detail: `${scoreTxt}. Patient is on ${oac.name} ${oac.dose ?? ''}.`.trim(),
    recommendation: `Continue ${oac.name}; review dose and adherence.`,
    priority: RULES.priority.reminder, action: { kind: 'review' } })];

  if (decision === 'consider' && !oac) return [...pending, mk({ ...base, id: 'stroke-oac-consider', severity: 'reminder',
    title: 'Oral anticoagulation should be considered', detail: `${scoreTxt}. OAC should be considered.`,
    recommendation: 'Discuss OAC with the patient (shared decision-making).',
    priority: RULES.priority.reminder, action: { kind: 'review' } })];

  if (decision === 'not_indicated' && oac) return [...pending, mk({ ...base, id: 'stroke-oac-not-indicated', severity: 'reminder',
    title: 'OAC may not be indicated — review indication', detail: `${scoreTxt}. Patient is on ${oac.name}.`,
    recommendation: 'Review the indication for OAC (e.g. recent cardioversion, other indication).',
    priority: RULES.priority.reminder, action: { kind: 'review' } })];

  return pending;
}

/** HAS-BLED ≥3 alert + reminders for missing inputs. Wording unchanged. */
export function bleedingRules(p: PatientInput, hb: ScoreResult): CdssAlert[] {
  const out: CdssAlert[] = [];
  if (hb.total >= RULES.hasBled.highRiskThreshold) out.push(mk({
    id: 'hasbled-high-risk', severity: 'alert', category: 'bleeding-risk', group: 'Bleeding Risk',
    title: 'High bleeding risk (HAS-BLED ≥3)',
    detail: 'HAS-BLED ≥3: high bleeding risk. Anticoagulation is not contraindicated solely by a high HAS-BLED score; identify and address modifiable bleeding risk factors.',
    rationale: Object.entries(hb.breakdown).filter(([, v]) => v > 0).map(([k]) => k),
    recommendation: 'Correct modifiable factors (uncontrolled BP, NSAID/antiplatelet use, labile INR, alcohol). Schedule closer review.',
    guideline: GUIDELINE.hasBled, priority: RULES.priority.bleeding,
  }));
  if (!latestBp(p.bp_readings)) out.push(mk({
    id: 'hasbled-sbp-missing', severity: 'reminder', category: 'data-quality', title: 'SBP not recorded — HAS-BLED may be underestimated',
    detail: 'No blood pressure reading for this encounter.', recommendation: 'Record blood pressure.',
    guideline: GUIDELINE.hasBled, priority: RULES.priority.reminder,
  }));
  return out;
}

/** Warfarin: INR out of range, TTR < 60 %, insufficient readings. */
export function warfarinRules(p: PatientInput): CdssAlert[] {
  const w = findDrug(p.medications, DRUGS.vka);
  if (!w) return [];
  const cfg = RULES.ttr;
  const out: CdssAlert[] = [];
  const latest = [...p.inr_results].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latest && (latest.value < cfg.lowerTherapeutic || latest.value > cfg.upperTherapeutic)) out.push(mk({
    id: 'warfarin-inr-out', severity: 'alert', category: 'drug-dose', group: 'Drug Safety',
    title: `INR outside therapeutic range (${cfg.lowerTherapeutic.toFixed(1)}–${cfg.upperTherapeutic.toFixed(1)})`,
    detail: `Latest INR = ${latest.value} (${latest.date}).`,
    recommendation: 'Adjust warfarin dose and recheck INR within 1–2 weeks.',
    guideline: GUIDELINE.esc2024, priority: RULES.priority.inrControl,
    action: { kind: 'medication', medication: w.name, current_dose: w.dose },
  }));
  const t = ttrRosendaal(p.inr_results, p.encounter_date);
  if (!t) out.push(mk({
    id: 'warfarin-inr-insufficient', severity: 'reminder', category: 'monitoring', group: 'Drug Safety',
    title: 'Insufficient INR readings to assess INR control',
    detail: `Fewer than ${cfg.minimumReadings} INR readings in the last ${cfg.windowMonths} months; TTR cannot be calculated.`,
    recommendation: 'Review INR history or arrange INR monitoring.',
    guideline: GUIDELINE.esc2024, priority: RULES.priority.reminder,
    action: { kind: 'monitoring', prompt_order: 'INR' },
  }));
  else if (t.exact < cfg.alertBelowPercent) out.push(mk({
    id: 'warfarin-ttr-low', severity: 'alert', category: 'drug-dose', group: 'Drug Safety',
    title: `Suboptimal INR control (TTR ${t.percent}%, target ≥${cfg.alertBelowPercent}%)`,
    detail: `TTR (Rosendaal) = ${t.percent}% from ${t.count} INR readings over ${t.days} days (${t.start} to ${t.end}). Target is ≥${cfg.alertBelowPercent}%.`,
    recommendation: 'Consider switching to a DOAC if eligible, or intensify INR monitoring.',
    guideline: `MOH Malaysia AC-MTAC indicator: TTR ≥${cfg.alertBelowPercent}% (Rosendaal); ${GUIDELINE.esc2024}`,
    priority: RULES.priority.inrControl, supporting_values: { ttr: t.percent },
  }));
  return out;
}

const doseAlert = (id: string, drug: Medication, title: string, detail: string, rationale: string[],
  suggested: string, priority: number, guideline: string, recommendation?: string): CdssAlert => mk({
  id, severity: 'alert', category: 'drug-dose', group: 'Drug Safety', title, detail, rationale, guideline, priority,
  recommendation: recommendation ?? `Change ${drug.name} from ${drug.dose} to ${suggested}, subject to clinical review.`,
  action: { kind: 'medication', medication: drug.name, current_dose: drug.dose, suggested_dose: suggested },
});

/** DOAC dose rules, including under-dosing (ESC 2024: no reduced dose unless criteria met). */
export function doacDoseRules(p: PatientInput, clcr: number | null): CdssAlert[] {
  const P = RULES.priority;
  const out: CdssAlert[] = [];
  const med = findDrug(p.medications, DRUGS.doac);
  if (!med) return out;
  const name = lc(med.name);
  const mg = doseMg(med.dose);

  if (clcr == null) return [mk({ id: 'clcr-missing', severity: 'reminder', category: 'data-quality',
    title: 'CrCl cannot be calculated', detail: 'Weight or serum creatinine missing.',
    recommendation: 'Record weight and serum creatinine to check the DOAC dose.', guideline: GUIDELINE.esc2024,
    priority: P.reminder })];

  if (name.includes('apixaban')) {
    const c = RULES.apixaban;
    if (clcr < c.clcrAvoid) return [doseAlert('apixaban-avoid', med, 'Avoid apixaban (CrCl <15 mL/min)',
      `CrCl = ${clcr} mL/min.`, [], 'DISCONTINUE', P.contraindicated, 'Apixaban SmPC',
      'Apixaban not recommended at CrCl <15 mL/min; review anticoagulation.')];
    const crit = [
      p.age_at_encounter >= c.criteriaAge && `Age ${p.age_at_encounter} ≥ ${c.criteriaAge}`,
      (p.weight_kg ?? 999) <= c.criteriaWeight && `Weight ${p.weight_kg} kg ≤ ${c.criteriaWeight} kg`,
      (p.creatinine_umol_l ?? 0) >= c.criteriaCreatinine && `Serum creatinine ${p.creatinine_umol_l} µmol/L ≥ ${c.criteriaCreatinine}`,
    ].filter(Boolean) as string[];
    const renal = clcr < c.clcrReduceBelow ? [`CrCl ${clcr} mL/min (15–29)`] : [];
    const reduce = crit.length >= 2 || renal.length > 0;
    if (reduce && mg === 5) out.push(doseAlert('apixaban-reduce', med, 'Reduce apixaban to 2.5 mg BD',
      [crit.length >= 2 ? `${crit.length} of 3 criteria met` : '', ...renal].filter(Boolean).join('; ') + '.',
      [...crit, ...renal], '2.5 mg BD', P.doseAdjustment, 'Apixaban SmPC / ESC 2024'));
    if (!reduce && mg === 2.5) out.push(doseAlert('apixaban-underdose', med, 'Possible apixaban under-dosing',
      `Dose-reduction criteria not met (${crit.length} of 3; CrCl ${clcr} mL/min).`, crit, '5 mg BD',
      P.doseAdjustment, GUIDELINE.esc2024));
    return out;
  }

  if (name.includes('rivaroxaban')) {
    const c = RULES.rivaroxaban;
    if (clcr < c.clcrAvoid) return [doseAlert('rivaroxaban-avoid', med, 'Avoid rivaroxaban (CrCl <15 mL/min)',
      `CrCl = ${clcr} mL/min.`, [], 'DISCONTINUE', P.contraindicated, 'Rivaroxaban SmPC')];
    if (clcr < c.clcrReduceBelow && mg === 20) out.push(doseAlert('rivaroxaban-reduce', med,
      'Reduce rivaroxaban to 15 mg OD', `CrCl = ${clcr} mL/min (15–49).`, [`CrCl ${clcr} mL/min`], '15 mg OD',
      P.doseAdjustment, 'Rivaroxaban SmPC'));
    if (clcr >= c.clcrReduceBelow && mg === 15) out.push(doseAlert('rivaroxaban-underdose', med,
      'Possible rivaroxaban under-dosing', `CrCl = ${clcr} mL/min (≥50).`, [], '20 mg OD', P.doseAdjustment, GUIDELINE.esc2024));
    return out;
  }

  if (name.includes('edoxaban')) {
    const c = RULES.edoxaban;
    if (clcr < c.clcrAvoid) return [doseAlert('edoxaban-avoid', med, 'Avoid edoxaban (CrCl <15 mL/min)',
      `CrCl = ${clcr} mL/min.`, [], 'DISCONTINUE', P.contraindicated, 'Edoxaban SmPC')];
    const crit = [
      clcr <= c.clcrReduceMax && `CrCl ${clcr} mL/min (15–50)`,
      (p.weight_kg ?? 999) <= c.weightReduce && `Weight ${p.weight_kg} kg ≤ ${c.weightReduce} kg`,
    ].filter(Boolean) as string[];
    if (crit.length && mg === 60) out.push(doseAlert('edoxaban-reduce', med, 'Reduce edoxaban to 30 mg OD',
      `Criteria met: ${crit.join('; ')}.`, crit, '30 mg OD', P.doseAdjustment, 'Edoxaban SmPC'));
    if (!crit.length && mg === 30) out.push(doseAlert('edoxaban-underdose', med, 'Possible edoxaban under-dosing',
      'No dose-reduction criterion met.', [], '60 mg OD', P.doseAdjustment, GUIDELINE.esc2024));
    return out;
  }

  if (name.includes('dabigatran')) return dabigatranRule(p, med, clcr);
  return out;
}

/**
 * Dabigatran — ONE merged alert (replaces dabigatran-avoid / -reduce-renal / -age-75-79).
 * Includes rate-control rule R9 (verapamil).
 */
export function dabigatranRule(p: PatientInput, med: Medication, clcr: number): CdssAlert[] {
  const c = RULES.dabigatran;
  const P = RULES.priority;
  if (clcr < c.clcrAvoid) return [doseAlert('dabigatran-avoid', med, 'Avoid dabigatran (CrCl <30 mL/min)',
    `CrCl = ${clcr} mL/min. Dabigatran is contraindicated.`, [`CrCl ${clcr} mL/min`], 'DISCONTINUE',
    P.contraindicated, 'Dabigatran SmPC', 'Stop dabigatran and switch to a suitable anticoagulant.')];

  const verapamil = findDrug(p.medications, ['verapamil']);
  const required = [
    p.age_at_encounter >= c.ageReduce && `Age ${p.age_at_encounter} ≥ ${c.ageReduce}`,
    verapamil && 'Concomitant verapamil (R9)',
  ].filter(Boolean) as string[];
  const consider = [
    p.age_at_encounter >= c.ageConsider && p.age_at_encounter < c.ageReduce && `Age ${p.age_at_encounter} (75–79)`,
    clcr <= c.clcrConsiderMax && `CrCl ${clcr} mL/min (30–50)`,
  ].filter(Boolean) as string[];

  if (doseMg(med.dose) !== 150 || (!required.length && !consider.length)) return [];
  const reasons = [...required, ...consider];
  return [doseAlert(
    'dabigatran-dose', med,
    required.length ? 'Reduce dabigatran to 110 mg BD' : 'Consider dabigatran 110 mg BD',
    `Reasons: ${reasons.join('; ')}.`, reasons, '110 mg BD', P.doseAdjustment, 'Dabigatran SmPC',
    required.length ? 'Reduce to 110 mg BD.' : 'Consider 110 mg BD based on individual bleeding and stroke risk.',
  )];
}

/** Missing-data reminders (adds diabetes and stroke; CHF/vascular already exist). */
export function missingDataReminders(p: PatientInput): CdssAlert[] {
  const labels: Record<keyof Comorbidities, string> = {
    chf: 'Heart failure (CHF)', hypertension: 'Hypertension', diabetes: 'Diabetes',
    stroke: 'Stroke/TIA', vascular: 'Vascular disease',
  };
  const out = (Object.keys(labels) as (keyof Comorbidities)[])
    .filter(k => p.comorbidities[k] === undefined || p.comorbidities[k] === null)
    .map(k => mk({
      id: `${k}-unknown`, severity: 'reminder', category: 'data-quality', group: 'Data Completeness',
      title: `${labels[k]} status undocumented`,
      detail: `${labels[k]} affects CHA₂DS₂-VASc scoring.`,
      recommendation: `Document ${labels[k].toLowerCase()} status.`, guideline: GUIDELINE.esc2024,
      priority: RULES.priority.reminder,
    }));
  if (p.bp_readings.length === 1) out.push(mk({
    id: 'bp-missing-second', severity: 'reminder', category: 'data-quality', group: 'BP',
    title: 'Only 1 BP reading recorded — obtain second reading',
    detail: `First reading: ${p.bp_readings[0].value} (${p.bp_readings[0].date}).`,
    recommendation: 'Obtain a second blood pressure reading.', guideline: 'MOH Malaysia CPG Hypertension',
    priority: RULES.priority.reminder, action: { kind: 'monitoring', prompt_order: 'Obtain second Blood Pressure reading' },
  }));
  return out;
}

/** Severe obesity: CrCl with actual weight may overestimate renal function. */
export function obesityReminder(p: PatientInput): CdssAlert[] {
  if (!p.weight_kg || p.weight_kg <= RULES.obesity.weightKgAbove) return [];
  if (!findDrug(p.medications, DRUGS.doac)) return [];
  return [mk({
    id: 'weight-over-120', severity: 'reminder', category: 'monitoring', group: 'Drug Safety',
    title: `Weight ${p.weight_kg} kg (>120 kg): limited DOAC data`,
    detail: 'CrCl (Cockcroft-Gault, actual weight) may overestimate renal function. Check carefully when CrCl is near a dose threshold.',
    recommendation: 'Apixaban or rivaroxaban have the most supporting data in severe obesity.',
    guideline: 'EHRA 2021 Practical Guide on NOACs', priority: RULES.priority.reminder,
  })];
}

/** Rate-control module: R1, R2, R4, R8 (R9 is inside dabigatranRule). */
export function rateControlRules(p: PatientInput): { alerts: CdssAlert[]; questions: string[] } {
  const r = RULES.rate;
  const P = RULES.priority;
  const alerts: CdssAlert[] = [];
  const questions: string[] = [];
  const hr = p.heart_rate_bpm;
  const rcDrugs = p.medications.filter(m => DRUGS.rateControl.some(n => lc(m.name).includes(n)));

  if (hr == null) {
    alerts.push(mk({ id: 'hr-missing', severity: 'reminder', category: 'data-quality', group: 'Rate Control',
      title: 'Resting heart rate not recorded', detail: 'Heart rate is needed for rate-control review.',
      recommendation: 'Record resting heart rate.', guideline: GUIDELINE.esc2024, priority: P.reminder }));
  } else if (hr >= r.hrUncontrolled) {
    alerts.push(mk({ id: 'R1-rate-uncontrolled', severity: 'alert', category: 'rate-control', group: 'Rate Control',
      title: `Ventricular rate not controlled (HR ${hr} bpm)`,
      detail: `Resting HR ${hr} bpm (target <${r.hrUncontrolled}).`,
      recommendation: 'Start or titrate rate control. Check LVEF before choosing a drug: beta-blocker or digoxin for any LVEF; diltiazem/verapamil only if LVEF >40%.',
      guideline: GUIDELINE.esc2024, priority: P.rateControl, supporting_values: { heart_rate: hr } }));
  } else {
    if (p.af_symptoms_persistent == null) questions.push('af_symptoms_persistent');
    else if (p.af_symptoms_persistent) alerts.push(mk({ id: 'R2-symptoms-persist', severity: 'reminder',
      category: 'rate-control', group: 'Rate Control',
      title: 'AF symptoms persist despite lenient rate control',
      detail: `Resting HR ${hr} bpm; clinician reports persistent symptoms.`,
      recommendation: 'Consider stricter rate control or referral for rhythm control.',
      guideline: GUIDELINE.esc2024, priority: P.reminder }));

    if (hr < r.bradyReminderBelow && rcDrugs.length) {
      const names = rcDrugs.map(m => m.name).join(', ');
      const digoxin = rcDrugs.some(m => lc(m.name).includes('digoxin'));
      alerts.push(mk({ id: 'R8-bradycardia', severity: hr < r.bradyAlertBelow ? 'alert' : 'reminder',
        category: 'rate-control', group: 'Rate Control',
        title: `Bradycardia on rate-control therapy (HR ${hr} bpm)`,
        detail: `HR ${hr} bpm on ${names}.`,
        recommendation: 'Review dose, ask about dizziness/syncope, consider ECG for AV block.'
          + (digoxin ? ' Check digoxin level and potassium.' : ''),
        guideline: 'Design decision (rule register R8)',
        priority: hr < r.bradyAlertBelow ? P.rateControl : P.reminder,
        supporting_values: { heart_rate: hr } }));
    }
  }

  const echoAge = p.latest_echo_date ? monthsBetween(p.latest_echo_date, p.encounter_date) : null;
  if (echoAge == null || echoAge > r.echoMaxAgeMonths) alerts.push(mk({
    id: 'R4-echo-due', severity: 'reminder', category: 'rate-control', group: 'Rate Control',
    title: echoAge == null ? 'No echocardiogram on record' : `Last echocardiogram ${echoAge} months ago`,
    detail: `No echocardiogram in the last ${r.echoMaxAgeMonths} months.`,
    recommendation: 'Consider transthoracic echocardiography to guide treatment (LVEF).',
    guideline: GUIDELINE.esc2024, priority: P.reminder }));

  return { alerts, questions };
}

// ───────────────────────────── Ordering and flags ─────────────────────────────

/** Highest priority first; alerts before reminders; the generic reassessment item last. */
export function sortAlerts(list: CdssAlert[]): CdssAlert[] {
  const prio = (a: CdssAlert) => (a.id === 'af-reevaluation-reassessment' ? RULES.priority.reassessment : a.priority);
  const sev = (a: CdssAlert) => (a.severity === 'alert' ? 0 : 1);
  return [...list].sort((a, b) => sev(a) - sev(b) || prio(b) - prio(a));
}

/** Patient-list flag "Dose Alert Active" — derive it from the alerts, never store it separately. */
export function hasDoseAlert(alerts: CdssAlert[]): boolean {
  return alerts.some(a => a.category === 'drug-dose' && a.severity === 'alert');
}

// ───────────────────────────── Clinic scope ─────────────────────────────

/**
 * Which eligible clinic an encounter belongs to, or null.
 * The combined label "Outpatient Cardiology / INR Clinic" is ambiguous: it returns 'cardiology',
 * so the import must record the actual clinic per encounter.
 */
export function clinicType(location?: string | null): ClinicType | null {
  if (!location) return null;
  const words = location.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);
  const has = (keys: readonly string[]) => keys.some(k => words.includes(k));
  if (has(RULES.clinics.cardiology)) return 'cardiology';
  if (has(RULES.clinics.inr)) return 'inr';
  return null;
}

// ───────────────────────────── Orchestrator ─────────────────────────────

/** Runs every corrected rule. Merge the result with the engine's unchanged rules (AF id, BP, HbA1c). */
export function runCorrectedRules(p: PatientInput): CorrectedOutput {
  const va = cha2ds2va(p);
  const vasc = cha2ds2vasc(p);
  const hb = hasBled(p);
  const clcr = clcrCockcroftGault(p);
  const onWarfarin = !!findDrug(p.medications, DRUGS.vka);
  const clinic = clinicType(p.clinic_location);
  const scores = { cha2ds2va: va, cha2ds2vasc: vasc, hasbled: hb, clcr,
    ttr: onWarfarin ? ttrRosendaal(p.inr_results, p.encounter_date) : null };
  const oac: OacDecision | 'valvular' = isConfirmedValvular(p) ? 'valvular' : oacDecision(vasc.total, p.sex);

  if (!clinic) return { scores, oac, alerts: [], reminders: [], questions: [],
    has_dose_alert: false, clinic_eligible: false, clinic: null };

  const rate = rateControlRules(p);

  const all = [
    ...strokePreventionRules(p, vasc),
    ...bleedingRules(p, hb),
    ...warfarinRules(p),
    ...doacDoseRules(p, clcr),
    ...missingDataReminders(p),
    ...obesityReminder(p),
    ...rate.alerts,
  ];
  const sorted = sortAlerts(all);
  return {
    scores,
    oac,
    alerts: sorted.filter(a => a.severity === 'alert'),
    reminders: sorted.filter(a => a.severity === 'reminder'),
    questions: [...(needsValveConfirmation(p) ? ['valve_confirmation'] : []), ...rate.questions],
    has_dose_alert: hasDoseAlert(sorted),
    clinic_eligible: true,
    clinic,
  };
}

// ───────────────────────────── Adapter ─────────────────────────────

/**
 * Maps the current patient object (as returned by the "/" route loader) to PatientInput.
 * Field names for heart rate, symptoms and echo date are NEW — rename them to match the EMR mapping.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromEmrPatient(p: any): PatientInput {
  return {
    patient_id: p.patient_id,
    clinic_location: p.clinic_location ?? null,
    sex: p.sex,
    age_at_encounter: p.age_at_encounter ?? p.age,
    encounter_date: p.encounter?.clinic_date,
    weight_kg: p.vitals?.weight_record?.value ?? p.vitals?.weight ?? null,
    bp_readings: p.vitals?.bp_readings ?? [],
    creatinine_umol_l: p.labs?.creatinine_record?.value ?? p.labs?.creatinine ?? null,
    inr_results: (p.labs?.inr_results ?? []).map((r: { value: number; date: string }) => ({ value: Number(r.value), date: r.date })),
    comorbidities: p.comorbidities ?? {},
    medications: p.medications ?? [],
    // The patient-list flag is_valvular is derived from ICD codes, so it is NOT used as confirmation.
    // Confirmation comes only from the clinician's answer, stored per encounter.
    is_valvular: false,
    diagnoses: p.diagnoses ?? [],
    valve_confirmation: p.valve_confirmation ?? null,
    heart_rate_bpm: p.vitals?.heart_rate ?? null,
    af_symptoms_persistent: p.af_symptoms_persistent ?? null,
    latest_echo_date: p.echo?.latest_date ?? null,
  };
}
