/**
 * Researcher scenario (F4): "set resting heart rate to 130 and see what happens" for benchmark
 * patient P005. Simulation on an in-memory clone; no data file is changed.
 */
import { describe, it, expect } from "vitest";
import benchmark from "@/shared/data/benchmark_patients.json";
import { normalizePatient } from "@/shared/lib/emr/mockAdapter.server";
import { evaluate } from "./engine";
import type { Patient } from "./types";

const base = (benchmark as Patient[]).find((x) => x.patient_id === "P005")!;

function run(hr?: number) {
  const clone = JSON.parse(JSON.stringify(base)) as Patient;
  if (hr !== undefined) {
    clone.vitals.heart_rate = hr;
    clone.vitals.heart_rate_date = clone.encounter?.clinic_date;
  }
  const r = evaluate(normalizePatient(clone), { afConfirmed: true });
  const ids = (l: { id: string }[]) => l.map((a) => a.id);
  return { r, alerts: ids(r.alerts), reminders: ids(r.reminders), all: [...ids(r.alerts), ...ids(r.reminders)] };
}

const OTHER_ALERTS = ["rivaroxaban-reduce", "bp-uncontrolled", "hba1c-high"];
const OTHER_REMINDERS = ["stroke-oac-continue", "R4-echo-due", "af-reevaluation-reassessment"];

describe("P005 resting heart rate scenario", () => {
  it("baseline: no HR recorded gives the 'not recorded' reminder and no rate alert", () => {
    const b = run();
    expect(b.reminders).toContain("hr-missing");
    expect(b.r.reminders.find((a) => a.id === "hr-missing")?.title).toBe("Resting heart rate not recorded");
    expect(b.alerts).toEqual(OTHER_ALERTS);
    expect(b.all).not.toContain("R1-rate-uncontrolled");
  });

  it("HR 130: 'not recorded' reminder is gone and the uncontrolled-rate alert appears", () => {
    const h = run(130);
    expect(h.all).not.toContain("hr-missing");
    const a = h.r.alerts.find((x) => x.id === "R1-rate-uncontrolled");
    expect(a?.severity).toBe("alert");
    expect(a?.title).toBe("Ventricular rate not controlled (HR 130 bpm)");
  });

  it("HR 130: every other P005 alert and reminder is unchanged", () => {
    const h = run(130);
    expect(h.alerts.filter((id) => id !== "R1-rate-uncontrolled")).toEqual(OTHER_ALERTS);
    expect(h.reminders).toEqual(OTHER_REMINDERS);
  });

  it("threshold: 109 is not flagged, 110 is flagged (>= 110)", () => {
    expect(run(109).all).not.toContain("R1-rate-uncontrolled");
    expect(run(110).alerts).toContain("R1-rate-uncontrolled");
    expect(run(109).all).not.toContain("hr-missing");
  });

  it("HR 55: no rate alert and no bradycardia alert (P005 takes no rate-control drug)", () => {
    const l = run(55);
    expect(l.all).not.toContain("R1-rate-uncontrolled");
    expect(l.all).not.toContain("R8-bradycardia");
    expect(l.all).not.toContain("hr-missing");
    expect(l.alerts).toEqual(OTHER_ALERTS);
    expect(l.reminders).toEqual(OTHER_REMINDERS);
  });
});
