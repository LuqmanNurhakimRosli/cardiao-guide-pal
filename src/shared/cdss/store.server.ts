/**
 * Supabase persistence for clinician answers and the audit trail.
 * Every call uses the clinician's own client (RLS: clinician_id = auth.uid()).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { SessionUser } from "@/shared/db/serverDb.server";
import type { AuditEntry, EncounterAnswers, Patient } from "./types";
import { CDSS_ENGINE_VERSION } from "./config";
import { CDSS_RULE_VERSION } from "./ruleManifest";
import { versionStamp } from "@/shared/version";

type Db = SupabaseClient<Database>;
type AuditRow = Database["public"]["Tables"]["cdss_audit_events"]["Row"];

export type AnswerQuestion = keyof EncounterAnswers;

const visitOf = (p: Patient) => p.encounter?.visit_id ?? `${p.patient_id}-no-visit`;

function fail(what: string, error: { message: string } | null): never {
  console.error(`[store] ${what}:`, error?.message);
  throw new Error(`Database error: ${what}`);
}

function parseAnswer(question: AnswerQuestion, raw: string): EncounterAnswers[AnswerQuestion] {
  if (question === "valve_confirmation") return raw as EncounterAnswers["valve_confirmation"];
  return raw === "true";
}

/** Current answers for each patient's encounter, keyed by patient_id. */
export async function loadAnswers(
  db: Db,
  patients: Patient[],
): Promise<Record<string, EncounterAnswers>> {
  if (!patients.length) return {};
  const { data, error } = await db
    .from("cdss_encounter_answers")
    .select("patient_id, visit_id, question, answer")
    .in(
      "patient_id",
      patients.map((p) => p.patient_id),
    );
  if (error) {
    // Pages still open if the database refuses reads (e.g. no_login.sql not run yet).
    console.error("[store] load answers:", error.message);
    return {};
  }

  const visitByPatient = new Map(patients.map((p) => [p.patient_id, visitOf(p)]));
  const out: Record<string, EncounterAnswers> = {};
  for (const row of data ?? []) {
    if (visitByPatient.get(row.patient_id) !== row.visit_id) continue;
    const q = row.question as AnswerQuestion;
    out[row.patient_id] = { ...out[row.patient_id], [q]: parseAnswer(q, row.answer) };
  }
  return out;
}

/** Answer + audit event in one transaction (DB function; the table itself is read-only to clinicians). */
export async function saveAnswer(
  db: Db,
  patient: Patient,
  question: AnswerQuestion,
  answer: boolean | string,
): Promise<void> {
  const { error } = await db.rpc("save_encounter_answer", {
    p_patient_id: patient.patient_id,
    p_visit_id: visitOf(patient),
    p_mrn: patient.mrn ?? "",
    p_question: question,
    p_answer: String(answer),
    p_engine_version: CDSS_ENGINE_VERSION,
    p_rule_version: CDSS_RULE_VERSION,
  });
  if (error) fail("save answer", error);
}

function categoryOf(alertId: string): string {
  if (alertId.startsWith("plan:")) return "plan";
  if (alertId.startsWith("score:")) return "score";
  if (alertId.startsWith("field:")) return "field-edit";
  if (alertId.startsWith("answer:")) return "clinician-answer";
  return "alert-action";
}

type AuditInput = Pick<AuditEntry, "alert_id" | "alert_title" | "action"> &
  Partial<
    Pick<
      AuditEntry,
      | "override_reason"
      | "override_reason_code"
      | "override_notes"
      | "defer_until"
      | "med_change"
      | "snapshot"
      | "request_id"
      | "visit_id"
      | "index_alert_date"
      | "research_window"
      | "clinician_plan"
    >
  >;

export async function insertAudit(
  db: Db,
  user: SessionUser,
  patient: Patient | undefined,
  e: AuditInput,
): Promise<AuditEntry> {
  const { data, error } = await db
    .from("cdss_audit_events")
    .insert({
      patient_id: patient?.patient_id ?? "unknown",
      mrn: patient?.mrn ?? "",
      visit_id: e.visit_id ?? (patient ? visitOf(patient) : "unknown"),
      clinician_id: user.userId,
      clinician_email: user.email,
      event_category: categoryOf(e.alert_id),
      alert_id: e.alert_id,
      alert_title: e.alert_title,
      action: e.action,
      reason_code: e.override_reason_code ?? null,
      reason_text: e.override_reason ?? null,
      notes: e.override_notes ?? null,
      defer_until: e.defer_until || null,
      medication_change: (e.med_change ?? null) as Json,
      // Stamp app + rules version into the snapshot so each row is traceable to a release.
      snapshot: { ...(e.snapshot ?? {}), ...versionStamp() } as Json,
      request_id: e.request_id ?? null,
      index_alert_date: e.index_alert_date ?? null,
      research_window: e.research_window ?? null,
      doctor_plan: e.clinician_plan?.doctor_plan ?? null,
      monitoring_plan: e.clinician_plan?.monitoring_plan ?? null,
      next_appointment_date: e.clinician_plan?.next_appointment_date || null,
      engine_version: CDSS_ENGINE_VERSION,
      rule_version: CDSS_RULE_VERSION,
    })
    .select()
    .single();
  if (error || !data) fail("insert audit event", error);
  return toAuditEntry(data);
}

