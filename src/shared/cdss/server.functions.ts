import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { evaluate } from "@/shared/cdss/engine";
import { classifyDateWindow } from "@/shared/cdss/researchTimeline";
import { valveFlags } from "@/shared/cdss/afcare-rules";
import {
  buildDirectoryPage,
  directoryQuerySchema,
  DIRECTORY_DEFAULT_PAGE_SIZE,
  DIRECTORY_MAX_PAGE_SIZE,
  filterAndSort,
  type PatientRow,
} from "@/shared/cdss/patientDirectory";
import { requireAuth } from "@/shared/auth/requireAuth";
import type { Session } from "@/shared/auth/requireAuth.server";
import type { Patient, AuditEntry, ClinicianAction } from "@/shared/cdss/types";

async function emr() {
  const { getEmrAdapter } = await import("@/shared/lib/emr/index.server");
  return getEmrAdapter();
}
async function store() {
  return import("@/shared/cdss/store.server");
}

async function withClinicianState(db: Session["db"], patients: Patient[]): Promise<Patient[]> {
  return (await store()).attachClinicianState(db, patients);
}

async function loadPatientState(db: Session["db"], id: string): Promise<Patient> {
  const patient = await (await emr()).getPatient(id);
  if (!patient) throw new Error("Patient not found");
  const [withState] = await withClinicianState(db, [patient]);
  return withState;
}

const cohortOf = (p: Patient): PatientRow["cohort"] =>
  (p as { cohort?: PatientRow["cohort"] }).cohort ??
  (p.patient_id.startsWith("REAL-") ? "hospital" : "benchmark");

/**
 * Directory / analytics row. Scores are a screening preview (as if AF were confirmed),
 * unless the clinician rejected AF for this encounter; af_confirmed shows the real status.
 */
function toPatientRow(p: Patient): PatientRow {
  const confirmed = p.encounter_answers?.af_confirmed;
  const cdss = evaluate(p, { afConfirmed: confirmed === false ? false : true });
  let af_status = "No AF";
  if (!cdss.clinicEligible) af_status = "CDSS not run";
  else if (cdss.hasAF) af_status = confirmed === false ? "AF rejected" : "AF";

  return {
    patient_id: p.patient_id,
    mrn: p.mrn,
    name: p.name,
    age: p.age_at_encounter ?? p.age,
    sex: p.sex,
    clinic_location: p.clinic_location,
    cohort: cohortOf(p),
    af_status,
    af_confirmed: confirmed ?? null,
    cha2ds2vasc_score: cdss.scores.cha2ds2vasc?.total,
    has_bled_score: cdss.scores.hasbled?.total,
    oac: cdss.oac,
    possible_valvular: (() => {
      const f = valveFlags(p.diagnoses);
      return f.mitralStenosis || f.prostheticValve;
    })(),
    clinic: cdss.clinic,
    active_drug:
      p.medications.find((m) =>
        ["warfarin", "apixaban", "dabigatran", "rivaroxaban", "edoxaban"].some((d) =>
          m.name.toLowerCase().includes(d),
        ),
      )?.name ?? "None",
    has_dose_alert: cdss.has_dose_alert,
    alerts_count: cdss.alerts.length,
    reminders_count: cdss.reminders.length,
    visit_date: p.encounter?.clinic_date,
    visit_id: p.encounter?.visit_id,
    executed: cdss.executed,
    clinic_eligible: cdss.clinicEligible,
  };
}

async function allRows(db: Session["db"]): Promise<PatientRow[]> {
  const patients = await withClinicianState(db, await (await emr()).listPatients());
  return patients.map(toPatientRow);
}

/** Patient picker: one page (≤50) of identification fields only. */
export const listPatients = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d?: { limit?: number }) => d ?? {})
  .handler(async ({ data }) => {
    const limit = Math.min(
      Math.max(1, data.limit ?? DIRECTORY_MAX_PAGE_SIZE),
      DIRECTORY_MAX_PAGE_SIZE,
    );
    const patients = await (await emr()).listPatients();
    return patients.slice(0, limit).map((p) => ({
      patient_id: p.patient_id,
      mrn: p.mrn,
      name: p.name,
    }));
  });

/** S-02: /patients directory — filtered, sorted and paged on the server (≤50 rows). */
export const listPatientsPage = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d: unknown) => directoryQuerySchema.parse(d ?? {}))
  .handler(async ({ data, context }) =>
    buildDirectoryPage(await allRows(context.db), data, data.size ?? DIRECTORY_DEFAULT_PAGE_SIZE),
  );

/** CSV export of the current directory filter (explicit, signed-in action). */
export const exportPatientsCsvRows = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d: unknown) => directoryQuerySchema.parse(d ?? {}))
  .handler(async ({ data, context }) => filterAndSort(await allRows(context.db), data));

/** Cohort analytics needs every row to compute aggregates. */
export const listPatientsWithAlerts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => allRows(context.db));

