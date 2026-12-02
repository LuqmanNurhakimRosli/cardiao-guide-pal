/**
 * U-03 colour by level: priority 500 red, 300 orange, other alerts yellow, reminders blue.
 * Returns Tailwind classes for a left-bordered card plus a short level label.
 */
import { RULES } from "./afcare-rules";
import type { CdssAlert } from "./types";

export interface AlertTone {
  level: "contraindicated" | "dose" | "alert" | "reminder";
  label: string;
  card: string;
  text: string;
}

export function alertTone(a: Pick<CdssAlert, "severity" | "priority">): AlertTone {
  if (a.severity === "reminder") {
    return {
      level: "reminder",
      label: "Reminder",
      card: "border-sky-500/30 border-l-sky-500 bg-sky-500/5",
      text: "text-sky-700 dark:text-sky-300",
    };
  }
  const p = a.priority ?? 0;
  if (p >= RULES.priority.contraindicated) {
    return {
      level: "contraindicated",
      label: "Contraindicated",
      card: "border-red-500/30 border-l-red-600 bg-red-500/5",
      text: "text-red-700 dark:text-red-300",
    };
  }
  if (p >= RULES.priority.doseAdjustment) {
    return {
      level: "dose",
      label: "Dose / safety",
      card: "border-orange-500/30 border-l-orange-500 bg-orange-500/5",
      text: "text-orange-700 dark:text-orange-300",
    };
  }
  return {
    level: "alert",
    label: "Alert",
    card: "border-yellow-500/40 border-l-yellow-500 bg-yellow-500/5",
    text: "text-yellow-800 dark:text-yellow-200",
  };
}

/** U-05: accessible text for alert / reminder count badges. */
export function countLabel(alerts: number, reminders: number): string {
  const n = (c: number, w: string) => `${c} ${w}${c === 1 ? "" : "s"}`;
  return `${n(alerts, "alert")}, ${n(reminders, "reminder")}`;
}
