import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const TINY = /text-\[(?:8|9|10|10\.5|8\.5|11)(?:px)?\]/;
// Files still to be migrated. Remove an entry when its task is done; list must end empty.
const ALLOW: string[] = [
  "src/pages/alerts/accept.tsx",
  "src/pages/alerts/AlertsPage.tsx",
  "src/pages/alerts/defer.tsx",
  "src/pages/alerts/override.tsx",
  "src/pages/analytics/AnalyticsPage.tsx",
  "src/pages/assessment/AssessmentPage.tsx",
  "src/pages/assessment/components/AfConfirmationModal.tsx",
  "src/pages/assessment/components/AfEvidenceCard.tsx",
  "src/pages/assessment/components/Cha2ds2VascHybrid.tsx",
  "src/pages/assessment/components/EncounterQuestions.tsx",
  "src/pages/assessment/components/HasBledCalculator.tsx",
  "src/pages/assessment/components/MissingDataCard.tsx",
  "src/pages/assessment/components/ScoreEvidenceModal.tsx",
  "src/pages/audit/AuditPage.tsx",
  "src/pages/patients/PatientsPage.tsx",
  "src/pages/summary/SummaryPage.tsx",
  "src/pages/timeline/TimelinePage.tsx",
  "src/shared/components/layout/AppShell.tsx",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

describe("type scale floor", () => {
  it("has no text smaller than 12px", () => {
    const offenders = walk("src")
      .filter((f) => !ALLOW.some((a) => f.replaceAll("\\", "/").endsWith(a)))
      .filter((f) => TINY.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
