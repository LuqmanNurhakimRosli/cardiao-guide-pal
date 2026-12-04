import type { ReactNode } from "react";
import { Button } from "@/shared/components/ui/button";
import type { Patient } from "@/shared/cdss/types";
import type { ClinicianInputs } from "@/pages/assessment/hooks/usePatientState";
import { hasBled as referenceHasBled, latestBp, oacDecision } from "@/shared/cdss/afcare-rules";
import { toRuleInput } from "@/shared/cdss/engine";
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Heart,
  Info,
  RotateCcw,
  Check,
} from "lucide-react";

function PanelHeader({
  icon,
  title,
  score,
  detail,
}: {
  icon: ReactNode;
  title: string;
  score: number;
  detail: string;
}) {
  return (
    <header className="pr-12">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
      </div>
      <p className="value-lg mt-2">{score}</p>
      <p className="label-meta">
        Score {score} · {detail}
      </p>
      <p className="label-meta mt-1">Pre-filled from EMR · tick to override</p>
    </header>
  );
}

interface RowProps {
  label: string;
  active: boolean;
  edited: boolean;
  points: string;
  editable: boolean;
  tone: "primary" | "amber";
  onToggle?: () => void;
}

function CheckRow({ label, active, edited, points, editable, tone, onToggle }: RowProps) {
  const on =
    tone === "primary"
      ? "bg-primary/10 border-primary/30 text-foreground font-medium"
      : "bg-amber-500/10 border-amber-500/30 text-foreground font-medium";
  const box =
    tone === "primary"
      ? "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground"
      : "peer-checked:border-amber-600 peer-checked:bg-amber-600 peer-checked:text-white dark:peer-checked:border-amber-500 dark:peer-checked:bg-amber-500";
  const pts = tone === "primary" ? "text-primary" : "text-amber-600 dark:text-amber-400";
  return (
    <label
      className={`flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition select-none focus-within:ring-2 focus-within:ring-ring ${
        editable ? "cursor-pointer hover:bg-muted/50" : "cursor-default opacity-85"
      } ${active ? on : "border-transparent text-muted-foreground"}`}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={active}
        disabled={!editable}
        onChange={() => onToggle?.()}
      />
      <span
        aria-hidden
        className={`flex size-5 shrink-0 items-center justify-center rounded border border-muted-foreground/40 bg-background text-transparent transition ${box}`}
      >
        <Check className="size-3.5 stroke-[3]" />
      </span>
      <span className="min-w-0 flex-1">
        {label}
        {edited && <span className="label-meta ml-2">Edited</span>}
      </span>
      <span
        className={`shrink-0 text-sm font-semibold ${active ? pts : "text-muted-foreground/60"}`}
      >
        {points}
      </span>
    </label>
  );
}

function PanelFooter({
  onResetToEmr,
  onConfirm,
  children,
}: {
  onResetToEmr?: () => void;
  onConfirm: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 mt-auto flex flex-col-reverse gap-2 border-t border-border bg-card/95 p-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
      {onResetToEmr ? (
        <Button
          variant="ghost"
          onClick={onResetToEmr}
          className="min-h-11 w-full text-muted-foreground hover:text-foreground sm:w-auto"
        >
          <RotateCcw className="mr-1.5 size-4" /> Reset to EMR
        </Button>
      ) : (
        <div />
      )}
      <Button onClick={onConfirm} className="min-h-11 w-full font-semibold shadow-xs sm:w-auto">
        {children}
      </Button>
    </div>
  );
}

interface Cha2VaModalProps {
  open: boolean;
  patient: Patient;
  draft: ClinicianInputs;
  score: number;
  onConfirm: () => void;
  onEdit?: () => void;
  setField?: <K extends keyof ClinicianInputs>(k: K, v: ClinicianInputs[K]) => void;
  onResetToEmr?: () => void;
}

