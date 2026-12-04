import type { CdssResult } from "@/shared/cdss/types";

/**
 * AF confirmation is asked once per "visit": opening a profile from the Patients directory,
 * switching patient, or reloading the page. Kept in memory only, never persisted.
 */
const confirmedThisVisit = new Set<string>();

export const hasAnsweredThisVisit = (patientId: string) => confirmedThisVisit.has(patientId);
export const markAnsweredThisVisit = (patientId: string) => void confirmedThisVisit.add(patientId);
/** Called when the Patients directory opens, so the next profile open asks again. */
export const resetVisitConfirmations = () => confirmedThisVisit.clear();

/**
 * True when AF evidence exists in a clinic the CDSS covers, but the doctor has not answered
 * in this visit (a stored answer from an earlier visit does not count).
 */
export function needsVisitConfirmation(
  cdss: Pick<CdssResult, "status" | "afEvidence">,
  answeredThisVisit: boolean,
): boolean {
  if (answeredThisVisit) return false;
  if (cdss.afEvidence.length === 0) return false;
  return cdss.status === "complete" || cdss.status === "af_rejected";
}
