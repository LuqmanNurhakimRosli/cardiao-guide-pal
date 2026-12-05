import { describe, expect, it } from "vitest";
import {
  APP_VERSION,
  BUILD_DATE,
  BUILD_SHA,
  RULES_VERSION,
  formatVersionLabel,
  isSemver,
  resolveAppVersion,
  resolveBuildDate,
  resolveBuildSha,
  versionStamp,
} from "./version";

describe("version module", () => {
  it("validates semver shape", () => {
    expect(isSemver("2.5.0")).toBe(true);
    for (const bad of ["2.5", "v2.5.0", "2.5.0-rc1", "", undefined, 2.5]) {
      expect(isSemver(bad)).toBe(false);
    }
  });

  it("falls back instead of throwing when injected values are missing or malformed", () => {
    expect(resolveAppVersion(undefined)).toBe("dev");
    expect(resolveAppVersion("junk")).toBe("dev");
    expect(resolveBuildSha(undefined)).toBe("unknown");
    expect(resolveBuildSha("not a sha")).toBe("unknown");
    expect(resolveBuildSha("ABC1234")).toBe("abc1234");
    expect(resolveBuildDate("2026-12-05T10:00:00.000Z")).toBe("2026-12-05");
    expect(resolveBuildDate("yesterday")).toBe("unknown");
  });

  it("exports usable constants at import time (vitest does not apply vite.config define unless configured, so values fall back)", () => {
    expect(typeof APP_VERSION).toBe("string");
    expect(typeof BUILD_SHA).toBe("string");
    expect(typeof BUILD_DATE).toBe("string");
    expect(RULES_VERSION).toMatch(/^\d{4}\.\d{2}\.\d{2}$/);
  });

  it("formats the sidebar label and the audit stamp", () => {
    expect(formatVersionLabel("2.5.0", "2026.12.01")).toBe("v2.5.0 · rules 2026.12.01");
    expect(formatVersionLabel("dev", "2026.12.01")).toBe("dev · rules 2026.12.01");
    expect(versionStamp()).toEqual({ app_version: APP_VERSION, rules_version: RULES_VERSION });
  });
});