export function Cha2ds2VaConfirmationModal({
  open,
  patient,
  draft,
  score,
  onConfirm,
  setField,
  onResetToEmr,
}: Cha2VaModalProps) {
  if (!open) return null;

  const c = patient.comorbidities ?? {};
  const age = draft.age ?? patient.age_at_encounter ?? patient.age;

  const chfActive = draft.chf ?? c.chf ?? false;
  const htnActive = draft.hypertension ?? c.hypertension ?? false;
  const dmActive = draft.diabetes ?? c.diabetes ?? false;
  const strokeActive = draft.stroke ?? c.stroke ?? false;
  const vascActive = draft.vascular ?? c.vascular ?? false;
  const sex = draft.sex ?? patient.sex;

  const agePoints = age >= 75 ? 2 : age >= 65 ? 1 : 0;
  const computedScore =
    (chfActive ? 1 : 0) +
    (htnActive ? 1 : 0) +
    agePoints +
    (dmActive ? 1 : 0) +
    (strokeActive ? 2 : 0) +
    (vascActive ? 1 : 0) +
    (sex === "female" ? 1 : 0);

  const displayScore = computedScore;
  // L-01: sex-specific thresholds.
  const decision = oacDecision(displayScore, sex);
  const highRisk = decision === "recommended";

  const items = [
    {
      id: "chf" as const,
      label: "CHF / LV dysfunction",
      active: chfActive,
      points: "+1",
      edited: draft.chf !== undefined,
      editable: true,
      onToggle: () => setField?.("chf", !chfActive),
    },
    {
      id: "hypertension" as const,
      label: "Hypertension",
      active: htnActive,
      points: "+1",
      edited: draft.hypertension !== undefined,
      editable: true,
      onToggle: () => setField?.("hypertension", !htnActive),
    },
    {
      id: "age" as const,
      label: `Age ${age} (≥75: +2, 65–74: +1)`,
      active: age >= 65,
      points: age >= 75 ? "+2" : age >= 65 ? "+1" : "0",
      edited: draft.age !== undefined,
      editable: false,
    },
    {
      id: "diabetes" as const,
      label: "Diabetes Mellitus",
      active: dmActive,
      points: "+1",
      edited: draft.diabetes !== undefined,
      editable: true,
      onToggle: () => setField?.("diabetes", !dmActive),
    },
    {
      id: "stroke" as const,
      label: "Stroke / TIA History",
      active: strokeActive,
      points: "+2",
      edited: draft.stroke !== undefined,
      editable: true,
      onToggle: () => setField?.("stroke", !strokeActive),
    },
    {
      id: "vascular" as const,
      label: "Vascular Disease (Prior MI, PAD, Aortic Plaque)",
      active: vascActive,
      points: "+1",
      edited: draft.vascular !== undefined,
      editable: true,
      onToggle: () => setField?.("vascular", !vascActive),
    },
    {
      id: "sex" as const,
      label: `Sex category (female) — ${sex}`,
      active: sex === "female",
      points: sex === "female" ? "+1" : "0",
      edited: draft.sex !== undefined,
      editable: false,
    },
  ];

  return (
    <div className="flex min-h-full flex-col">
      <div className="p-5">
        <PanelHeader
          icon={<ShieldAlert className="size-5 text-[var(--clinical-alert)]" />}
          title="CHA₂DS₂-VASc"
          score={displayScore}
          detail={
            decision === "recommended"
              ? "OAC recommended"
              : decision === "consider"
                ? "OAC to consider"
                : "OAC not indicated"
          }
        />

        <div className="mt-4 space-y-1.5">
          {items.map((it) => (
            <CheckRow
              key={it.id}
              label={it.label}
              active={it.active}
              edited={it.edited}
              points={it.active ? (it.points ?? "+1") : "No (0)"}
              editable={it.editable}
              tone="primary"
              onToggle={it.onToggle}
            />
          ))}
        </div>

        {highRisk && (
          <div className="mt-4 rounded-lg border border-[var(--clinical-alert)]/30 bg-[var(--clinical-alert-bg)]/40 p-3 text-sm text-foreground">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--clinical-alert)]">
              <AlertTriangle className="size-4" /> Anticoagulation Indicated
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Guideline recommendation: Oral anticoagulation (DOAC preferred) is recommended for
              stroke prevention.
            </p>
          </div>
        )}
      </div>

      <PanelFooter onResetToEmr={onResetToEmr} onConfirm={onConfirm}>
        Confirm Score & Proceed <ChevronRight className="ml-1 size-4" />
      </PanelFooter>
    </div>
  );
}

interface HasBledModalProps {
  open: boolean;
  patient: Patient;
  draft: ClinicianInputs;
  score: number;
  onConfirm: () => void;
  onEdit?: () => void;
  setField?: <K extends keyof ClinicianInputs>(k: K, v: ClinicianInputs[K]) => void;
  onResetToEmr?: () => void;
}

