import { describe, expect, it } from "vitest";
import benchmark from "@/shared/data/benchmark_patients.json";
import { normalizePatient } from "@/shared/lib/emr/mockAdapter.server";
import { evaluate } from "@/shared/cdss/engine";
import type { CdssResult, Patient } from "@/shared/cdss/types";
import { summarizeDecision } from "./decisionSummary";

const patient = (id: string) => {
  const p = (benchmark as Patient[]).map(normalizePatient).find((x) => x.patient_id === id);
  if (!p) throw new Error(`missing ${id}`);
  return p;
};

describe("summarizeDecision", () => {
  it("mirrors the engine's scores, OAC decision and alert counts once the CDSS ran", () => {
    const cdss = evaluate(patient("P001"), { afConfirmed: true });
    const s = summarizeDecision(cdss);
    expect(s.ran).toBe(true);
    expect(s.af.word).toBe("AF confirmed");
    expect(s.cha2ds2vasc).toBe(cdss.scores.cha2ds2vasc?.total);
    expect(s.hasBled?.total).toBe(cdss.scores.hasbled?.total);
    expect(s.oac.kind).toBe(`oac-${cdss.oac?.replace("_", "-")}`);
    expect(s.alerts).toBe(cdss.alerts.length);
    expect(s.reminders).toBe(cdss.reminders.length);
  });

  it("shows no scores, no OAC decision and no alerts while AF awaits confirmation", () => {
    const cdss = evaluate(patient("P001"), { afConfirmed: null });
    expect(cdss.status).toBe("awaiting_confirmation");
    const s = summarizeDecision(cdss);
    expect(s).toMatchObject({ ran: false, alerts: 0, reminders: 0 });
    expect(s.cha2ds2vasc).toBeUndefined();
    expect(s.hasBled).toBeUndefined();
    expect(s.af.word).toBe("AF awaiting confirmation");
    expect(s.oac.word).toBe("OAC pending AF confirmation");
  });

  it("never reports an OAC decision when the workflow did not complete", () => {
    const base = { status: "af_rejected", oac: "recommended", alerts: [], reminders: [] };
    const s = summarizeDecision({ ...base, scores: {} } as unknown as CdssResult);
    expect(s.oac.word).toBe("OAC not assessed");
    expect(s.af.word).toBe("AF not confirmed");
  });

  it("labels HAS-BLED at the engine's high-risk threshold", () => {
    const at = (total: number) =>
      summarizeDecision({
        status: "complete",
        scores: { hasbled: { total } },
        alerts: [],
        reminders: [],
      } as unknown as CdssResult).hasBled?.risk.word;
    expect(at(2)).toBe("Standard risk");
    expect(at(3)).toBe("High risk");
  });
});
