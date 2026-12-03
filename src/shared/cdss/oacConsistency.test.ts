import { describe, it, expect } from "vitest";
import { RULES } from "./afcare-rules";
import { reconcileOacReminder } from "./oacConsistency";
import type { CdssAlert } from "./types";

const P = RULES.priority;

const avoid = (drug: string, name: string): CdssAlert => ({
  id: `${drug}-avoid`,
  severity: "alert",
  category: "drug-dose",
  group: "Drug Safety",
  title: `Avoid ${drug} (CrCl <30 mL/min)`,
  detail: "CrCl = 25.8 mL/min.",
  rationale: [],
  recommendation: `Stop ${drug} and switch to a suitable anticoagulant.`,
  priority: P.contraindicated,
  action: { kind: "medication", medication: name, current_dose: "150 mg BD", suggested_dose: "DISCONTINUE" },
});

const cont = (name: string, dose: string): CdssAlert => ({
  id: "stroke-oac-continue",
  severity: "reminder",
  category: "stroke-risk",
  group: "Stroke Prevention",
  title: `OAC indicated — continue ${name}`,
  detail: `CHA₂DS₂-VASc = 3 (M). Patient is on ${name} ${dose}.`,
  rationale: ["Age 65-74: +1"],
  recommendation: `Continue ${name}; review dose and adherence.`,
  priority: P.reminder,
  action: { kind: "review" },
});

describe("reconcileOacReminder", () => {
  it("(a) dabigatran-avoid + continue Dabigatran → switch reminder, avoid alert unchanged", () => {
    const a = avoid("dabigatran", "Dabigatran");
    const c = cont("Dabigatran", "150 mg BD");
    const out = reconcileOacReminder([a, c]);

    expect(out).toHaveLength(2);
    expect(out[0]).toBe(a);
    expect(out.some((x) => /continue/i.test(x.title))).toBe(false);
    const s = out[1];
    expect(s.id).toBe("stroke-oac-switch");
    expect(s.title).toBe("OAC indicated — switch from Dabigatran (contraindicated)");
    expect(s.detail).toBe(c.detail);
    expect(s.detail).toContain("Patient is on Dabigatran 150 mg BD");
    expect(s.recommendation).toBe(
      "Stop Dabigatran (see the contraindication alert) and start a suitable anticoagulant; the stroke-prevention indication remains.",
    );
    expect(s.severity).toBe("reminder");
    expect(s.priority).toBe(c.priority);
    expect(s.action).toEqual(c.action);
    // No mutation of the input.
    expect(c.id).toBe("stroke-oac-continue");
  });

  it("(b) continue reminder alone → unchanged", () => {
    const list = [cont("Dabigatran", "150 mg BD")];
    expect(reconcileOacReminder(list)).toEqual(list);
  });

  it("(c) rivaroxaban-avoid + continue Rivaroxaban → switched", () => {
    const out = reconcileOacReminder([avoid("rivaroxaban", "Rivaroxaban"), cont("Rivaroxaban", "20 mg OD")]);
    expect(out[1].id).toBe("stroke-oac-switch");
    expect(out[1].title).toBe("OAC indicated — switch from Rivaroxaban (contraindicated)");
  });

  it("(d) dabigatran-avoid + continue for a different drug → unchanged", () => {
    const list = [avoid("dabigatran", "Dabigatran"), cont("Warfarin", "3 mg OD")];
    expect(reconcileOacReminder(list)).toEqual(list);
  });

  it("(e) dose-reduction alert (not a stop) + continue → unchanged", () => {
    const reduce: CdssAlert = {
      ...avoid("rivaroxaban", "Rivaroxaban"),
      id: "rivaroxaban-reduce",
      title: "Reduce rivaroxaban to 15 mg OD",
      priority: P.doseAdjustment,
      action: { kind: "medication", medication: "Rivaroxaban", current_dose: "20 mg OD", suggested_dose: "15 mg OD" },
    };
    const dabiDose: CdssAlert = { ...reduce, id: "dabigatran-dose", title: "Reduce dabigatran to 110 mg BD" };
    const l1 = [reduce, cont("Rivaroxaban", "20 mg OD")];
    const l2 = [dabiDose, cont("Dabigatran", "150 mg BD")];
    expect(reconcileOacReminder(l1)).toEqual(l1);
    expect(reconcileOacReminder(l2)).toEqual(l2);
  });

  it("preserves order and leaves other alerts untouched", () => {
    const other: CdssAlert = { ...cont("X", ""), id: "bp-high", title: "BP high", severity: "alert" };
    const out = reconcileOacReminder([cont("Dabigatran", "150 mg BD"), other, avoid("dabigatran", "Dabigatran")]);
    expect(out.map((x) => x.id)).toEqual(["stroke-oac-switch", "bp-high", "dabigatran-avoid"]);
    expect(out[1]).toBe(other);
  });
});
