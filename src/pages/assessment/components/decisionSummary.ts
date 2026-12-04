/**
 * Presentation-only mapping from a CDSS result to the decision strip's items.
 * No clinical logic: every word mirrors a field the engine already computed, and wording
 * follows the existing dashboard, patient list and analytics exports.
 */
import { CLINICAL_RULES } from "@/shared/cdss/ruleManifest";
import type { CdssResult } from "@/shared/cdss/types";

export type StripKind =
  | "af-confirmed"
  | "af-awaiting"
  | "af-rejected"
  | "af-none"
  | "af-not-run"
  | "oac-recommended"
  | "oac-consider"
  | "oac-not-indicated"
  | "oac-valvular"
  | "oac-pending"
  | "oac-none"
  | "bleed-high"
  | "bleed-standard";

export type StripTone = "ok" | "warn" | "alert" | "muted";

export interface StripState {
  /** Stable key the component maps to an icon. */
  kind: StripKind;
  word: string;
  tone: StripTone;
}

export interface DecisionSummary {
  /** Findings and scores exist only once the CDSS ran for a confirmed AF encounter (U-01). */
  ran: boolean;
  af: StripState;
  cha2ds2vasc?: number;
  hasBled?: { total: number; risk: StripState };
  oac: StripState;
  alerts: number;
  reminders: number;
}

const AF: Record<CdssResult["status"], StripState> = {
  complete: { kind: "af-confirmed", word: "AF confirmed", tone: "ok" },
  awaiting_confirmation: { kind: "af-awaiting", word: "AF awaiting confirmation", tone: "warn" },
  af_rejected: { kind: "af-rejected", word: "AF not confirmed", tone: "muted" },
  no_af: { kind: "af-none", word: "No AF evidence", tone: "muted" },
  not_run_clinic: { kind: "af-not-run", word: "CDSS not run (clinic)", tone: "muted" },
};

const OAC: Record<NonNullable<CdssResult["oac"]>, StripState> = {
  recommended: { kind: "oac-recommended", word: "OAC recommended", tone: "alert" },
  consider: { kind: "oac-consider", word: "OAC to consider", tone: "warn" },
  not_indicated: { kind: "oac-not-indicated", word: "OAC not indicated", tone: "muted" },
  valvular: { kind: "oac-valvular", word: "Valvular AF (warfarin)", tone: "alert" },
};

function oacState(cdss: Pick<CdssResult, "status" | "oac">): StripState {
  if (cdss.status === "complete" && cdss.oac) return OAC[cdss.oac];
  if (cdss.status === "awaiting_confirmation") {
    return { kind: "oac-pending", word: "OAC pending AF confirmation", tone: "muted" };
  }
  return { kind: "oac-none", word: "OAC not assessed", tone: "muted" };
}

export function summarizeDecision(cdss: CdssResult): DecisionSummary {
  const ran = cdss.status === "complete";
  const hb = ran ? cdss.scores.hasbled?.total : undefined;
  return {
    ran,
    af: AF[cdss.status],
    cha2ds2vasc: ran ? cdss.scores.cha2ds2vasc?.total : undefined,
    hasBled:
      hb == null
        ? undefined
        : {
            total: hb,
            // Same threshold the engine uses for its hasbled-high-risk alert.
            risk:
              hb >= CLINICAL_RULES.hasBled.highRiskThreshold
                ? { kind: "bleed-high", word: "High risk", tone: "alert" }
                : { kind: "bleed-standard", word: "Standard risk", tone: "muted" },
          },
    oac: oacState(cdss),
    alerts: ran ? cdss.alerts.length : 0,
    reminders: ran ? cdss.reminders.length : 0,
  };
}
