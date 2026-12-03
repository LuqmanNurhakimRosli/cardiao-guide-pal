/** F3: the combined review must not say "continue" an OAC that a dose alert says to stop. */
import { describe, it, expect } from "vitest";
import benchmark from "@/shared/data/benchmark_patients.json";
import { normalizePatient } from "@/shared/lib/emr/mockAdapter.server";
import { evaluate } from "./engine";
import type { Patient } from "./types";

const run = (id: string) => {
  const p = (benchmark as Patient[]).map(normalizePatient).find((x) => x.patient_id === id);
  if (!p) throw new Error(`missing ${id}`);
  const r = evaluate(p, { afConfirmed: true });
  return [...r.alerts, ...r.reminders];
};

describe("OAC reminder consistency on benchmark patients", () => {
  it("P003 (CrCl 25.8, dabigatran): avoid alert present, no 'continue dabigatran'", () => {
    const all = run("P003");
    expect(all.map((a) => a.id)).toContain("dabigatran-avoid");
    expect(all.some((a) => /continue dabigatran/i.test(a.title))).toBe(false);
    expect(all.find((a) => a.id === "stroke-oac-switch")?.title).toMatch(/switch from Dabigatran/);
  });

  it("P005 (rivaroxaban dose reduction): continue reminder unchanged", () => {
    const all = run("P005");
    expect(all.find((a) => a.id === "stroke-oac-continue")?.title).toMatch(/continue Rivaroxaban/i);
    expect(all.map((a) => a.id)).not.toContain("stroke-oac-switch");
  });
});
