# AF re-confirmation on every open + HR 130/verapamil scenario cases

**Goal:** (A) ask the clinician to confirm AF every time a patient profile is opened; (B) add labelled scenario patients with resting HR 130 bpm on verapamil 80 mg TDS so the researcher can see the alerts.

**Source:** researcher WhatsApp 2026-12-04 ("bila tekan open cdss terus keluar yg ni, every time buka profil patient"; "buat 2-3 patient HR 130 on verapamil 80 tds").

## Global Constraints
- `src/shared/cdss/afcare-rules.ts` must not be edited. 63 reference + 18 benchmark tests stay green.
- No clinical rule changes beyond what a task states. Never rely on colour alone. Targets >= 44px, text >= 12px (typeScale guard test).
- `src/shared/data/patients.json` must equal `benchmark_patients.json` at the end (`npm run reset:default` semantics).
- Do not commit `src/routeTree.gen.ts` line-ending noise.

### Task 17: Ask AF confirmation on every profile open
**Files:** `src/pages/assessment/AssessmentPage.tsx`, `src/routes/index.tsx`, new `src/pages/assessment/visitConfirmation.ts` (+ test), maybe `src/shared/cdss/server.functions.ts`, Patients page / patient switcher (to clear the visit state).
**Behaviour:**
- Today the modal opens only when `livecdss.status === "awaiting_confirmation"`, which is false once `encounter_answers.af_confirmed` is stored. New: the dashboard treats AF as unconfirmed for this visit until the doctor answers in this visit, even if a stored answer exists. Show the existing AfConfirmationModal immediately on open (when AF evidence exists), and the dashboard shows "CDSS not run — confirm AF" with no alerts until answered.
- A "visit" = opening a profile from the Patients directory, switching patient, or a full page reload. Returning to the dashboard from the SAME patient's alerts/summary/timeline/action pages in the same tab must NOT re-prompt. Keep this state in memory only (small module, e.g. a Set of patient ids confirmed this visit, cleared for a patient when the Patients directory or patient switcher is used). Not persisted.
- Confirm / Reject both call the existing `submitAnswer({question:"af_confirmed", answer})` so each answer is saved and audited every time (a new audit event per confirmation). Reject replaces the earlier stored answer and ends the workflow (existing behaviour).
- Modal: Confirm AF is the default/primary action, focus lands on it, Enter confirms, Esc must NOT silently dismiss without an answer (keep current blocking behaviour); buttons >= 44px.
- Do not change `/alerts` gating (`loadConfirmedEncounter`); note the limitation in the report.
- Pure helper(s) get unit tests. Verify in the browser (dev server, mandatory): P001, P002, P003 (previously confirmed) show the modal on open; Confirm runs the CDSS; navigating dashboard -> alerts -> back to dashboard for the same patient does not re-prompt; going to Patients and opening the patient again does re-prompt; Reject shows "AF not confirmed — CDSS workflow terminated"; P006 (never confirmed) unchanged.
- Commit small commits.

### Task 18: HR 130 + verapamil 80 mg TDS scenario patients
**Files:** `src/shared/data/benchmark_patients.json`, `src/shared/data/patients.json` (kept identical), tests that count benchmark patients, new `src/shared/cdss/engine.scenarios.test.ts`, new `docs/HR130_VERAPAMIL_RESULT.md`, `docs/HANDOVER.md` mention (counts).
**Add three clearly labelled scenario patients (fictional, not part of the spec's 10-case table):**
- P013: dabigatran 150 mg BD, CrCl >= 30 (choose weight/creatinine/age < 75 accordingly), verapamil 80 mg TDS, resting HR 130 (with heart_rate_date). Expected: `dabigatran-dose` "Reduce dabigatran to 110 mg BD" (R9 verapamil) and `R1-rate-uncontrolled`.
- P014: apixaban (standard dose, no dose-reduction criteria), verapamil 80 mg TDS, HR 130. Expected: `R1-rate-uncontrolled` and no verapamil dose alert.
- P015: warfarin + bisoprolol 5 mg OD + verapamil 80 mg TDS, HR 130. Expected: `R1-rate-uncontrolled`; record in the note that no rule flags beta-blocker + verapamil (researcher question).
- Label them in the data (e.g. a `label`/benchmark note field the UI already shows as "Benchmark Case", else a "Scenario Case" tag) so the UI never presents them as spec cases. Clinic = Cardiology (eligible). Existing spec tests (10-case table, 63 reference) must stay green and still cover only P001–P012; update any hard-coded "12 patients" count.
- Tests assert the real observed alert ids (observe first, do not guess) and include the drug list so verapamil is recognised as a rate-control drug.
- Result note `docs/HR130_VERAPAMIL_RESULT.md`: per patient, alerts/reminders observed, what the researcher should check, and open questions (R1 text ignores existing verapamil, LVEF unknown, beta-blocker + verapamil, no verapamil dose limits). Plain language.
- Optional wording change is NOT in scope.
- Verify in the browser: P013–P015 appear in the Patients list with the scenario label and the dashboard shows the alerts; screenshot-free text checks are fine.
