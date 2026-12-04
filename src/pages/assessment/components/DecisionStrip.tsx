import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  HeartPulse,
  MinusCircle,
  Scale,
  ShieldAlert,
  ShieldOff,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { countLabel } from "@/shared/cdss/alertTone";
import { SCORE_FIRST_LABEL } from "@/pages/alerts/reviewGate";
import type { CdssResult } from "@/shared/cdss/types";
import { summarizeDecision, type StripKind, type StripState, type StripTone } from "./decisionSummary";

const ICONS: Record<StripKind, LucideIcon> = {
  "af-confirmed": CheckCircle2,
  "af-awaiting": CircleHelp,
  "af-rejected": XCircle,
  "af-none": MinusCircle,
  "af-not-run": Ban,
  "oac-recommended": ShieldAlert,
  "oac-consider": Scale,
  "oac-not-indicated": ShieldOff,
  "oac-valvular": HeartPulse,
  "oac-pending": CircleDashed,
  "oac-none": MinusCircle,
  "bleed-high": AlertTriangle,
  "bleed-standard": Check,
};

const CHIP: Record<StripTone, string> = {
  ok: "border-[var(--clinical-ok)]/40 bg-[var(--clinical-ok-bg)] text-emerald-800 dark:text-emerald-200",
  warn: "border-amber-600/40 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200",
  alert:
    "border-[var(--clinical-alert)]/40 bg-[var(--clinical-alert-bg)] text-[var(--clinical-alert)]",
  muted: "border-border bg-muted/60 text-muted-foreground",
};

const WORD: Record<StripTone, string> = {
  ok: "text-emerald-700 dark:text-emerald-300",
  warn: "text-amber-800 dark:text-amber-300",
  alert: "text-[var(--clinical-alert)]",
  muted: "text-muted-foreground",
};

interface DecisionStripProps {
  cdss: CdssResult;
  /** Opens the score check panel (the same handler the score cards use). */
  onOpenScore: (which: "cha" | "hasbled") => void;
  onReviewAlerts: () => void;
  /** Mirrors the alert panel's "Open Action Review" gate (unsaved or incomplete inputs). */
  reviewDisabled: boolean;
  /** Score still to confirm before the action review (F5); the button then opens it. */
  scoreFirst: "cha" | "hasbled" | null;
}

/** Sticky one-glance summary of the encounter's CDSS decision, under the patient banner. */
export function DecisionStrip({
  cdss,
  onOpenScore,
  onReviewAlerts,
  reviewDisabled,
  scoreFirst,
}: DecisionStripProps) {
  const s = summarizeDecision(cdss);
  const hasFindings = s.alerts + s.reminders > 0;

  return (
    <section
      aria-label="Clinical decision summary"
      className="z-20 rounded-xl border border-border/80 bg-card/95 p-2 shadow-sm backdrop-blur-md md:sticky md:top-0"
    >
      <div className="grid grid-cols-2 gap-2 @2xl:flex @2xl:flex-wrap @2xl:items-center">
        <Chip state={s.af} />
        <ScoreButton
          label="CHA₂DS₂-VASc"
          value={s.cha2ds2vasc}
          onClick={s.ran ? () => onOpenScore("cha") : undefined}
        />
        <ScoreButton
          label="HAS-BLED"
          value={s.hasBled?.total}
          risk={s.hasBled?.risk}
          onClick={s.ran ? () => onOpenScore("hasbled") : undefined}
        />
        <Chip state={s.oac} />
        {hasFindings && (
          <button
            type="button"
            onClick={onReviewAlerts}
            disabled={reviewDisabled}
            aria-label={
              scoreFirst
                ? `${SCORE_FIRST_LABEL[scoreFirst]}, then review alerts: ${countLabel(s.alerts, s.reminders)}`
                : `Review alerts (${s.alerts}): ${countLabel(s.alerts, s.reminders)}`
            }
            className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 @2xl:ml-auto"
          >
            {scoreFirst ? SCORE_FIRST_LABEL[scoreFirst] : `Review alerts (${s.alerts})`}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}

function Chip({ state }: { state: StripState }) {
  const Icon = ICONS[state.kind];
  return (
    <p
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-semibold leading-tight ${CHIP[state.tone]}`}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {state.word}
    </p>
  );
}

function ScoreButton({
  label,
  value,
  risk,
  onClick,
}: {
  label: string;
  value?: number;
  risk?: StripState;
  onClick?: () => void;
}) {
  const RiskIcon = risk ? ICONS[risk.kind] : null;
  const body: ReactNode = (
    <>
      <span className="label-meta">{label}</span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="value-lg text-foreground">{value ?? "—"}</span>
        {risk && RiskIcon && (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${WORD[risk.tone]}`}
          >
            <RiskIcon className="size-3.5 self-center" aria-hidden />
            {risk.word}
          </span>
        )}
      </span>
    </>
  );
  // Label above value, like the Stat tiles; below @2xl the scores take the second row.
  const base =
    "row-start-2 flex min-h-11 flex-col items-start justify-center rounded-lg border border-transparent px-2.5 text-left";

  if (!onClick) return <p className={base}>{body}</p>;
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Check ${label} items`}
      className={`${base} transition-colors hover:border-border hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {body}
    </button>
  );
}
