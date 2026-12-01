/**
 * Acceptance check #2 of the amendment v2 spec: the integrated engine, fed the benchmark
 * dataset through the EMR adapter, must reproduce the "Output jangkaan 10 kes AF" table.
 */
import { describe, it, expect } from "vitest";
import benchmark from "@/shared/data/benchmark_patients.json";
import { normalizePatient } from "@/shared/lib/emr/mockAdapter.server";
import { evaluate, NOT_RUN_CLINIC_REASON } from "./engine";
import type { Patient } from "./types";

const patients = (benchmark as Patient[]).map(normalizePatient);
const byId = (id: string) => {
  const p = patients.find((x) => x.patient_id === id);
  if (!p) throw new Error(`missing ${id}`);
  return p;
};
const run = (id: string) => evaluate(byId(id), { afConfirmed: true });
const ids = (list: { id: string }[]) => list.map((a) => a.id);

interface Expected {
  clinic: "cardiology" | "inr";
  vasc: number;
  hasbled: number;
  clcr: number;
  ttr: number | null | undefined; // undefined = not on warfarin, null = insufficient INR
  oac: "recommended" | "consider";
  alerts: string[];
  reminders?: string[];
  doseAlert: boolean;
}

const EXPECTED: Record<string, Expected> = {
  P001: {
    clinic: "cardiology",
    vasc: 6,
    hasbled: 1,
    clcr: 25.3,
    ttr: undefined,
    oac: "recommended",
    alerts: ["apixaban-reduce"],
    doseAlert: true,
  },
  P002: {
    clinic: "cardiology",
    vasc: 6,
    hasbled: 3,
    clcr: 45.4,
    ttr: 44.9,
    oac: "recommended",
    alerts: ["warfarin-inr-out", "warfarin-ttr-low", "hasbled-high-risk"],
    doseAlert: true,
  },
  P003: {
    clinic: "cardiology",
    vasc: 3,
    hasbled: 1,
    clcr: 25.8,
    ttr: undefined,
    oac: "recommended",
    alerts: ["dabigatran-avoid"],
    doseAlert: true,
  },
  P005: {
    clinic: "cardiology",
    vasc: 6,
    hasbled: 1,
    clcr: 23.8,
    ttr: undefined,
    oac: "recommended",
    alerts: ["rivaroxaban-reduce"],
    doseAlert: true,
  },
  P006: {
    clinic: "inr",
    vasc: 3,
    hasbled: 1,
    clcr: 53.3,
    ttr: null,
    oac: "recommended",
    alerts: [],
    reminders: ["warfarin-inr-insufficient"],
    doseAlert: false,
  },
  P007: {
    clinic: "cardiology",
    vasc: 2,
    hasbled: 1,
    clcr: 58.2,
    ttr: undefined,
    oac: "recommended",
    alerts: [],
    reminders: ["chf-unknown", "diabetes-unknown", "vascular-unknown", "bp-missing-second"],
    doseAlert: false,
  },
  P008: {
    clinic: "inr",
    vasc: 3,
    hasbled: 2,
    clcr: 40.6,
    ttr: 55.2,
    oac: "recommended",
    alerts: ["warfarin-ttr-low"],
    doseAlert: true,
  },
  P010: {
    clinic: "cardiology",
    vasc: 4,
    hasbled: 1,
    clcr: 46.2,
    ttr: undefined,
    oac: "recommended",
    alerts: ["dabigatran-dose"],
    doseAlert: true,
  },
  P011: {
    clinic: "cardiology",
    vasc: 2,
    hasbled: 1,
    clcr: 59.0,
    ttr: undefined,
    oac: "recommended",
    alerts: ["dabigatran-dose"],
    doseAlert: true,
  },
  P012: {
    clinic: "cardiology",
    vasc: 1,
    hasbled: 0,
    clcr: 54.2,
    ttr: undefined,
    oac: "consider",
    alerts: ["edoxaban-reduce"],
    doseAlert: true,
  },
};