export function toAuditEntry(r: AuditRow): AuditEntry {
  const snapshot = (r.snapshot ?? {}) as AuditEntry["snapshot"];
  return {
    id: r.id,
    patient_id: r.patient_id,
    mrn: r.mrn || undefined,
    alert_id: r.alert_id ?? "",
    alert_title: r.alert_title ?? "",
    action: r.action as AuditEntry["action"],
    override_reason: r.reason_text ?? undefined,
    override_reason_code: r.reason_code ?? undefined,
    override_notes: r.notes ?? undefined,
    defer_until: r.defer_until ?? undefined,
    med_change: (r.medication_change ?? undefined) as AuditEntry["med_change"],
    snapshot,
    request_id: r.request_id ?? undefined,
    engine_version: r.engine_version,
    rule_version: r.rule_version,
    visit_id: r.visit_id,
    clinician_id: r.clinician_id,
    clinician_email: r.clinician_email ?? undefined,
    index_alert_date: r.index_alert_date ?? undefined,
    research_window: (r.research_window ?? undefined) as AuditEntry["research_window"],
    clinician_plan:
      r.doctor_plan || r.monitoring_plan || r.next_appointment_date
        ? {
            doctor_plan: r.doctor_plan ?? undefined,
            monitoring_plan: r.monitoring_plan ?? undefined,
            next_appointment_date: r.next_appointment_date ?? undefined,
          }
        : undefined,
    timestamp: r.occurred_at,
  };
}

export async function listAudit(db: Db, patientId?: string, limit = 500): Promise<AuditEntry[]> {
  let q = db
    .from("cdss_audit_events")
    .select("*")
    .order("occurred_at", { ascending: false })
    .limit(limit);
  if (patientId) q = q.eq("patient_id", patientId);
  const { data, error } = await q;
  if (error) fail("list audit events", error);
  return (data ?? []).map(toAuditEntry);
}

/**
 * Accepted dose changes and the latest consultation plan, derived from the audit trail
 * (replaces the old in-memory medOrders / notes maps).
 */
export interface ClinicianOverlay {
  doses: Record<string, string>;
  plan?: NonNullable<Patient["clinician_plan"]>;
}

/** Patient records + this encounter's clinician answers, accepted dose changes and latest plan. */
export async function attachClinicianState(db: Db, patients: Patient[]): Promise<Patient[]> {
  const [answers, overlays] = await Promise.all([
    loadAnswers(db, patients),
    loadOverlays(
      db,
      patients.map((p) => p.patient_id),
    ),
  ]);
  return patients.map((p) => {
    const o = overlays[p.patient_id];
    return {
      ...p,
      encounter_answers: answers[p.patient_id] ?? {},
      medications: p.medications.map((m) =>
        o?.doses[m.name] ? { ...m, dose: o.doses[m.name] } : m,
      ),
      clinician_plan: { ...p.clinician_plan, ...o?.plan },
    };
  });
}

export async function loadOverlays(
  db: Db,
  patientIds: string[],
): Promise<Record<string, ClinicianOverlay>> {
  if (!patientIds.length) return {};
  const { data, error } = await db
    .from("cdss_audit_events")
    .select("*")
    .in("patient_id", patientIds)
    .or("medication_change.not.is.null,event_category.eq.plan")
    .order("occurred_at", { ascending: true });
  if (error) {
    console.error("[store] load clinician overlays:", error.message);
    return {};
  }

  const out: Record<string, ClinicianOverlay> = {};
  for (const row of data ?? []) {
    const o = (out[row.patient_id] ??= { doses: {} });
    const med = row.medication_change as { name?: string; new_dose?: string } | null;
    if (med?.name && med.new_dose) o.doses[med.name] = med.new_dose;
    if (row.event_category === "plan") {
      const snap = (row.snapshot ?? {}) as { values_used?: { medication_plan?: string } };
      o.plan = {
        doctor_plan: row.doctor_plan ?? undefined,
        monitoring_plan: row.monitoring_plan ?? undefined,
        next_appointment_date: row.next_appointment_date ?? undefined,
        medication_plan: snap.values_used?.medication_plan || undefined,
      };
    }
  }
  return out;
}
