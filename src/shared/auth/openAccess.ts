/**
 * Open-access mode (requested by the researcher, 2026-12-03): no login page. Each visitor is
 * signed in automatically as an anonymous Supabase "guest", so saved answers and the audit log
 * still work (recorded as Guest). The database only lets guests in while
 * supabase/optional/open_access_on.sql has been run; supabase/optional/open_access_off.sql turns it
 * off at once and deletes guest accounts. Then remove VITE_OPEN_ACCESS / OPEN_ACCESS.
 *
 * NOTE: this does not meet spec S-01 / HASA AC-19 (login required). Use only with the benchmark
 * (fictional) cases; never with real patient data.
 */
export const OPEN_ACCESS = import.meta.env.VITE_OPEN_ACCESS === "true";
