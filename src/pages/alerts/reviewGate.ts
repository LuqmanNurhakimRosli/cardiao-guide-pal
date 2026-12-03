import type { CdssStatus } from "@/shared/cdss/types";

export type ReviewStep = "af" | "cha" | "hasbled" | "review";

/**
 * F5: the clinical order is AF confirmation → CHA₂DS₂-VASc → HAS-BLED → action review.
 * Returns the first step still missing for this encounter.
 */
export function nextRequiredStep(d: {
  status: CdssStatus;
  chaConfirmed: boolean | null | undefined;
  hasBledConfirmed: boolean | null | undefined;
}): ReviewStep {
  if (d.status !== "complete") return "af";
  if (d.chaConfirmed !== true) return "cha";
  if (d.hasBledConfirmed !== true) return "hasbled";
  return "review";
}

/** Review button text while a score still has to be confirmed (text, not colour alone). */
export const SCORE_FIRST_LABEL = {
  cha: "Confirm CHA₂DS₂-VASc first",
  hasbled: "Confirm HAS-BLED first",
} as const;
