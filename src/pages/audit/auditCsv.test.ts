import { describe, expect, it } from "vitest";
import { AUDIT_CSV_HEADERS, buildAuditCsv } from "./auditCsv";
import type { AuditEntry } from "@/shared/cdss/types";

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
    const row = buildAuditCsv([base]).split("\n")[1];
    expect(row).toContain('"Say ""hi"""');
    expect(row.split('","').length).toBe(AUDIT_CSV_HEADERS.length);
  });

  it("writes stamped versions, and leaves legacy rows empty", () => {
    const stamped = {
      ...base,
      rule_version: "2026.12.01",
      snapshot: { app_version: "2.5.0", rules_version: "2026.12.01" },
    } as AuditEntry;
    expect(buildAuditCsv([stamped]).split("\n")[1].endsWith('"2.5.0","2026.12.01"')).toBe(true);
    expect(buildAuditCsv([base]).split("\n")[1].endsWith('"",""')).toBe(true);
  });
});
