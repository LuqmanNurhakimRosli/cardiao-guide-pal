/**
 * Service layer — the bridge between UI components and the CDSS API.
 * Components should depend on this file, not on cdssApi directly.
 */
import { analyzePatient } from "@/pages/assessment/api/cdssApi";
import type { Patient, CdssResult } from "@/shared/cdss/types";
import type { ClinicianInputs } from "@/pages/assessment/hooks/usePatientState";

export interface CdssRunResult {
  ok: boolean;
  /** Full engine result from the server (uses the encounter's stored answers). */
  cdss?: CdssResult;
  source: "auto" | "hybrid" | "fallback";
  error?: string;
}

export async function runCDSS(
  patient: Patient | { patient_id: string },
  clinician_inputs?: ClinicianInputs,
): Promise<CdssRunResult> {
  try {
    const body =
      "diagnoses" in patient
        ? { patient: patient as Patient, clinician_inputs }
        : { patient_id: patient.patient_id, clinician_inputs };

    const r = await analyzePatient(body);
    if (!r.ok || !r.cdss) return { ok: false, source: "fallback", error: r.error };
    return { ok: true, cdss: r.cdss, source: r.meta?.input_source ?? "auto" };
  } catch (error) {
    console.error("CDSS API error:", error);
    return {
      ok: false,
      source: "fallback",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
