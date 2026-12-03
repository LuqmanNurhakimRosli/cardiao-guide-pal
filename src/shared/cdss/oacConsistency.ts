/**
 * F3 (researcher feedback 2026-12-03): the reference rules can emit both a DOAC stop alert
 * (`<drug>-avoid`, suggested dose DISCONTINUE) and the reminder "OAC indicated — continue <drug>".
 * This post-processing step replaces that reminder so the review never says to continue a drug
 * it also says to stop. Dose-reduction alerts (`-reduce`, `-dose`, `-underdose`) do not trigger it.
 */
type Reconcilable = { id: string; title: string; recommendation?: string };

const AVOID_ID = /^(apixaban|rivaroxaban|edoxaban|dabigatran)-avoid$/;
const CONTINUE_TITLE = /^OAC indicated — continue (.+)$/;

export function reconcileOacReminder<T extends Reconcilable>(alerts: T[]): T[] {
  const stopped = alerts.map((a) => AVOID_ID.exec(a.id)?.[1]).filter((d): d is string => !!d);
  if (!stopped.length) return alerts;

  return alerts.map((a) => {
    const drug = a.id === "stroke-oac-continue" ? CONTINUE_TITLE.exec(a.title)?.[1] : undefined;
    if (!drug || !stopped.some((d) => drug.toLowerCase().includes(d))) return a;
    return {
      ...a,
      id: "stroke-oac-switch",
      title: `OAC indicated — switch from ${drug} (contraindicated)`,
      recommendation: `Stop ${drug} (see the contraindication alert) and start a suitable anticoagulant; the stroke-prevention indication remains.`,
    };
  });
}