/** Patient + CDSS for this encounter, using the stored AF confirmation (U-01, U-02). */
export const getPatientWithCdss = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: { patient_id: string }) => d)
  .handler(async ({ data, context }) => {
    const patient = await loadPatientState(context.db, data.patient_id);
    return { patient, cdss: evaluate(patient) };
  });

const answerSchema = z.discriminatedUnion("question", [
  z.object({
    patient_id: z.string().min(1).max(64),
    question: z.literal("af_confirmed"),
    answer: z.boolean(),
  }),
  z.object({
    patient_id: z.string().min(1).max(64),
    question: z.literal("valve_confirmation"),
    answer: z.enum(["moderate_severe_ms", "mechanical_valve", "not_significant"]),
  }),
  z.object({
    patient_id: z.string().min(1).max(64),
    question: z.literal("af_symptoms_persistent"),
    answer: z.boolean(),
  }),
]);

/** Stores a clinician answer for this encounter (AF confirmation, valve type, AF symptoms) and re-runs the CDSS. */
export const saveEncounterAnswer = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: unknown) => answerSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { saveAnswer } = await store();
    const patient = await loadPatientState(context.db, data.patient_id);
    await saveAnswer(context.db, patient, data.question, data.answer);
    const updated = await loadPatientState(context.db, data.patient_id);
    return { patient: updated, cdss: evaluate(updated) };
  });

export const logAction = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      patient_id: string;
      alert_id: string;
      alert_title: string;
      action: ClinicianAction;
      override_reason?: string;
      override_reason_code?: string;
      override_notes?: string;
      defer_until?: string;
      med_change?: { name: string; new_dose: string };
      snapshot?: AuditEntry["snapshot"];
      request_id?: string;
      visit_id?: string;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { insertAudit } = await store();
    const patient = await (await emr()).getPatient(data.patient_id);
    const indexDate = patient?.encounter?.clinic_date ?? new Date().toISOString().slice(0, 10);
    const entry = await insertAudit(context.db, context.user, patient, {
      ...data,
      request_id: data.request_id ?? `REQ-${Date.now()}`,
      index_alert_date: indexDate,
      research_window: classifyDateWindow(new Date().toISOString().slice(0, 10), indexDate),
    });
    return { ok: true, entry };
  });

export const saveConsultationNotes = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      patient_id: string;
      doctor_plan?: string;
      medication_plan?: string;
      monitoring_plan?: string;
      next_appointment_date?: string;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { insertAudit } = await store();
    const patient = await (await emr()).getPatient(data.patient_id);
    const plan = {
      doctor_plan: data.doctor_plan,
      medication_plan: data.medication_plan,
      monitoring_plan: data.monitoring_plan,
      next_appointment_date: data.next_appointment_date,
    };
    await insertAudit(context.db, context.user, patient, {
      alert_id: "plan:consultation_notes",
      alert_title: "Clinician updated consultation & discharge notes",
      action: "accept",
      override_notes: `Plan: ${data.doctor_plan ?? "—"} | Meds: ${data.medication_plan ?? "—"} | Next Review: ${data.next_appointment_date ?? "—"}`,
      clinician_plan: plan,
      snapshot: { values_used: { medication_plan: data.medication_plan ?? "" } },
    });
    return { ok: true, plan };
  });

export const getAuditLog = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => (await store()).listAudit(context.db));

export const logScoreCalculation = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: {
      patient_id: string;
      score_name: "CHA2DS2-VASc" | "HAS-BLED";
      total: number;
      source: "auto" | "hybrid" | "manual";
      high_risk: boolean;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { insertAudit } = await store();
    const patient = await (await emr()).getPatient(data.patient_id);
    const entry = await insertAudit(context.db, context.user, patient, {
      alert_id: `score:${data.score_name}`,
      alert_title: `${data.score_name} score = ${data.total} (${data.source}${data.high_risk ? ", high-risk" : ""})`,
      action: "accept",
      override_notes: `source=${data.source}`,
    });
    return { ok: true, entry };
  });

export const logFieldChange = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    (d: { patient_id: string; field: string; old_value: string; new_value: string }) => d,
  )
  .handler(async ({ data, context }) => {
    const { insertAudit } = await store();
    const patient = await (await emr()).getPatient(data.patient_id);
    const entry = await insertAudit(context.db, context.user, patient, {
      alert_id: `field:${data.field}`,
      alert_title: `Clinician edited ${data.field}: ${data.old_value} → ${data.new_value}`,
      action: "accept",
      override_notes: `field=${data.field}`,
    });
    return { ok: true, entry };
  });

/** Latest Accept / Override / Defer per alert for one patient. */
export const getPatientActions = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: { patient_id: string }) => d)
  .handler(async ({ data, context }) => {
    const events = await (await store()).listAudit(context.db, data.patient_id);
    const latest = new Map<string, AuditEntry>();
    for (const e of events) {
      if (e.action === "answer" || e.alert_id.includes(":")) continue;
      if (!latest.has(e.alert_id)) latest.set(e.alert_id, e);
    }
    return [...latest.values()];
  });
