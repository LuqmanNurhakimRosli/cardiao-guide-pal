# Researcher Feedback Fixes (fix-system-af.pdf) — Continuation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Continues `docs/plans/2026-12-03-doctor-ui-responsive.md` (Tasks 1–12) on branch `feat/doctor-ui`; numbering continues at Task 13. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Fix the four problems the hospital researcher (Akak Liza) reported from live testing of the dashboard on 2026-12-03.

**Architecture:** Three small, independent fixes: (A) the reminder text contradicts the contraindication alert (engine post-processing, reference rules untouched), (B) the full-screen loading flash on navigation (router pending UI), (C) the score → score → action-review order is not enforced (UI + route gate). A fourth item (resting HR 130) is a test-and-report task, not a feature.

**Tech Stack:** React, TanStack Start/Router, Tailwind v4, Vitest.

**Spec:** `docs/plans/fix-system-af.pdf` source = `C:\Users\Luqman Nurhakim\Downloads\fix-system-af.pdf` (WhatsApp messages + 4 screenshots, Malay). Translations below.

## Global Constraints

- `src/shared/cdss/afcare-rules.ts` (researcher's reference code) and `afcare-rules.test.ts` (63 tests) are **not edited**. Clinical fixes go in `src/shared/cdss/engine.ts` or new files under `src/shared/cdss/`, with new tests; the 18 benchmark tests must stay green unless the researcher must decide (then stop and report `NEEDS_CONTEXT`, never edit expected values).
- Any change to clinical wording/behaviour is listed in the final report for the researcher to validate.
- Keep the UI rules from the previous plan: ≥12 px text, ≥44 px touch targets, never colour alone, container-query layout, no `@`-variants on the `@container` element.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; never stage `src/routeTree.gen.ts`.

## 1. The feedback (translated) and how we read it

| # | Researcher said (Malay → English) | Reading / evidence | Task |
|---|---|---|---|
| F1 | "but why when pressed, it goes blank for a moment" | `src/router.tsx` `defaultPendingComponent` is a full-screen spinner (`min-h-dvh`, no sidebar) shown after 150 ms and held ≥300 ms (`defaultPendingMs: 150`, `defaultPendingMinMs: 300`). Every dashboard ↔ alerts navigation replaces the whole page with an empty screen. | 14 |
| F2 | "for patient 1, 2… none are confirmed AF" | **Ambiguous.** Probably: benchmark patients 1, 2 … already show "AF confirmed by clinician" so the AF-confirmation step is never seen; only P003/P006 are "awaiting confirmation". | open question |
| F3 | Patient 3: "information conflicts. The top says dabigatran is contraindicated, so dabigatran must not be used, but the bottom part says continue dabigatran" | Alert `dabigatran-avoid` (CrCl 25.8 < 30, "Stop dabigatran and switch") **and** reminder `stroke-oac-continue` "OAC indicated — continue Dabigatran… Continue Dabigatran; review dose and adherence" (`afcare-rules.ts:451-455`) appear together in the combined review. The reminder ignores the drug alert. | 13 |
| F4 | "can you try setting resting heart rate to 130 … want to see what happens" | P005 has no resting HR ("not recorded"). There is no HR input; the engine's rate-control module (R1/R2/R4/R8, `RULES.rate.hrUncontrolled` = 110) reads `vitals.heart_rate`. She wants the outcome of HR 130. | 16 |
| F5 | "…it can open action review straight and ask for confirmation, whereas the calculator [is on the] left. It should be CHA₂DS₂-VASc score first, HAS-BLED score, then action review" | `Open Action Review` is enabled by `!(dirty \|\| incompleteCha)` (`AssessmentPage.tsx` ~l.843) and the strip's `reviewDisabled={dirty \|\| incompleteCha}`; neither requires the two score confirmations (`draft.chaConfirmed`, `draft.hasBledConfirmed`, ~l.185-189), and the `/alerts` route gate (`loadConfirmedEncounter`) checks AF status only. | 15 |

## 2. Open questions for the researcher (do not block execution)

1. **F2:** should patients 1 and 2 also *ask* for AF confirmation, or did you mean they are simply AF-confirmed? (No change made until answered.)
2. **F4:** is a typed "Resting HR" field on the dashboard wanted (clinician enters today's HR)? That changes the data model (encounter answers feeding the engine) and is **not** in this plan; Task 16 only simulates HR 130 and reports.
3. **F3:** the plan changes the reminder to "OAC indicated — **switch from dabigatran** (contraindicated at CrCl <30); choose a suitable anticoagulant". Please confirm this wording.

---

## Task 13: Reminder must not say "continue" a contraindicated OAC (F3)

**Files:**
- Modify: `src/shared/cdss/engine.ts` (post-process the alert list after the rules run)
- Create: `src/shared/cdss/oacConsistency.ts` (pure function `reconcileOacReminder(alerts)`)
- Test: `src/shared/cdss/oacConsistency.test.ts`

**Interfaces:**
- Consumes: the engine's alert type (`CdssAlert` in `src/shared/cdss/types.ts` or exported by `afcare-rules.ts` — read the exact name/fields first: `id`, `severity`, `title`, `detail`, `recommendation`, `action`, `priority`, plus how dose alerts mark a stop: id ends `-avoid`, `action`/recommended value `'DISCONTINUE'`, `priority === RULES.priority.contraindicated`).
- Produces: `reconcileOacReminder(alerts: CdssAlert[]): CdssAlert[]` — when an alert exists whose id matches `/^(apixaban|rivaroxaban|edoxaban|dabigatran)-avoid$/` (drug contraindicated/discontinue) **and** the alert `stroke-oac-continue` exists for the same drug, replace the latter with `{ ...alert, id: 'stroke-oac-switch', title: 'OAC indicated — switch from <Drug> (contraindicated)', recommendation: 'Stop <Drug> (see alert above) and start a suitable anticoagulant; the stroke-prevention indication remains.' }`. All other alerts pass through untouched, order preserved.

- [ ] **Step 1: Read** `afcare-rules.ts` around lines 440-460 (`stroke-oac-continue`) and 545-610 (the `*-avoid` alerts), `engine.ts` (where alerts are assembled), and `engine.benchmark.test.ts` (does any case assert `stroke-oac-continue` together with a `*-avoid` alert? P003 is CrCl 25.8 on dabigatran).
- [ ] **Step 2: Write the failing test** `oacConsistency.test.ts`: (a) alerts = [`dabigatran-avoid` (priority contraindicated), `stroke-oac-continue` (detail "Patient is on Dabigatran 150 mg BD")] → output has no alert titled `continue`, has `stroke-oac-switch` whose title contains "switch from Dabigatran" and the `dabigatran-avoid` alert unchanged; (b) alerts with only `stroke-oac-continue` → unchanged; (c) `rivaroxaban-avoid` + `stroke-oac-continue` on Rivaroxaban → switched; (d) `dabigatran-avoid` + a continue reminder for a *different* drug → unchanged; (e) non-contraindication dose alert (`rivaroxaban-dose`, "Reduce to 15 mg") + continue → unchanged (reduce ≠ stop). Build fixtures with the real alert type; derive the drug name from the avoid alert's id prefix (capitalised) and match it case-insensitively against the continue alert's title.
- [ ] **Step 3: Run** `npx vitest run src/shared/cdss/oacConsistency.test.ts` → FAIL (module missing).
- [ ] **Step 4: Implement** `oacConsistency.ts` per the interface (no mutation; return new array).
- [ ] **Step 5: Wire it into `engine.ts`** right after the alert list is complete and before sorting/return, so the Combined Review, dashboard alert panel and DecisionStrip all see the reconciled list.
- [ ] **Step 6: Add one engine-level test** in `engine.benchmark.test.ts`-style new file `engine.p003.test.ts`: run the engine on benchmark P003 and assert **no** alert title matches `/continue dabigatran/i` while `dabigatran-avoid` is present. If an existing benchmark/reference test now fails because it expects the old contradictory output → STOP, report `NEEDS_CONTEXT` with the failing assertion (researcher must decide).
- [ ] **Step 7: Run** `npx vitest run` (expect all green) and `npm run build`.
- [ ] **Step 8: Browser check** `http://localhost:8081/?p=P003` → `/alerts?p=P003`: the Reassessment/"OAC indicated" item now says switch, not continue; also P005 (rivaroxaban) unchanged. Commit `fix(cdss): do not tell clinicians to continue a contraindicated OAC`.

## Task 14: No blank screen on navigation (F1)

**Files:**
- Modify: `src/router.tsx` (pending behaviour, preloading)
- Modify: `src/shared/components/layout/AppShell.tsx` only if needed to host a skeleton
- Create: `src/shared/components/PageSkeleton.tsx`

**Interfaces:** Produces `PageSkeleton` (no props): content-area skeleton (a hero block + 3 card blocks) using `Skeleton` from `src/shared/components/ui/skeleton.tsx`, `aria-busy`, `motion-reduce` safe.

- [ ] **Step 1: Reproduce.** In the browser (localhost:8081), go dashboard → "Open Action Review" and back; screenshot the intermediate state (use `javascript_tool` to slow: set `await new Promise(r=>setTimeout(r,0))` is not enough — instead throttle by loading `/?p=P003` then clicking and capturing at ~200 ms with repeated screenshots). Record that the whole viewport (sidebar included) turns into a centred spinner.
- [ ] **Step 2: Fix.** (a) Make the default pending component render **inside** the app chrome: the pending component for routes that use `AppShell` should be `<AppShell …><PageSkeleton/></AppShell>`-like content (read how routes pass `selectedId`; if the shell needs the patient, show it without the patient card). (b) Set `defaultPendingMs: 250` and `defaultPendingMinMs: 0` so fast navigations show no flash at all and slow ones never flicker. (c) Add `defaultPreload: "intent"` so hovering/focusing "Open Action Review"/nav links starts the loader early. Keep `defaultPreloadStaleTime: 0` unless it causes duplicate server calls (check Network tab).
- [ ] **Step 3: Verify** dashboard ↔ alerts ↔ patients navigation: sidebar stays visible throughout, no full-screen blank, spinner replaced by skeleton only after 250 ms; reduced-motion respected (`animate-pulse motion-reduce:animate-none`). `npx tsc`, `npx vitest run`, `npm run build`.
- [ ] **Step 4: Commit** `fix(ui): keep the app shell visible while pages load`.

## Task 15: Enforce CHA₂DS₂-VASc → HAS-BLED → Action Review (F5)

**Files:**
- Modify: `src/pages/assessment/AssessmentPage.tsx` (button gating + auto-open of the next unconfirmed score)
- Modify: `src/pages/assessment/components/DecisionStrip.tsx` / `decisionSummary.ts` (review button state)
- Modify: `src/pages/alerts/loadConfirmedEncounter.ts` (route gate)
- Test: `src/pages/assessment/components/decisionSummary.test.ts` (add cases), new `src/pages/alerts/reviewGate.test.ts` if the gate becomes a pure function

**Interfaces:**
- Produces: `nextRequiredStep(d: { chaConfirmed: boolean | null | undefined; hasBledConfirmed: boolean | null | undefined; status: CdssResult["status"] }): "af" | "cha" | "hasbled" | "review"` in `src/pages/alerts/reviewGate.ts` (pure): `status !== "complete"` → `"af"`; `chaConfirmed !== true` → `"cha"`; else `hasBledConfirmed !== true` → `"hasbled"`; else `"review"`.

- [ ] **Step 1: Read** `AssessmentPage.tsx` ~l.150-230 (`incompleteCha`, `draft.chaConfirmed`, `draft.hasBledConfirmed`, the two auto-open conditions and the commit handlers that navigate to `/alerts` after HAS-BLED confirm) and ~l.835-850 (`Open Action Review`), plus how `draft`/confirmations are persisted per encounter (`useEncounterAnswer`, `getPatientWithCdss`) so the gate can read the same values on the server loader.
- [ ] **Step 2: Failing test** `reviewGate.test.ts` for `nextRequiredStep`: awaiting_confirmation → `af`; complete + both null → `cha`; cha true + hasBled null → `hasbled`; cha false → `cha`; both true → `review`.
- [ ] **Step 3: Implement** `reviewGate.ts` and make the tests pass.
- [ ] **Step 4: Use it.** (a) `Open Action Review` and the strip's "Review alerts" button: when `nextRequiredStep !== "review"` do not navigate; instead open the required calculator (`openScorePanel("cha" | "hasbled")`) — the button label becomes "Confirm CHA₂DS₂-VASc first" / "Confirm HAS-BLED first" (text, not only disabled), and keeps `disabled` only for `dirty`. (b) `/alerts` route loader: after the AF check, if `nextRequiredStep` is `cha`/`hasbled` → `throw redirect({ to: "/", search: { p } })` so a typed URL or back button cannot skip the scores. (c) After `Confirm Score` on CHA₂DS₂-VASc the HAS-BLED panel opens (existing behaviour — keep), and after HAS-BLED confirm navigate to `/alerts` (existing — keep).
- [ ] **Step 5: Browser check** with P001 (fresh encounter): `Open Action Review` → opens CHA₂DS₂-VASc panel; confirm → HAS-BLED panel; confirm → lands on `/alerts`; typing `/alerts?p=P001` in a new encounter state redirects back to the dashboard. `npx vitest run`, `npm run build`.
- [ ] **Step 6: Commit** `feat(flow): require CHA₂DS₂-VASc then HAS-BLED before action review`.

## Task 16: Resting HR 130 scenario (F4) — test and report

**Files:**
- Create: `src/shared/cdss/engine.hr130.test.ts`
- Create: `docs/RESTING_HR_130_RESULT.md` (short note for the researcher)

- [ ] **Step 1: Read** `src/shared/data/benchmark_patients.json` P005 (rivaroxaban, no HR) and the rate-control module (`afcare-rules.ts` ~l.666+, `RULES.rate`).
- [ ] **Step 2: Write the test** `engine.hr130.test.ts`: clone P005 in memory with `vitals.heart_rate = 130` (and a `heart_rate_date`), run the engine exactly as `engine.benchmark.test.ts` does, assert the "Resting heart rate not recorded" reminder is gone and a rate-control alert/reminder for uncontrolled HR (≥110) is present (assert on the real alert ids found in Step 1 — print them first, then hard-code the actual ids).
- [ ] **Step 3: Run** it; the output list of alerts is the answer to the researcher.
- [ ] **Step 4: Browser demonstration (local only, not committed):** temporarily edit the dev copy of `src/shared/data/patients.json` P005 `heart_rate: 130`, view the dashboard + `/alerts?p=P005` + screenshot the Resting HR tile (should show "▲ High"), then `git checkout -- src/shared/data/patients.json` (it must hold only the 12 benchmark cases; confirm with `git status`).
- [ ] **Step 5: Write** `docs/RESTING_HR_130_RESULT.md` (what appears at HR 130: tile, alert text, order in the review) in plain English for the researcher; commit `test(cdss): resting HR 130 scenario and result note`.

## Self-review

- Spec coverage: F1→T14, F3→T13, F4→T16, F5→T15, F2→open question. ✔
- Types: `nextRequiredStep` defined in T15 and used only there; `reconcileOacReminder` defined in T13, used in `engine.ts`. ✔
- Placeholders: Task 13/15/16 begin with a read step because exact alert/draft field names must come from the code (the plan cannot guess them); tests are specified case by case.