describe("Engine reproduces the spec table for the 10 benchmark AF cases", () => {
  for (const [id, e] of Object.entries(EXPECTED)) {
    it(id, () => {
      const r = run(id);
      expect(r.status).toBe("complete");
      expect(r.clinic).toBe(e.clinic);
      expect(r.scores.cha2ds2vasc?.total).toBe(e.vasc);
      expect(r.scores.hasbled?.total).toBe(e.hasbled);
      expect(r.scores.clcr).toBe(e.clcr);
      if (e.ttr === undefined) expect(r.scores.ttr).toBeUndefined();
      else if (e.ttr === null) expect(r.scores.ttr).toBeNull();
      else expect(r.scores.ttr?.percent).toBe(e.ttr);
      expect(r.oac).toBe(e.oac);
      // Spec-listed dose / INR / bleeding alerts must all be present (BP/HbA1c alerts may add to them).
      for (const a of e.alerts) expect(ids(r.alerts)).toContain(a);
      for (const a of e.reminders ?? []) expect(ids(r.reminders)).toContain(a);
      expect(r.has_dose_alert).toBe(e.doseAlert);
      // Rate-control fields are not mapped yet → hr-missing and R4-echo-due for every case.
      expect(ids(r.reminders)).toEqual(expect.arrayContaining(["hr-missing", "R4-echo-due"]));
    });
  }

  it("P010 is Reduce, P011 is Consider", () => {
    expect(run("P010").alerts.find((a) => a.id === "dabigatran-dose")?.title).toMatch(/^Reduce/);
    expect(run("P011").alerts.find((a) => a.id === "dabigatran-dose")?.title).toMatch(/^Consider/);
  });

  it("P001: apixaban alert is listed first (U-03)", () => {
    expect(run("P001").alerts[0].id).toBe("apixaban-reduce");
  });

  it("reassessment is a reminder at the bottom (U-03)", () => {
    const r = run("P001");
    expect(ids(r.alerts)).not.toContain("af-reevaluation-reassessment");
    expect(r.reminders.at(-1)?.id).toBe("af-reevaluation-reassessment");
  });

  it("P004 and P009 are not AF: no CDSS output", () => {
    for (const id of ["P004", "P009"]) {
      const r = run(id);
      expect(r.status).toBe("no_af");
      expect(r.alerts).toEqual([]);
      expect(r.reminders).toEqual([]);
    }
  });
});

describe("Gates (C-01, U-01, U-06)", () => {
  it("before AF confirmation: no findings, scores empty, CrCl still shown", () => {
    const r = evaluate(byId("P001"));
    expect(r.status).toBe("awaiting_confirmation");
    expect(r.alerts).toEqual([]);
    expect(r.scores.cha2ds2vasc).toBeUndefined();
    expect(r.scores.clcr).toBe(25.3);
  });

  it("stored encounter answer confirms AF", () => {
    const r = evaluate({ ...byId("P001"), encounter_answers: { af_confirmed: true } });
    expect(r.status).toBe("complete");
  });

  it("encounter outside Cardiology / INR clinic: CDSS not run", () => {
    const r = evaluate(
      { ...byId("P001"), clinic_location: "Family Medicine Clinic" },
      { afConfirmed: true },
    );
    expect(r.status).toBe("not_run_clinic");
    expect(r.reason).toBe(NOT_RUN_CLINIC_REASON);
    expect(r.alerts).toEqual([]);
    expect(r.reminders).toEqual([]);
    expect(r.has_dose_alert).toBe(false);
  });

  it("empty BP readings ('/') are ignored", () => {
    const p = byId("P001");
    const r = evaluate(
      {
        ...p,
        vitals: {
          ...p.vitals,
          bp_readings: [{ value: "/", date: "2026-08-26" }],
          bp_latest: "/",
          bp_second: undefined,
        },
      },
      { afConfirmed: true },
    );
    expect(ids(r.reminders)).toContain("hasbled-sbp-missing");
    expect(ids(r.reminders)).not.toContain("bp-missing-second");
  });
});
