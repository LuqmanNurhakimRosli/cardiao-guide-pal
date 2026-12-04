/* eslint-disable @typescript-eslint/no-explicit-any */
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  hasAnsweredThisVisit,
  markAnsweredThisVisit,
  needsVisitConfirmation,
} from "@/pages/assessment/visitConfirmation";
import { logFieldChange, logScoreCalculation } from "@/shared/cdss/server.functions";
import { usePatientState, type ClinicianInputs } from "@/pages/assessment/hooks/usePatientState";
import { AppShell } from "@/shared/components/layout/AppShell";
import { SplitPane } from "@/shared/components/layout/SplitPane";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { HasBledCalculator } from "@/pages/assessment/components/HasBledCalculator";
import { Cha2ds2VascHybrid } from "@/pages/assessment/components/Cha2ds2VascHybrid";
import { AfEvidenceCard } from "@/pages/assessment/components/AfEvidenceCard";
import { AfConfirmationModal } from "@/pages/assessment/components/AfConfirmationModal";
import {
  Cha2ds2VaConfirmationModal,
  HasBledConfirmationModal,
} from "@/pages/assessment/components/ScoreEvidenceModal";
import { MissingDataCard } from "@/pages/assessment/components/MissingDataCard";
import { ClinicGateBanner } from "@/pages/assessment/components/ClinicGateBanner";
import { DecisionStrip } from "@/pages/assessment/components/DecisionStrip";
import {
  RateControlCard,
  ValveConfirmationCard,
} from "@/pages/assessment/components/EncounterQuestions";
import { useEncounterAnswer } from "@/pages/assessment/hooks/useEncounterAnswer";
import { nextRequiredStep, SCORE_FIRST_LABEL } from "@/pages/alerts/reviewGate";
import { AWAITING_CONFIRMATION_REASON, NOT_RUN_CLINIC_REASON, evaluate } from "@/shared/cdss/engine";
import { DRUGS, valveFlags } from "@/shared/cdss/afcare-rules";
import { parseBP } from "@/shared/cdss/rules/bloodPressure";
import { CDSS_RULE_VERSION, CLINICAL_RULES } from "@/shared/cdss/ruleManifest";
import { alertTone, countLabel } from "@/shared/cdss/alertTone";

const CRCL_EGFR_TOOLTIP =
  "CrCl and eGFR are different measures; DOAC doses use CrCl with actual body weight.";
