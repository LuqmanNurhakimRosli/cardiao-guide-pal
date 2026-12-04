/**
 * Scenario patients P013-P015 (HR 130 + verapamil 80 mg TDS). Fictional, labelled "Scenario Case",
 * not part of the spec's 10-case table. Alert ids below were observed from the real engine.
 */
import { describe, it, expect } from "vitest";
import benchmark from "@/shared/data/benchmark_patients.json";
import { normalizePatient } from "@/shared/lib/emr/mockAdapter.server";
import { evaluate } from "./engine";
import type { Patient } from "./types";

function run(id: string) {
  const raw = (benchmark as Patient[]).find((x) => x.patient_id === id)!;
  const r = evaluate(normalizePatient(raw), { afConfirmed: true });
  return { raw, r, alerts: r.alerts.map((a) => a.id), reminders: r.reminders.map((a) => a.id) };
}

describe("HR 130 + verapamil scenario patients", () => {
  it("P013-P015 are labelled scenario cases, Cardiology clinic, resting HR 130 with a date", () => {
    for (const id of ["P013", "P014", "P015"]) {
      const { raw, r } = run(id);
      expect(raw.scenario_label).toBe("Scenario Case");
      expect(r.clinicEligible).toBe(true);
      expect(raw.vitals.heart_rate).toBe(130);
      expect(raw.vitals.heart_rate_date).toBeTruthy();
      expect(raw.medications.some((m) => m.name === "Verapamil" && m.dose === "80 mg TDS")).toBe(
        true,
      );
    }
    for (const id of ["P001", "P012"]) expect(run(id).raw.scenario_label).toBeUndefined();
  });

  it("P013 dabigatran + verapamil: reduce to 110 mg BD and rate alert", () => {
    const { r, alerts } = run("P013");
    expect(alerts).toEqual(["dabigatran-dose", "R1-rate-uncontrolled"]);
    expect(r.alerts[0].title).toBe("Reduce dabigatran to 110 mg BD");
    expect(r.alerts[1].title).toBe("Ventricular rate not controlled (HR 130 bpm)");
  });

  it("P014 apixaban + verapamil: only the rate alert, no dose alert", () => {
    expect(run("P014").alerts).toEqual(["R1-rate-uncontrolled"]);
  });

  it("P015 warfarin + bisoprolol + verapamil: only the rate alert (no rule flags the combination)", () => {
    const { alerts, reminders } = run("P015");
    expect(alerts).toEqual(["R1-rate-uncontrolled"]);
    expect(reminders).toContain("warfarin-inr-insufficient");
  });
});
