import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/shared/components/layout/AppShell";
import { Button } from "@/shared/components/ui/button";
import {
  AlertTriangle,
  Info,
  ChevronDown,
  ArrowRight,
  User,
  Activity,
  Heart,
  Pill,
  ClipboardList,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ArrowLeft,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shared/components/ui/collapsible";
import type {
  Patient,
  CdssEvaluationResult,
  ClinicianAction,
  CdssAlert,
} from "@/shared/cdss/types";
import { CLINICAL_RULES } from "@/shared/cdss/ruleManifest";
import { parseBP } from "@/shared/cdss/rules/bloodPressure";
import { alertTone } from "@/shared/cdss/alertTone";

const CRCL_EGFR_TOOLTIP =
  "CrCl and eGFR are different measures; DOAC doses use CrCl with actual body weight.";

export interface QueuedAction {
  alertId: string;
  action: ClinicianAction;
  alertTitle: string;
}

interface AlertsPageProps {
  current: {
    patient: Patient;
    cdss: CdssEvaluationResult;
  };
}

export function AlertsPage({ current }: AlertsPageProps) {
  const { patient, cdss } = current;
  const navigate = useNavigate();

  // U-03: reassessment is a reminder now, listed after all alerts but keeping its checklist + actions.
  const REEVALUATION = "af-reevaluation-reassessment";
  const actionableAlerts = [...cdss.alerts, ...cdss.reminders.filter((r) => r.id === REEVALUATION)];
  const missingDataReminders = cdss.reminders.filter((r) => r.id !== REEVALUATION);
  const [picks, setPicks] = useState<Record<string, ClinicianAction | "">>({});
  const [picksMeta, setPicksMeta] = useState<Record<string, string>>({});
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    comorbidities: false,
    strokeBleeding: false,
    symptomsRate: false,
    managementPlan: false,
  });

  const setPick = (id: string, a: ClinicianAction) => setPicks((s) => ({ ...s, [id]: a }));

  const handleSave = async () => {
    const queue: QueuedAction[] = [];

    // Queue all actionable alerts with chosen actions
    for (const al of actionableAlerts) {
      const action = picks[al.id];
      if (action) {
        queue.push({
          alertId: al.id,
          action,
          alertTitle: al.title,
        });
      }
    }

    if (queue.length === 0) {
      navigate({ to: "/summary", search: { p: patient.patient_id } });
      return;
    }

    // Save entire queue to session storage for zero-loss sequential processing
    sessionStorage.setItem("cdss_action_queue", JSON.stringify(queue));
    sessionStorage.setItem("cdss_queue_total", String(queue.length));

    // Navigate to first item
    const first = queue[0];
    if (first.action === "accept") {
      navigate({
        to: "/alerts/$alertId/accept",
        params: { alertId: first.alertId },
        search: { p: patient.patient_id },
      });
    } else if (first.action === "override") {
      navigate({
        to: "/alerts/$alertId/override",
        params: { alertId: first.alertId },
        search: { p: patient.patient_id },
      });
    } else if (first.action === "defer") {
      navigate({
        to: "/alerts/$alertId/defer",
        params: { alertId: first.alertId },
        search: { p: patient.patient_id },
      });
    }
  };

  const chadsScore = cdss.scores.cha2ds2vasc?.total ?? "—";
  const vascThreshold = `≥${CLINICAL_RULES.stroke.recommend[patient.sex]} ${patient.sex}`;
  const hasbledScore = cdss.scores.hasbled?.total ?? "—";
  const clcrScore = cdss.scores.clcr != null ? `${cdss.scores.clcr} mL/min` : "—";
  const ttr = cdss.scores.ttr;
  const ttrText = ttr ? `${ttr.percent}%` : ttr === null ? "Insufficient INR" : "—";
  const validBp = (patient.vitals.bp_readings ?? [])
    .filter((r) => parseBP(r.value))
    .sort((a, b) => b.date.localeCompare(a.date));
  const selectedCount = Object.values(picks).filter(Boolean).length;
  const isProcessDisabled = actionableAlerts.length > 0 && selectedCount === 0;

  return (
    <AppShell selectedId={patient.patient_id} selectedName={patient.name}>
      <div className="mx-auto max-w-5xl px-3 sm:px-5 py-4 space-y-4">
        {/* Header & Encounter Summary Card */}
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                  {patient.encounter?.encounter_type ?? "Cardiology Outpatient Clinic"}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  Visit ID: {patient.encounter?.visit_id ?? "VIS-2026-001"}
                </span>
              </div>
              <h1 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-foreground">
                Combined Clinical Alert & Decision Review
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Patient: <span className="font-semibold text-foreground">{patient.name}</span> (
                <span className="font-mono">{patient.patient_id}</span>) · MRN:{" "}
                <span className="font-mono">{patient.mrn ?? "—"}</span> · Age:{" "}
                {patient.age_at_encounter ?? patient.age} · Sex: {patient.sex}
              </p>
            </div>
            <div className="text-left sm:text-right rounded-lg bg-muted/40 p-2 sm:p-0 sm:bg-transparent border sm:border-0 border-border">
              <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Encounter Date:
              </span>
              <p className="text-sm font-bold font-mono text-foreground">
                {patient.encounter?.clinic_date ?? "2026-08-26"}
              </p>
            </div>
          </div>

          {/* Vitals & Clinical Scores Summary Grid */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7 text-xs">
            <div className="rounded-lg bg-muted/30 p-2.5 border border-border/60">
              <span className="text-muted-foreground text-xs uppercase font-bold">
                CHA₂DS₂-VASc
              </span>
              <p className="text-base font-bold text-primary font-mono">
                {chadsScore}{" "}
                <span className="text-xs font-normal text-muted-foreground">({vascThreshold})</span>
              </p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5 border border-border/60">
              <span className="text-muted-foreground text-xs uppercase font-bold">HAS-BLED</span>
              <p
                className={`text-base font-bold font-mono ${Number(hasbledScore) >= 3 ? "text-rose-600" : "text-foreground"}`}
              >
                {hasbledScore}{" "}
                <span className="text-xs font-normal text-muted-foreground">(≥3 high)</span>
              </p>
            </div>
            <div
              className="rounded-lg bg-muted/30 p-2.5 border border-border/60"
              title={CRCL_EGFR_TOOLTIP}
            >
              <span className="text-muted-foreground text-xs uppercase font-bold">
                CrCl (Cockcroft-Gault, mL/min) — used for DOAC dosing
              </span>
              <p className="text-base font-bold font-mono text-foreground">{clcrScore}</p>
            </div>
            <div
              className="rounded-lg bg-muted/30 p-2.5 border border-border/60"
              title={CRCL_EGFR_TOOLTIP}
            >
              <span className="text-muted-foreground text-xs uppercase font-bold">
                eGFR (lab, mL/min/1.73 m²)
              </span>
              <p className="text-base font-bold font-mono text-foreground">
                {patient.labs.egfr_record?.value ?? "—"}
              </p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5 border border-border/60">
              <span className="text-muted-foreground text-xs uppercase font-bold">
                Blood Pressure
              </span>
              <p className="text-xs font-semibold text-foreground font-mono mt-1">
                {validBp[0]?.value ?? "—"}{" "}
                <span className="text-muted-foreground font-normal">
                  / {validBp[1]?.value ?? "—"}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5 border border-border/60">
              <span className="text-muted-foreground text-xs uppercase font-bold">HbA1c</span>
              <p className="text-base font-bold font-mono text-foreground">
                {(patient.labs.hba1c_record?.value ?? patient.labs.hba1c)
                  ? `${patient.labs.hba1c_record?.value ?? patient.labs.hba1c}%`
                  : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5 border border-border/60">
              <span className="text-muted-foreground text-xs uppercase font-bold">
                Warfarin TTR
              </span>
              <p
                className={`text-base font-bold font-mono ${ttr && ttr.percent < CLINICAL_RULES.ttr.alertBelowPercent ? "text-orange-600" : "text-foreground"}`}
              >
                {ttrText}
              </p>
              {ttr && (
                <p className="text-xs text-muted-foreground">
                  Rosendaal, {ttr.count} INR, {ttr.days} days
                </p>
              )}
            </div>
          </div>

          {/* Current Anticoagulant Status */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-2.5 border border-border text-xs">
            <div className="flex items-center gap-2">
              <Pill className="size-4 text-primary shrink-0" />
              <span className="font-semibold text-foreground">Active Medication Orders:</span>
              <span className="text-muted-foreground font-medium">
                {patient.medications.map((m) => `${m.name} ${m.dose ?? ""}`).join(", ") ||
                  "No medications recorded"}
              </span>
            </div>
            {patient.clinician_plan?.next_appointment_date && (
              <span className="text-xs text-muted-foreground font-medium">
                Next Appointment:{" "}
                <strong className="text-foreground font-mono">
                  {patient.clinician_plan.next_appointment_date}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Actionable Clinical Alerts */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-rose-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Actionable Clinical Alerts ({actionableAlerts.length})
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">
              Select one action per alert. Actions will be processed sequentially.
            </span>
          </div>

          {actionableAlerts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground bg-card">
              <CheckCircle2 className="mx-auto mb-2 size-6 text-emerald-500" />
              <p className="font-semibold text-foreground">
                No active critical alerts for this encounter.
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Clinical management meets standard guidelines.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {actionableAlerts.map((al: CdssAlert) => {
                const pick = picks[al.id];
                const isReevaluationAlert = al.id === REEVALUATION;
                const tone = alertTone(al);

                return (
                  <li
                    key={al.id}
                    className={`rounded-xl border border-l-4 p-4 shadow-2xs space-y-3 ${tone.card}`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex size-7 items-center justify-center rounded-lg bg-background shrink-0 mt-0.5 ${tone.text}`}
                      >
                        <AlertTriangle className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-bold uppercase tracking-wider ${tone.text}`}>
                          {tone.label}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-foreground">{al.title}</h3>
                          {al.group && (
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              {al.group}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {al.detail}
                        </p>

                        {/* Quick Checklist for Reevaluation Alert */}
                        {isReevaluationAlert && (
                          <div className="mt-3 rounded-lg border border-border/80 bg-muted/30 p-3 text-xs space-y-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                              Quick Checklist
                            </span>
                            <div className="space-y-1.5 pt-1">
                              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground hover:text-primary transition">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checklist.comorbidities)}
                                  onChange={(e) =>
                                    setChecklist((s) => ({ ...s, comorbidities: e.target.checked }))
                                  }
                                  className="size-4 rounded border-border text-primary focus:ring-primary"
                                />
                                <span>Risk factors and comorbidities reviewed</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground hover:text-primary transition">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checklist.strokeBleeding)}
                                  onChange={(e) =>
                                    setChecklist((s) => ({
                                      ...s,
                                      strokeBleeding: e.target.checked,
                                    }))
                                  }
                                  className="size-4 rounded border-border text-primary focus:ring-primary"
                                />
                                <span>Stroke/bleeding risk and anticoagulation reviewed</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground hover:text-primary transition">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checklist.symptomsRate)}
                                  onChange={(e) =>
                                    setChecklist((s) => ({ ...s, symptomsRate: e.target.checked }))
                                  }
                                  className="size-4 rounded border-border text-primary focus:ring-primary"
                                />
                                <span>AF symptoms and rate/rhythm control reviewed</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground hover:text-primary transition">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checklist.managementPlan)}
                                  onChange={(e) =>
                                    setChecklist((s) => ({
                                      ...s,
                                      managementPlan: e.target.checked,
                                    }))
                                  }
                                  className="size-4 rounded border-border text-primary focus:ring-primary"
                                />
                                <span>Management plan and next review date updated</span>
                              </label>
                            </div>
                          </div>
                        )}

                        {al.recommendation && (
                          <div className="mt-2 rounded-lg bg-primary/5 p-2.5 text-xs font-semibold text-foreground border border-primary/10">
                            💡 <strong>Guideline Recommendation:</strong> {al.recommendation}
                          </div>
                        )}

                        {al.rationale.length > 0 && (
                          <Collapsible className="mt-2">
                            <CollapsibleTrigger className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                              <ChevronDown className="size-3" /> Clinical Evidence & Rationale (
                              {al.rationale.length})
                            </CollapsibleTrigger>
                            <CollapsibleContent className="mt-1.5 rounded-lg bg-muted/40 p-2.5 text-xs border border-border/60">
                              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                                {al.rationale.map((r: string, i: number) => (
                                  <li key={i}>{r}</li>
                                ))}
                              </ul>
                              {al.guideline && (
                                <p className="mt-2 text-xs text-muted-foreground font-mono">
                                  Guideline: {al.guideline}
                                </p>
                              )}
                            </CollapsibleContent>
                          </Collapsible>
                        )}
                      </div>
                    </div>

                    {/* Decision Action Selection */}
                    <div className="border-t border-border/60 pt-3">
                      {isReevaluationAlert ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs font-bold text-foreground">
                            Select Decision Action:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full sm:w-auto">
                            {/* No Change Required */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "accept" &&
                                (!picksMeta[al.id] || picksMeta[al.id] === "no_change")
                                  ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={
                                  pick === "accept" &&
                                  (!picksMeta[al.id] || picksMeta[al.id] === "no_change")
                                }
                                onChange={() => {
                                  setPick(al.id, "accept");
                                  setPicksMeta((s) => ({ ...s, [al.id]: "no_change" }));
                                }}
                                className="sr-only"
                              />
                              <CheckCircle2 className="size-3.5" />
                              <span>No Change Required</span>
                            </label>

                            {/* Update Management */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "accept" && picksMeta[al.id] === "update_management"
                                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={
                                  pick === "accept" && picksMeta[al.id] === "update_management"
                                }
                                onChange={() => {
                                  setPick(al.id, "accept");
                                  setPicksMeta((s) => ({ ...s, [al.id]: "update_management" }));
                                }}
                                className="sr-only"
                              />
                              <Activity className="size-3.5" />
                              <span>Update Management</span>
                            </label>

                            {/* Remind at Next Visit */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "defer"
                                  ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={pick === "defer"}
                                onChange={() => {
                                  setPick(al.id, "defer");
                                  setPicksMeta((s) => ({ ...s, [al.id]: "remind_next" }));
                                }}
                                className="sr-only"
                              />
                              <Clock className="size-3.5" />
                              <span>Remind at Next Visit</span>
                            </label>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs font-bold text-foreground">
                            Select Decision Action:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full sm:w-auto">
                            {/* Accept */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "accept"
                                  ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={pick === "accept"}
                                onChange={() => setPick(al.id, "accept")}
                                className="sr-only"
                              />
                              <CheckCircle2 className="size-3.5" />
                              <span>Accept / Act Now</span>
                              <span
                                className={
                                  pick === "accept"
                                    ? "text-xs font-bold"
                                    : "invisible text-xs font-bold"
                                }
                                aria-hidden="true"
                              >
                                ✓ Selected
                              </span>
                            </label>

                            {/* Override */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "override"
                                  ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={pick === "override"}
                                onChange={() => setPick(al.id, "override")}
                                className="sr-only"
                              />
                              <AlertTriangle className="size-3.5" />
                              <span>Override Alert</span>
                              <span
                                className={
                                  pick === "override"
                                    ? "text-xs font-bold"
                                    : "invisible text-xs font-bold"
                                }
                                aria-hidden="true"
                              >
                                ✓ Selected
                              </span>
                            </label>

                            {/* Defer */}
                            <label
                              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                                pick === "defer"
                                  ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                                  : "border-foreground/40 bg-background hover:bg-muted text-foreground"
                              }`}
                            >
                              <input
                                type="radio"
                                name={al.id}
                                checked={pick === "defer"}
                                onChange={() => setPick(al.id, "defer")}
                                className="sr-only"
                              />
                              <Clock className="size-3.5" />
                              <span>Defer / Review Later</span>
                              <span
                                className={
                                  pick === "defer"
                                    ? "text-xs font-bold"
                                    : "invisible text-xs font-bold"
                                }
                                aria-hidden="true"
                              >
                                ✓ Selected
                              </span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Missing Data Reminders */}
        {missingDataReminders.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <Info className="size-4 text-sky-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Clinical Reminders & Suggested Orders ({missingDataReminders.length})
              </h2>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {missingDataReminders.map((rem: CdssAlert) => (
                <div
                  key={rem.id}
                  className="rounded-xl border border-l-4 border-sky-500/30 border-l-sky-500 bg-sky-500/5 p-3.5 text-xs shadow-2xs space-y-1.5"
                >
                  <p className="font-bold text-foreground">{rem.title}</p>
                  <p className="text-muted-foreground">{rem.detail}</p>
                  {rem.action?.prompt_order && (
                    <div className="rounded-lg bg-sky-500/10 p-2 font-mono text-xs font-semibold text-sky-900 dark:text-sky-200 border border-sky-500/20">
                      📋 Order Prompt: {rem.action.prompt_order}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Actions Execution Bar */}
        <div className="sticky bottom-3 z-20 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border bg-card/95 p-3.5 shadow-lg backdrop-blur-md">
          <Link to="/" search={{ p: patient.patient_id }}>
            <Button variant="outline" size="sm" className="text-xs h-8">
              <ArrowLeft className="mr-1.5 size-3.5" /> Back to Dashboard
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            {isProcessDisabled && (
              <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                Select an action for at least 1 alert to proceed
              </span>
            )}
            <Button
              onClick={handleSave}
              disabled={isProcessDisabled}
              size="sm"
              className={`text-xs h-8 font-semibold shadow-xs transition ${
                isProcessDisabled
                  ? "opacity-50 cursor-not-allowed"
                  : "bg-primary text-primary-foreground"
              }`}
            >
              {actionableAlerts.length === 0
                ? "Proceed to Summary"
                : `Process Chosen Decisions (${selectedCount})`}
              <ArrowRight className="ml-1.5 size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