export function HasBledConfirmationModal({
  open,
  patient,
  draft,
  score,
  onConfirm,
  setField,
  onResetToEmr,
}: HasBledModalProps) {
  if (!open) return null;

  // EMR defaults use the engine's definitions (L-03): SBP >160, creatinine >200, TTR <60% on warfarin.
  const ruleInput = toRuleInput(
    patient,
    patient.encounter?.clinic_date ?? new Date().toISOString().slice(0, 10),
  );
  const ref = referenceHasBled(ruleInput).breakdown;
  const latestSbp = latestBp(ruleInput.bp_readings)?.sbp;
  const bp = latestSbp ? `${latestSbp} mmHg` : "not recorded";
  const creatinine = ruleInput.creatinine_umol_l;
  const age = draft.age ?? patient.age_at_encounter ?? patient.age;

  const hbHtn = draft.hb_hypertension ?? ref["Hypertension (SBP >160)"] > 0;
  const hbRenal = draft.hb_abnormalRenal ?? ref["Abnormal renal"] > 0;
  const hbLiver = draft.abnormalLiver ?? false;
  const hbStroke = draft.hb_stroke ?? patient.comorbidities?.stroke ?? false;
  const hbBleed = draft.bleedingHistory ?? false;
  const hbInr = draft.hb_labileINR ?? ref["Labile INR (TTR <60%)"] > 0;
  const hbElderly = draft.hb_elderly ?? age > 65;
  const hbDrugs = draft.hb_drugs ?? ref["Drugs (antiplatelet/NSAID)"] > 0;
  const hbAlcohol = draft.alcohol ?? false;

  const computedScore =
    (hbHtn ? 1 : 0) +
    (hbRenal ? 1 : 0) +
    (hbLiver ? 1 : 0) +
    (hbStroke ? 1 : 0) +
    (hbBleed ? 1 : 0) +
    (hbInr ? 1 : 0) +
    (hbElderly ? 1 : 0) +
    (hbDrugs ? 1 : 0) +
    (hbAlcohol ? 1 : 0);

  const displayScore = computedScore;
  const highRisk = displayScore >= 3;

  const items = [
    {
      id: "hb_hypertension" as const,
      label: `Hypertension (SBP >160; latest SBP: ${bp})`,
      active: hbHtn,
      edited: draft.hb_hypertension !== undefined,
      onToggle: () => setField?.("hb_hypertension", !hbHtn),
    },
    {
      id: "hb_abnormalRenal" as const,
      label: `Abnormal Renal (creatinine >200; ${creatinine != null ? `${Math.round(creatinine)} µmol/L` : "not recorded"})`,
      active: hbRenal,
      edited: draft.hb_abnormalRenal !== undefined,
      onToggle: () => setField?.("hb_abnormalRenal", !hbRenal),
    },
    {
      id: "abnormalLiver" as const,
      label: "Abnormal Liver Function",
      active: hbLiver,
      edited: draft.abnormalLiver !== undefined,
      onToggle: () => setField?.("abnormalLiver", !hbLiver),
    },
    {
      id: "hb_stroke" as const,
      label: "Prior Stroke History",
      active: hbStroke,
      edited: draft.hb_stroke !== undefined,
      onToggle: () => setField?.("hb_stroke", !hbStroke),
    },
    {
      id: "bleedingHistory" as const,
      label: "Prior Major Bleeding History",
      active: hbBleed,
      edited: draft.bleedingHistory !== undefined,
      onToggle: () => setField?.("bleedingHistory", !hbBleed),
    },
    {
      id: "hb_labileINR" as const,
      label: "Labile INR (warfarin, TTR <60%)",
      active: hbInr,
      edited: draft.hb_labileINR !== undefined,
      onToggle: () => setField?.("hb_labileINR", !hbInr),
    },
    {
      id: "hb_elderly" as const,
      label: `Elderly Age (${age} > 65)`,
      active: hbElderly,
      edited: draft.hb_elderly !== undefined,
      onToggle: () => setField?.("hb_elderly", !hbElderly),
    },
    {
      id: "hb_drugs" as const,
      label: "Drugs (Aspirin / NSAIDs)",
      active: hbDrugs,
      edited: draft.hb_drugs !== undefined,
      onToggle: () => setField?.("hb_drugs", !hbDrugs),
    },
    {
      id: "alcohol" as const,
      label: "Excess Alcohol Intake",
      active: hbAlcohol,
      edited: draft.alcohol !== undefined,
      onToggle: () => setField?.("alcohol", !hbAlcohol),
    },
  ];

  return (
    <div className="flex min-h-full flex-col">
      <div className="p-5">
        <PanelHeader
          icon={<Heart className="size-5 text-[var(--clinical-warn)]" />}
          title="HAS-BLED"
          score={displayScore}
          detail={highRisk ? "High bleeding risk (≥3)" : "Standard risk"}
        />

        <div className="mt-4 space-y-1.5">
          {items.map((it) => (
            <CheckRow
              key={it.id}
              label={it.label}
              active={it.active}
              edited={it.edited}
              points={it.active ? "Yes (+1)" : "No (0)"}
              editable
              tone="amber"
              onToggle={it.onToggle}
            />
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-sm text-foreground">
          <p className="flex items-center gap-1.5 font-medium text-foreground">
            <Info className="size-4 text-primary" /> Clinical note
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            A high HAS-BLED score is <strong>not a contraindication</strong> to anticoagulation. It
            indicates the need to identify and correct modifiable bleeding risk factors and schedule
            closer monitoring.
          </p>
        </div>
      </div>

      <PanelFooter onResetToEmr={onResetToEmr} onConfirm={onConfirm}>
        <CheckCircle2 className="mr-1.5 size-4" /> Confirm & Proceed to Dashboard
      </PanelFooter>
    </div>
  );
}
