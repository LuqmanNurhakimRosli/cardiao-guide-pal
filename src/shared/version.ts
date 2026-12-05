/**
 * Single source of truth for "which release is this?" (task 19).
 * Consumers: AppShell (sidebar/header label), AuditPage (About line), AnalyticsPage (rules label),
 * store.server.ts (stamps new audit events).
 *
 * Why: testers and the researcher must be able to say which build they used, and every audit
 * row must be traceable to an app release + rule set. Values are injected at build time by
 * vite.config.ts (`define`); this module never throws if they are missing (tests, odd tooling)
 * and falls back to "dev"/"unknown" instead.
 */
import { CDSS_RULE_VERSION } from "@/shared/cdss/ruleManifest";

// ---- Build-time globals (declared here; injected by vite.config.ts `define`) ----
declare const __APP_VERSION__: string | undefined;
declare const __BUILD_SHA__: string | undefined;
declare const __BUILD_DATE__: string | undefined;

/** Semver "MAJOR.MINOR.PATCH" (no pre-release/build suffix: keeps labels and CSV simple). */
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

/** True when `v` is a plain semver string. */
export function isSemver(v: unknown): v is string {
  return typeof v === "string" && SEMVER_RE.test(v);
}

/**
 * Reads an injected global safely. `typeof` guards against ReferenceError when the
 * constant was not defined (vitest without the define, or tooling bypassing vite config).
 */
function readInjected(read: () => string | undefined): string | undefined {
  try {
    const v = read();
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  } catch {
    return undefined;
  }
}

/** Pure resolver, exported for tests: invalid or missing input falls back to "dev". */
export function resolveAppVersion(raw: string | undefined): string {
  return isSemver(raw) ? raw : "dev";
}

/** Pure resolver: only a short hex sha is accepted; anything else becomes "unknown". */
export function resolveBuildSha(raw: string | undefined): string {
  return raw && /^[0-9a-f]{4,40}$/i.test(raw) ? raw.toLowerCase() : "unknown";
}

/** Pure resolver: keeps the calendar date of an ISO timestamp, otherwise "unknown". */
export function resolveBuildDate(raw: string | undefined): string {
  const m = raw?.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : "unknown";
}

export const APP_VERSION = resolveAppVersion(
  readInjected(() => (typeof __APP_VERSION__ === "undefined" ? undefined : __APP_VERSION__)),
);
export const BUILD_SHA = resolveBuildSha(
  readInjected(() => (typeof __BUILD_SHA__ === "undefined" ? undefined : __BUILD_SHA__)),
);
export const BUILD_DATE = resolveBuildDate(
  readInjected(() => (typeof __BUILD_DATE__ === "undefined" ? undefined : __BUILD_DATE__)),
);

/** Clinical rule-set version (owned by ruleManifest.ts, re-exported so UI imports one module). */
export const RULES_VERSION = CDSS_RULE_VERSION;

/** Short label for the sidebar/header, e.g. "v2.5.0 · rules 2026.12.01". */
export function formatVersionLabel(app = APP_VERSION, rules = RULES_VERSION): string {
  const appPart = isSemver(app) ? `v${app}` : app;
  return `${appPart} · rules ${rules}`;
}

/** Short label for narrow headers, e.g. "v2.5.0" (rules version omitted). */
export function formatAppLabel(app = APP_VERSION): string {
  return isSemver(app) ? `v${app}` : app;
}

/** Provenance stamp written into audit snapshot JSON (no DB migration needed). */
export function versionStamp(): { app_version: string; rules_version: string } {
  return { app_version: APP_VERSION, rules_version: RULES_VERSION };
}
