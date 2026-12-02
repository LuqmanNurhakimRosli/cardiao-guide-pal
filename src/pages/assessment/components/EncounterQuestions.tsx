import { HeartPulse, Loader2, ShieldQuestion } from "lucide-react";
import { DRUGS, RULES, valveFlags } from "@/shared/cdss/afcare-rules";
import { useEncounterAnswer } from "@/pages/assessment/hooks/useEncounterAnswer";
import type { CdssResult, Patient, ValveConfirmation } from "@/shared/cdss/types";

function Choice({
  children,
  onClick,
  disabled,
  selected,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition disabled:opacity-50 ${
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

const VALVE_OPTIONS: { value: ValveConfirmation; label: string }[] = [
  { value: "moderate_severe_ms", label: "Moderate–severe mitral stenosis" },
  { value: "mechanical_valve", label: "Mechanical valve" },
  { value: "not_significant", label: "Not significant (mild MS or bioprosthetic)" },
];

/** L-12: valve diagnosis codes only suggest valvular AF; ask the clinician to confirm. */
export function ValveConfirmationCard({ patient, cdss }: { patient: Patient; cdss: CdssResult }) {
  const { submit, saving, error } = useEncounterAnswer(patient.patient_id);
  const answered = patient.encounter_answers?.valve_confirmation;
  const flags = valveFlags(patient.diagnoses);
  if (!flags.mitralStenosis && !flags.prostheticValve) return null;
  const asking = cdss.questions.includes("valve_confirmation");

  return (
    <section
      aria-labelledby="valve-q"
      className={`rounded-xl border p-3.5 shadow-2xs ${asking ? "border-orange-500/40 bg-orange-500/5" : "border-border bg-card"}`}
    >
      <h3
        id="valve-q"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
      >
        <ShieldQuestion className="size-4 text-orange-600" /> Possible valvular AF
      </h3>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Diagnosis code (
        {patient.diagnoses
          .filter((d) => valveFlags([d]).mitralStenosis || valveFlags([d]).prostheticValve)
          .join(", ")}
        ) does not show severity or valve type.
        {asking ? " Confirm before continuing a DOAC." : ""}
      </p>
      <p className="mt-3 text-xs font-semibold text-foreground">Valve disease:</p>
      <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
        {VALVE_OPTIONS.map((o) => (
          <Choice
            key={o.value}
            disabled={saving}
            selected={answered === o.value}
            onClick={() => submit({ question: "valve_confirmation", answer: o.value })}
          >
            {o.label}
          </Choice>
        ))}
      </div>
      {saving && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Saving and re-running CDSS…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[11px] text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

/** D-03 / R-03: rate-control findings and the persistent-symptom question. */
export function RateControlCard({ patient, cdss }: { patient: Patient; cdss: CdssResult }) {
  const { submit, saving, error } = useEncounterAnswer(patient.patient_id);
  const hr = patient.vitals.heart_rate;
  const rcDrugs = patient.medications.filter((m) =>
    DRUGS.rateControl.some((n) => m.name.toLowerCase().includes(n)),
  );
  const asking = cdss.questions.includes("af_symptoms_persistent");
  const symptoms = patient.encounter_answers?.af_symptoms_persistent;
  const findings = [...cdss.alerts, ...cdss.reminders].filter((a) => a.group === "Rate Control");

  return (
    <section
      aria-labelledby="rate-q"
      className="rounded-xl border border-border bg-card p-3.5 shadow-2xs"
    >
      <h3
        id="rate-q"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
      >
        <HeartPulse className="size-4 text-rose-600" /> Rate control
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-lg border border-border/60 bg-background/50 p-2">
          <dt className="text-[10px] font-bold uppercase text-muted-foreground">Resting HR</dt>
          <dd className="mt-0.5 font-mono font-bold">
            {hr != null ? `${hr} bpm` : "Not recorded"}
            {patient.vitals.heart_rate_date && (
              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                ({patient.vitals.heart_rate_date})
              </span>
            )}
          </dd>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 p-2">
          <dt className="text-[10px] font-bold uppercase text-muted-foreground">
            Rate-control drugs
          </dt>
          <dd className="mt-0.5 font-semibold">
            {rcDrugs.length
              ? rcDrugs.map((m) => `${m.name} ${m.dose ?? ""}`.trim()).join(", ")
              : "None"}
          </dd>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 p-2">
          <dt className="text-[10px] font-bold uppercase text-muted-foreground">Latest echo</dt>
          <dd className="mt-0.5 font-mono font-semibold">
            {patient.echo?.latest_date ?? "None on record"}
          </dd>
        </div>
      </dl>
      <p className="mt-1.5 text-[10px] text-muted-foreground">
        Target resting HR &lt;{RULES.rate.hrUncontrolled} bpm · echo within{" "}
        {RULES.rate.echoMaxAgeMonths} months
      </p>

      {(asking || symptoms != null) && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-foreground">Persistent AF symptoms?</p>
          <div className="mt-1.5 grid max-w-xs grid-cols-2 gap-2">
            <Choice
              disabled={saving}
              selected={symptoms === true}
              onClick={() => submit({ question: "af_symptoms_persistent", answer: true })}
            >
              Yes
            </Choice>
            <Choice
              disabled={saving}
              selected={symptoms === false}
              onClick={() => submit({ question: "af_symptoms_persistent", answer: false })}
            >
              No
            </Choice>
          </div>
        </div>
      )}

      {findings.length > 0 && (
        <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
          {findings.map((f) => (
            <li key={f.id}>• {f.title}</li>
          ))}
        </ul>
      )}
      {saving && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Saving and re-running CDSS…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[11px] text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
