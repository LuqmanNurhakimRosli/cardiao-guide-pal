/**
 * Pure builder for the Audit "Export Research CSV" file.
 * Consumer: AuditPage.tsx (download) and auditCsv.test.ts.
 * Why separate: the column list is a research contract (analysts script against it), so it is
 * kept out of the component and unit-tested. Existing columns keep their order; the release
 * provenance columns `app_version` and `rules_version` are appended at the end so older
 * analysis scripts that read by position keep working.
 */
import type { AuditEntry } from "@/shared/cdss/types";

/** Column headers, in output order. */
export const AUDIT_CSV_HEADERS = [
  "ID",
  "Timestamp",
  "Patient_ID",
  "MRN",
  "Visit_ID",
  "Clinician_ID",
  "Clinician_Email",
  "Alert_ID",
  "Alert_Title",
  "Action",
  "Override_Reason_Code",
  "Override_Reason",
  "Override_Notes",
  "Defer_Until",
  "Med_Change_Drug",
  "Med_Change_NewDose",
  "CHA2DS2_VASc",
  "CHA2DS2_VA",
  "HAS_BLED",
  "CrCl_mL_min",
  "TTR_pct",
  "Research_Window",
  "Engine_Version",
  "Rule_Version",
  "app_version",
  "rules_version",
] as const;

/** First characters spreadsheets treat as the start of a formula (OWASP CSV injection list). */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Quotes one cell safely for Excel/Sheets.
 * Why: audit text (override notes, reasons) is free text typed by clinicians, so a value such as
 * "=HYPERLINK(...)" would run as a formula when the researcher opens the file. Prefixing a single
 * quote makes it literal text. Done before quote-doubling (RFC 4180). Only the listed first
 * characters are touched, so versions ("2.5.0") and ISO dates stay readable.
 */
export function cell(v: unknown): string {
  let t = String(v ?? "");
  if (FORMULA_START.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

/**
 * One CSV row per audit entry.
 * app_version: stamped in snapshot JSON by new events; empty for legacy rows (never guessed).
 * rules_version: the event's own rule_version column, falling back to the snapshot stamp.
 */
export function auditRow(a: AuditEntry): string[] {
  const s = a.snapshot;
  return [
    a.id,
    a.timestamp,
    a.patient_id,
    a.mrn,
    a.visit_id,
    a.clinician_id,
    a.clinician_email,
    a.alert_id,
    a.alert_title,
    a.action,
    a.override_reason_code,
    a.override_reason,
    a.override_notes,
    a.defer_until,
    a.med_change?.name,
    a.med_change?.new_dose,
    s?.cha2ds2vasc,
    s?.cha2ds2va,
    s?.hasbled,
    s?.clcr,
    s?.ttr,
    a.research_window,
    a.engine_version,
    a.rule_version,
    s?.app_version,
    a.rule_version ?? s?.rules_version,
  ].map(cell);
}

/** Full CSV text (header + rows, "\n" separated). */
export function buildAuditCsv(entries: AuditEntry[]): string {
  return [AUDIT_CSV_HEADERS.join(","), ...entries.map((a) => auditRow(a).join(","))].join("\n");
}