import {
  Heart,
  Activity,
  FlaskConical,
  Pill,
  User,
  FileText,
  AlertTriangle,
  Info,
  ArrowRight,
  Save,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Building2,
  Stethoscope,
  ShieldAlert,
  ArrowRightLeft,
  Check,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import type { Patient, CdssEvaluationResult } from "@/shared/cdss/types";

const FIELD_LABELS: Partial<Record<keyof ClinicianInputs, string>> = {
  chf: "CHF / LV dysfunction",
  hypertension: "Hypertension",
  diabetes: "Diabetes",
  stroke: "Stroke / TIA",
  vascular: "Vascular disease",
  age: "Age",
  sex: "Sex",
  abnormalLiver: "Abnormal liver",
  bleedingHistory: "Prior bleeding",
  alcohol: "Excess alcohol",
  hb_hypertension: "HAS-BLED Hypertension",
  hb_abnormalRenal: "HAS-BLED Abnormal renal",
  hb_stroke: "HAS-BLED Stroke",
  hb_labileINR: "HAS-BLED Labile INR",
  hb_elderly: "HAS-BLED Elderly",
  hb_drugs: "HAS-BLED Drugs",
};

interface AssessmentPageProps {
  current: {
    patient: Patient;
    cdss: CdssEvaluationResult;
  };
}

export function AssessmentPage({ current }: AssessmentPageProps) {
  const { patient } = current;
  const navigate = useNavigate();

  const state = usePatientState(patient);
  const {
    draft,
    inputs,
    dirty,
    setField,
    commitField,
    reset,
    saveAndRecalculate,
    draftCdss,
    draftPatient,
    cdss,
    loading,
    error,
    source,
  } = state;

  const logField = useServerFn(logFieldChange);
  const logScore = useServerFn(logScoreCalculation);
  const [saveFlash, setSaveFlash] = useState(false);
  const [manualScoreModal, setManualScoreModal] = useState<"cha" | "hasbled" | null>(null);
  // Set when the clinician closes the sheet, so an auto-opened panel can be dismissed too.
  const [panelDismissed, setPanelDismissed] = useState(false);

  const handleSave = async () => {
    const before = inputs;
    const after = draft;
    const changedKeys: (keyof ClinicianInputs)[] = [];
    (Object.keys(after) as (keyof ClinicianInputs)[]).forEach((k) => {
      if (k === "_lastSavedAt") return;
      if (before[k] !== after[k]) changedKeys.push(k);
    });

    saveAndRecalculate();

    await Promise.all(
      changedKeys.map((k) =>
        logField({
          data: {
            patient_id: patient.patient_id,
            field: FIELD_LABELS[k] ?? String(k),
            old_value: String(before[k] ?? "—"),
            new_value: String(after[k] ?? "—"),
          },
        }).catch(() => {}),
      ),
    );

    const vasc = draftCdss.scores.cha2ds2vasc;
    if (vasc) {
      logScore({
        data: {
          patient_id: patient.patient_id,
          score_name: "CHA2DS2-VASc",
          total: vasc.total,
          source: changedKeys.length ? "hybrid" : "auto",
          high_risk: draftCdss.oac === "recommended",
        },
      }).catch(() => {});
    }

    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 2000);
  };

  const incompleteCha = useMemo(() => {
    const c = patient.comorbidities ?? {};
    const checks: (boolean | undefined)[] = [
      draft.chf ?? c.chf,
      draft.hypertension ?? c.hypertension,
      draft.diabetes ?? c.diabetes,
      draft.stroke ?? c.stroke,
      draft.vascular ?? c.vascular,
    ];
    return checks.some((v) => v === undefined || v === null);
  }, [draft, patient.comorbidities]);

  // AF is asked again on every profile open: until answered this visit, show the unconfirmed state.
  const [answeredThisVisit, setAnsweredThisVisit] = useState(() =>
    hasAnsweredThisVisit(patient.patient_id),
  );
  const awaitingVisit = needsVisitConfirmation(draftCdss, answeredThisVisit);
  const unconfirmedCdss = useMemo(
    () => (awaitingVisit ? evaluate(draftPatient, { afConfirmed: null }) : null),
    [awaitingVisit, draftPatient],
  );
  const livecdss = unconfirmedCdss ?? draftCdss;
  const isReal = (patient as any).cohort === "hospital" || patient.patient_id.startsWith("REAL-");
  // U-01: findings and scores exist only once the CDSS has run for a confirmed AF encounter.
  const ran = livecdss.status === "complete";
  const scoreText = (v?: number) => (ran && v != null ? String(v) : "—");
  const anticoagulant = patient.medications.find((m) =>
    [...DRUGS.doac, ...DRUGS.vka].some((d) => m.name.toLowerCase().includes(d)),
  );
  const valve = valveFlags(patient.diagnoses);
  const valveAnswer = patient.encounter_answers?.valve_confirmation;
  const latestInr = [...(patient.labs.inr_results ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  )[0];
  const ttr = livecdss.scores.ttr;
  // Valid readings only (an empty "/" is not a reading), latest first.
  const validBp = (patient.vitals.bp_readings ?? [])
    .filter((r) => parseBP(r.value))
    .sort((a, b) => b.date.localeCompare(a.date));
  const { submit, saving: savingAnswer, error: answerError } = useEncounterAnswer(patient.patient_id);
  const submitAnswer: typeof submit = async (a) => {
    const saved = await submit(a);
    if (saved && a.question === "af_confirmed") {
      markAnsweredThisVisit(patient.patient_id);
      setAnsweredThisVisit(true);
    }
    return saved;
  };
  // Score checks open in a side panel; the dashboard shifts left to stay visible beside it.
  // Auto-open only in the docked layout; below 1280px the panel is a covering sheet and opens on request.
  const docked = useMediaQuery("(min-width: 1280px)");
  const chaPanelOpen =
    !panelDismissed &&
    (manualScoreModal === "cha" || (docked && ran && (draft.chaConfirmed ?? null) === null));
  const hasBledPanelOpen =
    !panelDismissed &&
    (manualScoreModal === "hasbled" ||
      (docked &&
        ran &&
        (draft.chaConfirmed ?? null) === true &&
        (draft.hasBledConfirmed ?? null) === null));
  const scorePanelOpen = chaPanelOpen || hasBledPanelOpen;
  const openScorePanel = (which: "cha" | "hasbled") => {
    setPanelDismissed(false);
    setManualScoreModal(which);
  };
  // F5: CHA₂DS₂-VASc, then HAS-BLED, must be confirmed before the action review.
  const reviewStep = nextRequiredStep({
    status: livecdss.status,
    chaConfirmed: draft.chaConfirmed,
    hasBledConfirmed: draft.hasBledConfirmed,
  });
  const scoreFirst = reviewStep === "cha" || reviewStep === "hasbled" ? reviewStep : null;
  const reviewDisabled = dirty || (!scoreFirst && incompleteCha);
  const openActionReview = () => {
    if (scoreFirst) openScorePanel(scoreFirst);
    else navigate({ to: "/alerts", search: { p: patient.patient_id } });
  };
  const panelLabel = countLabel(livecdss.alerts.length, livecdss.reminders.length);

  const scorePanel = (
    <>
      <Cha2ds2VaConfirmationModal
        open={chaPanelOpen}
        patient={patient}
        draft={draft}
        score={livecdss.scores.cha2ds2vasc?.total ?? 0}
        setField={setField}
        onConfirm={async () => {
          await commitField("chaConfirmed", true);
          setManualScoreModal(null);
        }}
        onResetToEmr={() => {
          setField("chf", undefined);
          setField("hypertension", undefined);
          setField("diabetes", undefined);
          setField("stroke", undefined);
          setField("vascular", undefined);
        }}
      />

      <HasBledConfirmationModal
        open={hasBledPanelOpen}
        patient={patient}
        draft={draft}
        score={livecdss.scores.hasbled?.total ?? 0}
        setField={setField}
        onConfirm={async () => {
          const res = await commitField("hasBledConfirmed", true);
          setManualScoreModal(null);
          if (res && res.alerts && res.alerts.length > 0) {
            navigate({ to: "/alerts", search: { p: patient.patient_id } });
          }
        }}
        onResetToEmr={() => {
          setField("hb_hypertension", undefined);
          setField("hb_abnormalRenal", undefined);
          setField("abnormalLiver", undefined);
          setField("hb_stroke", undefined);
          setField("bleedingHistory", undefined);
          setField("hb_labileINR", undefined);
          setField("hb_elderly", undefined);
          setField("hb_drugs", undefined);
          setField("alcohol", undefined);
        }}
      />
    </>
  );

  return (
    <AppShell selectedId={patient.patient_id} selectedName={patient.name}>
      <div className="flex flex-col md:h-full">
        <SplitPane
          open={scorePanelOpen}
          onOpenChange={(o) => setPanelDismissed(!o)}
          panelTitle="Score checks"
          panel={scorePanel}
        >
          <div className="@container mx-auto w-full max-w-[1600px]">
            <div className="px-4 @3xl:px-6 py-4 space-y-4">
              {/* Top Hero Patient Demographics Banner */}
              <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
                <div className="flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3.5">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 text-primary border border-primary/20 shadow-xs font-bold text-lg">
                      {patient.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                          {patient.name}
                        </h1>
                        <span className="font-mono text-xs font-bold rounded-md bg-primary/10 px-2 py-0.5 text-primary border border-primary/20">
                          {patient.patient_id}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                            isReal
                              ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20"
                              : "bg-blue-500/10 text-blue-700 border border-blue-500/20"
                          }`}
                        >
                          {isReal ? "HASA UiTM" : (patient.scenario_label ?? "Benchmark Case")}
                        </span>
                        {(valve.mitralStenosis || valve.prostheticValve) && (
                          <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-xs font-bold text-blue-600 border border-blue-500/20">
                            {valveAnswer === "moderate_severe_ms" ||
                            valveAnswer === "mechanical_valve"
                              ? "Valvular AF (confirmed)"
                              : valveAnswer === "not_significant"
                                ? "Valve disease not significant"
                                : "Possible valvular AF"}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          <strong>MRN:</strong>{" "}
                          <span className="font-mono">{patient.mrn ?? "—"}</span>
                        </span>
                        <span>
                          <strong>Age:</strong> {patient.age_at_encounter ?? patient.age} yrs
                        </span>
                        <span>
                          <strong>Sex:</strong> {patient.sex}
                        </span>
                        <span className="flex items-center gap-1">
                          <Building2 className="size-3 text-muted-foreground" />
                          {patient.clinic_location}
                        </span>
                        <span className="flex items-center gap-1 font-mono">
                          <Calendar className="size-3 text-muted-foreground" />
                          {patient.encounter?.clinic_date ?? "2026-08-26"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Clinical Status Summary */}
                  <div className="flex flex-wrap items-center gap-2 self-start @2xl:self-center">
                    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs shadow-2xs">
                      <Pill className="size-3.5 text-primary" />
                      <span className="text-muted-foreground font-medium">Active Rx:</span>
                      <span className="font-bold text-foreground font-mono">
                        {anticoagulant
                          ? `${anticoagulant.name} ${anticoagulant.dose ?? ""}`.trim()
                          : "No anticoagulant"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs shadow-2xs">
                      <ShieldAlert className="size-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground font-medium">CHA₂DS₂-VASc:</span>
                      <span className="font-bold text-foreground font-mono">
                        {scoreText(livecdss.scores.cha2ds2vasc?.total)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs shadow-2xs">
                      <Heart className="size-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground font-medium">HAS-BLED:</span>
                      <span className="font-bold text-foreground font-mono">
                        {scoreText(livecdss.scores.hasbled?.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <DecisionStrip
                cdss={livecdss}
                onOpenScore={openScorePanel}
                onReviewAlerts={openActionReview}
                reviewDisabled={reviewDisabled}
                scoreFirst={scoreFirst}
              />

              {patient.data_notes && patient.data_notes.length > 0 && (
                <div
                  role="note"
                  className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <ul className="space-y-0.5">
                    {patient.data_notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Clinical Grid Layout (Responsive 3-Column on Desktop, Stacked on Mobile/Tablet) */}
              <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-[260px_1fr] @6xl:grid-cols-[260px_1fr_360px]">
                {/* LEFT: Clinical Background & Diagnoses */}
                <aside className="space-y-3">
                  <Section
                    icon={<Stethoscope className="size-4 text-primary" />}
                    title="Comorbidities (EMR)"
                  >
                    <div className="space-y-1.5">
                      {Object.entries(patient.comorbidities).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between rounded-lg border border-border/50 bg-background/50 px-2.5 py-1.5 text-xs transition hover:bg-muted/30"
                        >
                          <span className="capitalize font-medium text-foreground/80">
                            {k.replace(/([A-Z])/g, " $1")}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                              v
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                                : "bg-muted text-muted-foreground border border-border/60"
                            }`}
                          >
                            {v ? "✓ Yes" : "No"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Section>

                  <Section
                    icon={<FileText className="size-4 text-purple-600" />}
                    title="Diagnoses & ECG"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {patient.diagnoses.map((d: string) => (
                          <span
                            key={d}
                            className="rounded-md bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 font-mono text-xs font-semibold text-purple-700 dark:text-purple-300"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                      <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                        <p className="font-semibold text-foreground text-xs mb-0.5">
                          Recorded Rhythm:
                        </p>
                        <p className="font-mono text-xs text-foreground/90 font-medium">
                          {patient.ecg_results.join(", ") || "Atrial Fibrillation"}
                        </p>
                      </div>
                    </div>
                  </Section>

                  {inputs._lastSavedAt && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                      <p className="font-bold text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="size-3.5" /> Session state persisted
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground font-mono">
                        Last saved: {new Date(inputs._lastSavedAt).toLocaleTimeString()}
                      </p>
                    </div>
                  )}
                </aside>

                {/* CENTER: CDSS Calculation Engine & Interactive Scorers */}
                <section className="space-y-3">
                  {!livecdss.clinicEligible ? (
                    <ClinicGateBanner clinic={patient.clinic_location} />
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="size-2 rounded-full bg-emerald-500 animate-pulse-dot" />
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          CDSS Decision Engine Online ·{" "}
                          {livecdss.clinic === "inr" ? "INR Clinic" : "Cardiology Clinic"}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground font-mono">
                        rules v{CDSS_RULE_VERSION}
                      </span>
                    </div>
                  )}

                  {livecdss.clinicEligible && livecdss.afEvidence.length > 0 && (
                    <AfEvidenceCard
                      evidence={livecdss.afEvidence}
                      confirmed={livecdss.afConfirmed}
                    />
                  )}

                  {ran && <ValveConfirmationCard patient={patient} cdss={livecdss} />}

                  {/* Vitals Grid */}
                  <Section
                    icon={<Activity className="size-4 text-blue-600" />}
                    title="Vitals & Encounters"
                  >
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
                      {[0, 1].map((i) => {
                        const r = validBp[i];
                        const sys = r ? (parseBP(r.value)?.sys ?? 0) : 0;
                        return (
                          <Stat
                            key={i}
                            label={i === 0 ? "BP (latest)" : "BP (second)"}
                            title={i === 0 ? "BP Latest" : "BP Second"}
                            value={r?.value ?? "—"}
                            unit={r?.value ? "mmHg" : undefined}
                            subLabel={r?.date ? `Measured: ${r.date}` : "No valid reading"}
                            abnormal={sys > 140 ? "high" : undefined}
                          />
                        );
                      })}
                      <Stat
                        label="Weight"
                        value={patient.vitals.weight ? `${patient.vitals.weight}` : "—"}
                        unit={patient.vitals.weight ? "kg" : undefined}
                        subLabel="Actual weight · used for CrCl"
                        abnormal={
                          patient.vitals.weight && patient.vitals.weight <= 60 ? "low" : undefined
                        }
                      />
                      <Stat
                        label="Resting HR"
                        value={
                          patient.vitals.heart_rate != null ? `${patient.vitals.heart_rate}` : "—"
                        }
                        unit={patient.vitals.heart_rate != null ? "bpm" : undefined}
                        subLabel={patient.vitals.heart_rate_date ?? "Not recorded"}
                        abnormal={
                          patient.vitals.heart_rate == null
                            ? undefined
                            : patient.vitals.heart_rate >= 110
                              ? "high"
                              : patient.vitals.heart_rate < 60
                                ? "low"
                                : undefined
                        }
                      />
                    </div>
                  </Section>

                  {/* Labs Grid */}
                  <Section
                    icon={<FlaskConical className="size-4 text-purple-600" />}
                    title="Laboratory Metrics & Clearance"
                  >
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
                      <Stat
                        label="Creatinine"
                        value={patient.labs.creatinine ? `${patient.labs.creatinine}` : "—"}
                        unit={
                          patient.labs.creatinine
                            ? (patient.labs.creatinine_unit ?? "µmol/L")
                            : undefined
                        }
                        subLabel={
                          patient.labs.creatinine_record?.date
                            ? `Sample: ${patient.labs.creatinine_record.date}`
                            : "Biochemistry"
                        }
                        badge="Renal"
                        abnormal={(patient.labs.creatinine ?? 0) >= 133 ? "high" : undefined}
                      />
                      <Stat
                        label="CrCl"
                        value={livecdss.scores.clcr != null ? `${livecdss.scores.clcr}` : "—"}
                        unit={livecdss.scores.clcr != null ? "mL/min" : undefined}
                        subLabel={
                          livecdss.scores.clcr != null
                            ? "Cockcroft-Gault, actual body weight · DOAC dosing"
                            : "Needs weight and creatinine"
                        }
                        badge="DOAC"
                        abnormal={(livecdss.scores.clcr ?? 100) < 50 ? "low" : undefined}
                        title={`CrCl (Cockcroft-Gault, mL/min) — used for DOAC dosing. ${CRCL_EGFR_TOOLTIP}`}
                      />
                      <Stat
                        label="eGFR"
                        value={
                          patient.labs.egfr_record?.value != null
                            ? `${patient.labs.egfr_record.value}`
                            : "—"
                        }
                        unit={
                          patient.labs.egfr_record?.value != null ? "mL/min/1.73 m²" : undefined
                        }
                        subLabel={
                          patient.labs.egfr_record?.date
                            ? `Reported: ${patient.labs.egfr_record.date}`
                            : "Not reported by lab"
                        }
                        badge="Lab"
                        abnormal={(patient.labs.egfr_record?.value ?? 100) < 60 ? "low" : undefined}
                        title={`eGFR (lab, mL/min/1.73 m²). ${CRCL_EGFR_TOOLTIP}`}
                      />
                      <Stat
                        label="HbA1c"
                        value={patient.labs.hba1c ? `${patient.labs.hba1c}` : "—"}
                        unit={patient.labs.hba1c ? "%" : undefined}
                        subLabel={
                          patient.labs.hba1c_record?.date
                            ? `Tested: ${patient.labs.hba1c_record.date}`
                            : patient.comorbidities.diabetes
                              ? "Diabetic (Target ≤7.0%)"
                              : "Non-diabetic"
                        }
                        badge="Glycaemic"
                        abnormal={(patient.labs.hba1c ?? 0) > 7.0 ? "high" : undefined}
                      />
                      <Stat
                        label="Warfarin INR / TTR"
                        value={
                          ttr
                            ? `TTR ${ttr.percent}%`
                            : ttr === null
                              ? "TTR —"
                              : latestInr
                                ? `INR ${latestInr.value}`
                                : "—"
                        }
                        subLabel={
                          ttr
                            ? `Rosendaal, ${ttr.count} INR, ${ttr.days} days (${ttr.start} – ${ttr.end})`
                            : ttr === null
                              ? "Insufficient INR data to calculate TTR"
                              : latestInr
                                ? `Latest INR ${latestInr.date} · target 2.0–3.0`
                                : "Not on warfarin"
                        }
                        badge="Warfarin"
                        abnormal={
                          ttr != null && ttr.percent < CLINICAL_RULES.ttr.alertBelowPercent
                            ? "check"
                            : undefined
                        }
                        title="TTR by Rosendaal linear interpolation over the last 12 months (INR 2.0–3.0). Target ≥60% (MOH AC-MTAC)."
                      />
                    </div>
                  </Section>

                  {/* Medications Summary */}
                  <Section
                    icon={<Pill className="size-4 text-emerald-600" />}
                    title="Current Medication Orders"
                  >
                    <ul className="space-y-2">
                      {patient.medications.map((m: import("@/shared/cdss/types").Medication) => (
                        <li
                          key={m.name}
                          className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-2xs"
                        >
                          <div>
                            <span className="font-bold text-foreground">{m.name}</span>
                            {m.dose && (
                              <span className="ml-2 font-mono text-primary font-semibold">
                                {m.dose}
                              </span>
                            )}
                          </div>
                          {m.indication && (
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                              {m.indication}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Section>

                  {ran && (
                    <>
                      <RateControlCard patient={patient} cdss={livecdss} />

                      <Cha2ds2VascHybrid
                        patient={patient}
                        draft={draft}
                        setField={setField}
                        onOpenModal={() => openScorePanel("cha")}
                      />

                      <HasBledCalculator
                        patient={patient}
                        draft={draft}
                        setField={setField}
                        onOpenModal={() => openScorePanel("hasbled")}
                      />

                      <MissingDataCard reminders={livecdss.reminders} />
                    </>
                  )}

                  {/* Sticky Floating Save & Recalculate Bar (Only shown when manual edits exist on the page) */}
                  {(dirty || saveFlash) && (
                    <div className="sticky bottom-3 z-20 rounded-xl border border-border bg-card/95 p-3.5 shadow-lg backdrop-blur-md animate-in fade-in slide-in-from-bottom-2">
                      <div className="flex flex-col @lg:flex-row items-start @lg:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {dirty ? (
                              <span className="flex size-2.5 rounded-full bg-amber-500 animate-pulse" />
                            ) : (
                              <span className="flex size-2.5 rounded-full bg-emerald-500" />
                            )}
                            <p className="text-xs font-bold text-foreground">
                              {dirty
                                ? "Unsaved Clinician Input Changes"
                                : "✓ Saved & CDSS Recalculated!"}
                            </p>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Recalculates guideline rules and writes snapshot to the audit log.
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 w-full @lg:w-auto justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={reset}
                            disabled={!dirty}
                            className="text-xs h-8"
                          >
                            <RotateCcw className="mr-1.5 size-3" /> Reset
                          </Button>
                          <Button
                            size="sm"
                            onClick={handleSave}
                            disabled={!dirty}
                            className="text-xs h-8 bg-primary text-primary-foreground font-semibold shadow-xs"
                          >
                            <Save className="mr-1.5 size-3" /> Save & Recalculate
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* RIGHT: Combined Clinical Alert Panel (top-20 clears the sticky decision strip) */}
                <aside className="space-y-3 @3xl:col-span-2 @6xl:col-span-1 @6xl:sticky @6xl:top-20 @6xl:self-start">
                  <div className="rounded-xl border border-border bg-card shadow-2xs overflow-hidden">
                    <div className="border-b border-border bg-muted/40 px-4 py-3">
                      <h2 className="text-sm font-bold text-foreground">
                        AF CDSS Combined Clinical Alert Panel
                      </h2>
                      <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground font-mono">
                        <span>{loading ? "⏳ Evaluating…" : `Source: ${source}`}</span>
                        {ran && (
                          <span className="font-semibold text-foreground" aria-label={panelLabel}>
                            {panelLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 space-y-3">
                      {!ran && (
                        <div
                          role="status"
                          className="rounded-xl border border-border bg-muted/40 p-4 text-xs"
                        >
                          <p className="text-sm font-bold text-foreground">
                            {livecdss.status === "awaiting_confirmation"
                              ? AWAITING_CONFIRMATION_REASON
                              : livecdss.status === "not_run_clinic"
                                ? NOT_RUN_CLINIC_REASON
                                : livecdss.status === "af_rejected"
                                  ? "AF not confirmed — CDSS workflow terminated"
                                  : "No AF evidence — CDSS workflow ended"}
                          </p>
                          <p className="mt-1 text-muted-foreground leading-relaxed">
                            No alerts or reminders have been generated for this encounter.
                          </p>
                          {livecdss.status === "awaiting_confirmation" && (
                            <Button
                              size="sm"
                              className="mt-3 h-11 w-full text-xs font-semibold"
                              disabled={savingAnswer}
                              onClick={() =>
                                submitAnswer({ question: "af_confirmed", answer: true })
                              }
                            >
                              Confirm AF diagnosis
                            </Button>
                          )}
                        </div>
                      )}

                      {ran && incompleteCha && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                          <p className="leading-snug">
                            <strong>Incomplete inputs:</strong> Confirm missing clinical fields
                            before clinical action.
                          </p>
                        </div>
                      )}

                      {ran && livecdss.alerts.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-foreground/70 mb-2">
                            Alerts ({livecdss.alerts.length})
                          </p>
                          <ul className="space-y-2">
                            {livecdss.alerts.map((al) => {
                              const tone = alertTone(al);
                              return (
                                <li
                                  key={al.id}
                                  className={`rounded-lg border border-l-4 p-2.5 text-xs ${tone.card}`}
                                >
                                  <p className={`text-xs font-bold ${tone.text}`}>{tone.label}</p>
                                  <p className="font-bold text-foreground leading-snug">
                                    {al.title}
                                  </p>
                                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                    {al.detail}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {ran && livecdss.reminders.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-sky-700 dark:text-sky-300 mb-2">
                            Reminders ({livecdss.reminders.length})
                          </p>
                          <ul className="space-y-2">
                            {livecdss.reminders.map((al) => (
                              <li
                                key={al.id}
                                className={`rounded-lg border border-l-4 p-2.5 text-xs ${alertTone(al).card}`}
                              >
                                <p className="font-semibold text-foreground leading-snug">
                                  {al.title}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {ran && livecdss.alerts.length === 0 && livecdss.reminders.length === 0 && (
                        <div
                          role="status"
                          className="rounded-xl border border-border bg-muted/40 p-4 text-xs"
                        >
                          <p className="font-bold text-foreground">
                            No alerts or reminders for this encounter
                          </p>
                          <Link
                            to="/summary"
                            search={{ p: patient.patient_id }}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                          >
                            <ClipboardList className="size-3.5" /> View Consultation Summary
                          </Link>
                        </div>
                      )}

                      {ran && (livecdss.alerts.length > 0 || livecdss.reminders.length > 0) && (
                        <div className="pt-1">
                          <Button
                            className="min-h-11 w-full text-xs font-semibold shadow-xs"
                            size="sm"
                            disabled={reviewDisabled}
                            onClick={openActionReview}
                          >
                            {scoreFirst ? SCORE_FIRST_LABEL[scoreFirst] : "Open Action Review"}
                            <ArrowRight className="ml-1.5 size-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </div>
          <AfConfirmationModal
            open={livecdss.status === "awaiting_confirmation" && !savingAnswer}
            evidence={livecdss.afEvidence}
            error={answerError}
            onConfirm={() => submitAnswer({ question: "af_confirmed", answer: true })}
            onReject={() => submitAnswer({ question: "af_confirmed", answer: false })}
          />
        </SplitPane>
      </div>
    </AppShell>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        {icon}
        {title}
      </h3>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0">
      <span className="capitalize text-muted-foreground">{k}</span>
      <span>{v}</span>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  abnormal,
  subLabel,
  badge,
  title,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  abnormal?: "high" | "low" | "check";
  subLabel?: string;
  badge?: string;
  title?: string;
}) {
  const state = abnormal;
  return (
    <div
      title={title}
      className={`flex min-h-[6.5rem] flex-col justify-between rounded-xl border p-3 ${
        state ? "border-amber-600/50 bg-amber-50 dark:bg-amber-500/10" : "border-border bg-card"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="label-meta">{label}</span>
        {badge && (
          <span className="shrink-0 rounded border border-primary/30 bg-primary/10 px-1.5 text-xs font-semibold text-primary">
            {badge}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span
          className={`value-lg ${state ? "text-amber-900 dark:text-amber-200" : "text-foreground"}`}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        {state && (
          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            <span aria-hidden="true">{state === "high" ? "▲" : state === "low" ? "▼" : "⚠"}</span>{" "}
            {state === "high" ? "High" : state === "low" ? "Low" : "Check"}
          </span>
        )}
      </div>
      {subLabel && <p className="text-xs leading-snug text-muted-foreground">{subLabel}</p>}
    </div>
  );
}
