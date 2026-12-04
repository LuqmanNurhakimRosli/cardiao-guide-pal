import { beforeEach, describe, expect, it } from "vitest";
import {
  hasAnsweredThisVisit,
  markAnsweredThisVisit,
  needsVisitConfirmation,
  resetVisitConfirmations,
} from "./visitConfirmation";

const ev = [{ source: "ECG", value: "AF" }] as never;

describe("visit confirmation", () => {
  beforeEach(() => resetVisitConfirmations());

  it("re-asks for a stored answer until answered this visit", () => {
    expect(needsVisitConfirmation({ status: "complete", afEvidence: ev }, false)).toBe(true);
    expect(needsVisitConfirmation({ status: "af_rejected", afEvidence: ev }, false)).toBe(true);
    expect(needsVisitConfirmation({ status: "complete", afEvidence: ev }, true)).toBe(false);
  });

  it("does not ask without AF evidence or outside the covered clinics", () => {
    expect(needsVisitConfirmation({ status: "complete", afEvidence: [] }, false)).toBe(false);
    expect(needsVisitConfirmation({ status: "not_run_clinic", afEvidence: ev }, false)).toBe(false);
    expect(needsVisitConfirmation({ status: "awaiting_confirmation", afEvidence: ev }, false)).toBe(
      false,
    );
  });

  it("tracks answers per patient and clears on reset", () => {
    markAnsweredThisVisit("P001");
    expect(hasAnsweredThisVisit("P001")).toBe(true);
    expect(hasAnsweredThisVisit("P002")).toBe(false);
    resetVisitConfirmations();
    expect(hasAnsweredThisVisit("P001")).toBe(false);
  });
});
