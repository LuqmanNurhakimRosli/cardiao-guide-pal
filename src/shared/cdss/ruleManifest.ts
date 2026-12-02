/**
 * Rule manifest (amendment v2, 2026-12-01).
 * Every clinical threshold comes from RULES in afcare-rules.ts (the reference implementation),
 * so it can be revised for clinical governance without touching rule logic.
 */
import { RULES, GUIDELINE } from "./afcare-rules";

export const CDSS_RULE_VERSION = "2026.12.01";

export { GUIDELINE };

export const CLINICAL_RULES = {
  ...RULES,
  hasBled: {
    ...RULES.hasBled,
    alertWording:
      "HAS-BLED ≥ 3: High bleeding risk. Note: Anticoagulation is not contraindicated solely by high HAS-BLED score; identify and address reversible bleeding risk factors.",
  },
  hba1c: {
    reviewThreshold: 7.0, // alert at > 7.0% (unchanged)
  },
} as const;

export const OVERRIDE_REASONS = [
  { code: "dose_appropriate", label: "Dose already appropriate" },
  { code: "clinical_judgement", label: "Clinical judgement" },
  { code: "contraindication_intolerance", label: "Contraindication / intolerance" },
  { code: "renal_function", label: "Renal function issue" },
  { code: "bleeding_risk", label: "Bleeding risk" },
  { code: "adherence", label: "Adherence issue" },
  { code: "monitoring_titration", label: "Monitoring / titration" },
  { code: "patient_preference", label: "Patient preference" },
  { code: "temporary_factor", label: "Temporary factor" },
  { code: "other", label: "Other" },
] as const;

export type OverrideReasonCode = (typeof OVERRIDE_REASONS)[number]["code"];

export const OVERRIDE_REASON_CODES = new Set<string>(OVERRIDE_REASONS.map((reason) => reason.code));
