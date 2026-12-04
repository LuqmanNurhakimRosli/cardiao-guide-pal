/**
 * Patient directory query (S-02): filtering, sorting and paging run on the server,
 * so the browser only receives one page of display fields.
 */
import { z } from "zod";

export const DIRECTORY_MAX_PAGE_SIZE = 50;
export const DIRECTORY_DEFAULT_PAGE_SIZE = 10;

export const directoryQuerySchema = z.object({
  q: z.string().max(100).optional().catch(undefined),
  cohort: z.enum(["all", "benchmark", "hospital"]).optional().catch(undefined),
  clinical: z
    .enum(["all", "stroke-risk", "bleeding-risk", "dose-alert", "valvular", "no-alerts"])
    .optional()
    .catch(undefined),
  drug: z.string().max(40).optional().catch(undefined),
  /** R-04: clinic of the encounter (from the engine). */
  site: z.enum(["all", "cardiology", "inr"]).optional().catch(undefined),
  sort: z
    .enum(["latest-visit", "highest-alerts", "highest-stroke", "highest-bleed", "id"])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  /** Rows per page (10 / 25 / 50; never more than DIRECTORY_MAX_PAGE_SIZE). */
  size: z.coerce
    .number()
    .pipe(z.union([z.literal(10), z.literal(25), z.literal(50)]))
    .optional()
    .catch(undefined),
});

export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;
export type CohortFilter = NonNullable<DirectoryQuery["cohort"]>;
export type ClinicalFilter = NonNullable<DirectoryQuery["clinical"]>;
export type SortOption = NonNullable<DirectoryQuery["sort"]>;

export interface PatientRow {
  patient_id: string;
  mrn?: string;
  name: string;
  age: number;
  sex: string;
  clinic_location: string;
  cohort: "benchmark" | "hospital";
  /** Scenario tag (fictional what-if patient, not a spec case). */
  scenario_label?: string;
  af_status: string;
  /** Clinician answer for this encounter; null = not yet confirmed. */
  af_confirmed: boolean | null;
  cha2ds2vasc_score?: number;
  has_bled_score?: number;
  /** OAC decision from sex-specific CHA2DS2-VASc thresholds. */
  oac?: "recommended" | "consider" | "not_indicated" | "valvular";
  /** Derived from diagnosis codes only: NOT a confirmation (L-12). */
  possible_valvular?: boolean;
  clinic: "cardiology" | "inr" | null;
  active_drug?: string;
  has_dose_alert?: boolean;
  alerts_count: number;
  reminders_count: number;
  visit_date?: string;
  visit_id?: string;
  executed: boolean;
  clinic_eligible: boolean;
}

export interface DirectoryStats {
  totalCohort: number;
  highStroke: number;
  highBleed: number;
  doseAlerts: number;
  valvular: number;
}

export interface DirectoryPage {
  rows: PatientRow[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  stats: DirectoryStats;
  cohortCounts: Record<CohortFilter, number>;
}

const inCohort = (p: PatientRow, cohort: CohortFilter) => cohort === "all" || p.cohort === cohort;

export function filterAndSort(rows: PatientRow[], query: DirectoryQuery): PatientRow[] {
  const cohort = query.cohort ?? "benchmark";
  const clinical = query.clinical ?? "all";
  const drug = (query.drug ?? "all").toLowerCase();
  const site = query.site ?? "all";
  const sort = query.sort ?? "latest-visit";
  const q = (query.q ?? "").trim().toLowerCase();

  const result = rows.filter((p) => {
    if (!inCohort(p, cohort)) return false;
    if (
      q &&
      !p.name.toLowerCase().includes(q) &&
      !p.patient_id.toLowerCase().includes(q) &&
      !(p.mrn ?? "").toLowerCase().includes(q)
    )
      return false;
    if (site !== "all" && p.clinic !== site) return false;
    if (clinical === "stroke-risk" && p.oac !== "recommended" && p.oac !== "valvular") return false;
    if (clinical === "bleeding-risk" && (p.has_bled_score ?? 0) < 3) return false;
    if (clinical === "dose-alert" && !p.has_dose_alert) return false;
    if (clinical === "valvular" && !p.possible_valvular) return false;
    if (clinical === "no-alerts" && p.alerts_count > 0) return false;
    if (drug !== "all" && !p.active_drug?.toLowerCase().includes(drug)) return false;
    return true;
  });

  return result.sort((a, b) => {
    switch (sort) {
      case "highest-alerts":
        return b.alerts_count - a.alerts_count;
      case "highest-stroke":
        return (b.cha2ds2vasc_score ?? 0) - (a.cha2ds2vasc_score ?? 0);
      case "highest-bleed":
        return (b.has_bled_score ?? 0) - (a.has_bled_score ?? 0);
      case "id":
        return a.patient_id.localeCompare(b.patient_id);
      default:
        return (
          (b.visit_date ?? "").localeCompare(a.visit_date ?? "") ||
          a.patient_id.localeCompare(b.patient_id)
        );
    }
  });
}

export function buildDirectoryPage(
  rows: PatientRow[],
  query: DirectoryQuery,
  pageSize: number,
): DirectoryPage {
  const size = Math.min(Math.max(1, pageSize), DIRECTORY_MAX_PAGE_SIZE);
  const filtered = filterAndSort(rows, query);
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  const page = Math.min(query.page ?? 1, totalPages);
  const cohortRows = rows.filter((p) => inCohort(p, query.cohort ?? "benchmark"));

  return {
    rows: filtered.slice((page - 1) * size, page * size),
    total: filtered.length,
    page,
    totalPages,
    pageSize: size,
    stats: {
      totalCohort: cohortRows.length,
      highStroke: cohortRows.filter((p) => p.oac === "recommended" || p.oac === "valvular").length,
      highBleed: cohortRows.filter((p) => (p.has_bled_score ?? 0) >= 3).length,
      doseAlerts: cohortRows.filter((p) => p.has_dose_alert).length,
      valvular: cohortRows.filter((p) => p.possible_valvular).length,
    },
    cohortCounts: {
      all: rows.length,
      benchmark: rows.filter((p) => p.cohort === "benchmark").length,
      hospital: rows.filter((p) => p.cohort === "hospital").length,
    },
  };
}
