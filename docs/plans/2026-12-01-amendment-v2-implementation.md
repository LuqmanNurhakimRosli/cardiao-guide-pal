# AFCArE amendment v2: implementation plan (2026-12-01)

Source of truth: `Latest amendment/My HEART AFCArE — Spesifikasi Pembetulan untuk Pengaturcara (v2).docx`
plus the reference code `afcare-rules.ts` (63 tests). Gap analysis: `Latest amendment/ANALYSIS_amendment_v2.md`.

## Architecture after this change
- **Auth + persistence: Supabase** (your own project; keys in `.env`). Login only by email/password,
  accounts created in the Supabase dashboard.
- **Patient data: still JSON** via the EMR adapter (`mock` = benchmark JSON; HASA cohort stays in `data/hasa/`).
- **Per-encounter clinician answers** (AF confirmation, valve confirmation, AF symptoms) and the **audit log** are stored in
  Supabase tables with RLS, written with the signed-in clinician's token (so `auth.uid()` = clinician ID).
- **Clinical rules:** `src/shared/cdss/afcare-rules.ts` (reference code, unchanged) + `engine.ts` merges it with the
  unchanged modules (AF identification, BP, HbA1c, reassessment).

## Phases
| # | Covers | Work |
|---|---|---|
| 0 | S-01..S-03 | Done earlier today: login, requireAuth on every server fn + API, session clinician ID, HASA data out of bundle, server pagination. |
| 1 | S-03, U-02, R-03, L-12 storage | Migration `cdss_encounter_answers` (+RLS). Drop unsecured `20260827_cdss_audit_log.sql`. Audit log → `cdss_audit_events`. Server client uses the user's JWT. Setup guide for a new Supabase project. |
| 2 | Acceptance #1 | Copy `afcare-rules.ts` + test into `src/shared/cdss/`; add vitest; `npm test` runs all 63. |
| 3 | L-01..L-12, C-01, U-03, L-08 | Engine: clinic gate = `clinicType()`; AF detection + confirmation gate; `runCorrectedRules()`; keep BP/HbA1c/reassessment (as reminder); dedupe by id; `sortAlerts`; new result fields `status`, `questions`, `oac`, `clinic`, `scores.ttr`, `has_dose_alert`. Remove PINRR. BP module ignores invalid readings ("/"). Rule manifest = RULES. Version 2026.12.01. |
| 4 | U-01, U-02, U-04, U-05, U-06, L-04 display, L-12 UI | Dashboard states ("CDSS not run — confirm AF", "Encounter not at Cardiology or INR Clinic"), score chips "—" before confirmation, Active Rx real, CrCl/eGFR labels + tooltip, TTR tile, valve question, /alerts guard, severity colours, Edoxaban filter, aria-labels, English-only action labels, "Possible valvular AF". |
| 5 | D-01, D-02 | Benchmark: eGFR values, P006/P008 → INR Clinic. Adapter: stop inventing eGFR/INR dates. HASA loader: drop "/" BP, age at encounter. |
| 6 | D-03, R-01..R-04 | Adapter maps `vitals.heart_rate`, `echo.latest_date`, `af_symptoms_persistent`; rate-control panel + symptom question; clinic filter (All / Cardiology / INR). |
| 7 | Acceptance | `npm test` (63/63), `npm run build`, browser check of the 10 benchmark AF cases vs the spec table. |

## Decisions to confirm with Kak Liza
1. The install snippet keeps only `bp-uncontrolled`, `hba1c-high` and reassessment, but the spec also says the BP and
   HbA1c rules are unchanged and the HASA form (6.5, 7) requires "No BP" / "No HbA1c" reminders. **Kept:** all BP and
   HbA1c module outputs, plus weight/creatinine missing reminders; duplicates removed by id (reference wins).
   Old `chf-unknown` / `vascular-unknown` are replaced by the reference reminders.
2. Apixaban 2-of-3 check is skipped when CrCl cannot be calculated (reference behaviour, left as is).
3. D-02/D-03 real values (sex, clinic, INR, doses, HR, echo) need HASA EMR extracts; only the mapping is done here.

## Status (2026-12-01, end of day)
| Item | Status |
|---|---|
| S-01, S-02, S-03 | Done |
| L-01 … L-12 | Done (engine uses `afcare-rules.ts` unchanged) |
| C-01, U-01 … U-06 | Done |
| D-01 | Done (benchmark eGFR + P006/P008 clinic; fake eGFR / INR dates removed from adapter) |
| D-02 | Done from the real extract (`npm run import:hasa`, then `npm run load:hospital`): 269 patients / 282 encounters, real clinic per sheet, real doses, de-identified. Still missing in source: sex (all "Female"), creatinine, dated INR, DOB, visit dates → see `Latest amendment/HASA_data_request_for_IT.md` |
| D-03, R-01 … R-04 | Done in code; HR and echo date show "not recorded" until the EMR supplies them |
| Acceptance: 63 reference tests | Pass (`npm test`, plus 18 engine-vs-spec-table tests) |
| Acceptance: 10 benchmark outputs | Pass in `engine.benchmark.test.ts`; on screen (signed in) P001 and P002 match the spec table |
| Supabase | Tables created; login, AF confirmation, Accept, audit log (with clinician email) and reload persistence verified in the browser |

## You (Luqman) need to do
1. Create a Supabase project → put `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (+ `VITE_` copies) in `.env` and Cloudflare.
2. Run the SQL in `supabase/migrations/` (SQL editor or `supabase db push`).
3. Authentication → disable public sign-ups; create clinician users.
