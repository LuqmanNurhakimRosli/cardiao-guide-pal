import { describe, expect, it } from "vitest";
import { AUDIT_CSV_HEADERS, buildAuditCsv, cell } from "./auditCsv";
import type { AuditEntry } from "@/shared/cdss/types";

/** Minimal RFC 4180 parser (quoted fields, doubled quotes, newlines inside quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"';
        i++;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n") {
      row.push(f);
      rows.push(row);
      row = [];
      f = "";
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

const base = {
  id: "1",
  timestamp: "2026-12-05T00:00:00Z",
  patient_id: "P001",
  alert_id: "a",
  alert_title: 'Say "hi"',
  action: "accepted",
} as unknown as AuditEntry;

describe("audit CSV export", () => {
  it("header contains app_version and rules_version after the legacy columns", () => {
    const head = buildAuditCsv([]).split("\n")[0].split(",");
    expect(head.slice(-2)).toEqual(["app_version", "rules_version"]);
    expect(head).toEqual([...AUDIT_CSV_HEADERS]);
  });

  it("rows have as many cells as headers and escape quotes", () => {
    const rows = parseCsv(buildAuditCsv([base]));
    expect(rows[1]).toHaveLength(AUDIT_CSV_HEADERS.length);
    expect(rows[1][8]).toBe('Say "hi"');
  });

  it("neutralises formula starts and keeps commas, quotes, newlines intact", () => {
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"]) {
      expect(cell(bad)).toBe(`"'${bad}"`);
    }
    expect(cell("2.5.0")).toBe('"2.5.0"');
    expect(cell("2026-12-05T00:00:00Z")).toBe('"2026-12-05T00:00:00Z"');
    const nasty = { ...base, override_notes: 'a,b "c"\nline2 # =x' } as AuditEntry;
    expect(parseCsv(buildAuditCsv([nasty]))[1][12]).toBe('a,b "c"\nline2 # =x');
    const formula = { ...base, override_notes: "=cmd" } as AuditEntry;
    expect(parseCsv(buildAuditCsv([formula]))[1][12]).toBe("'=cmd");
  });

  it("writes stamped versions, and leaves legacy rows empty", () => {
    const stamped = {
      ...base,
      rule_version: "2026.12.01",
      snapshot: { app_version: "2.5.0", rules_version: "2026.12.01" },
    } as AuditEntry;
    expect(parseCsv(buildAuditCsv([stamped]))[1].slice(-2)).toEqual(["2.5.0", "2026.12.01"]);
    expect(parseCsv(buildAuditCsv([base]))[1].slice(-2)).toEqual(["", ""]);
  });
});
