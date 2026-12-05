# Usability-test readiness: contradictions, versioning, release process

> **For agentic workers:** use superpowers:subagent-driven-development to run this plan task by task.

**Goal:** Fix the remaining clinical-wording contradictions the researcher's phone screenshots show, make every build identifiable by version (so findings from the usability test map to a known release), and set up a safe way to keep changing the app after UNIMED integration planning.

**Source:** researcher WhatsApp + 3 phone screenshots, 2026-12-05 (P002 reminder circled; P013 alerts and reminders pages; chat about later amendments, staging, usability test).

## Observations from the screenshots
1. **P013 (dabigatran 150 mg BD + verapamil):** the alert says "Reduce dabigatran to 110 mg BD" while the reminder right below says "OAC indicated — continue Dabigatran … Patient is on Dabigatran 150 mg BD". Same class of contradiction as F3, now for a dose change instead of a contraindication. (Task 13 kept "continue" for dose-reduction alerts on purpose; the researcher should now decide.)
2. **P002 (warfarin, male, CHA2DS2-VASc 6):** the researcher circled "OAC indicated — continue Warfarin". P002 also has "INR outside range" and "TTR 44.9% (<60%)" alerts, so "continue Warfarin" reads as if nothing needs changing. Her reason for circling is not stated: open question.
3. **Version labels disagree:** sidebar/header show "v2026.08.26" (hard-coded in AppShell.tsx l.75 and l.220) while the dashboard shows "rules v2026.12.01". There is no app version at all, so nobody can say which release a tester used. On the phone the header wraps to three lines because of this text.
4. **Reminders carry three decision buttons each** (No change / Update management / Remind at next visit). On a phone a list of reminders becomes very long; the "Process Chosen Decisions (N)" count mixes alerts and reminders.
5. **Patient switcher label truncates** ("Scenario 13 - D…") on phones.
6. Chat: later changes after UNIMED hand-over are expected; usability test will ask for fixes; staging environment must come from HASA IT; the researcher is time-constrained, so each change must be quick to hand over.

## Global Constraints
- `src/shared/cdss/afcare-rules.ts` must not be edited; 63 reference + benchmark tests stay green.
- Clinical wording changes go in `engine.ts` or new files (like `oacConsistency.ts`) and need researcher approval before merge to main.
- Text >= 12 px, targets >= 44 px, never colour alone. `patients.json` must equal `benchmark_patients.json`.

### Task 19: One source of truth for versions (app, rules, build)
**Files:** new `src/shared/version.ts`, `AppShell.tsx` (l.75, l.220), `AssessmentPage.tsx` (rules label), `AnalyticsPage.tsx` (l.489 text), `vite.config.ts` (define build sha + date), `CHANGELOG.md`, audit export in `AuditPage.tsx`, `ruleManifest.ts` (read-only use).
- `APP_VERSION` (semver, e.g. 2.4.0) from package.json; `RULES_VERSION` from `CLINICAL_RULES`; `BUILD_SHA` and `BUILD_DATE` injected at build time.
- Show "v2.4.0 · rules 2026.12.01" in the sidebar footer and a small About line (build sha + date) in the Audit page; remove the stale "2026.08.26" strings; header on phones must not wrap into three lines.
- Audit CSV export gets `app_version` and `rules_version` columns; new audit events record both (use the existing details/snapshot JSON, no migration unless unavoidable).
- Create `CHANGELOG.md` with dated entries from git history (see the progress report version table); add git tags `v2.0.0`…`v2.4.0` on the matching commits (local; pushing tags needs approval).
- Tests: version module (semver shape), export columns.

### Task 20: Dose-change reminders no longer say a flat "continue"
**Files:** `src/shared/cdss/oacConsistency.ts` (+ test), `engine.p013.test.ts` or extend `engine.scenarios.test.ts`.
- When a same-drug dose alert exists (`<drug>-reduce`, `dabigatran-dose`, other `*-dose` ids), rewrite the reminder to "OAC indicated — continue <Drug>, dose change recommended (see alert above)". Do not touch contraindication handling from Task 13.
- Requires the researcher's yes (open question 1). Tests assert real ids for P013 and P005 (rivaroxaban-reduce).

### Task 21: Warfarin reminder when INR/TTR control is poor (pending researcher answer)
- Only after the researcher explains what she expected for P002. Likely options: (a) reminder text "continue Warfarin, INR control poor (TTR 44.9%): see alerts", (b) ask whether to consider switching to a DOAC (guideline: TTR < 60%). No clinical rule is invented before she answers.

### Task 22: Phone polish
- Reminders: compact rows with one "Review" control that expands the three choices; "Process Chosen Decisions" shows alerts and reminders counts separately.
- Patient switcher: truncate the name with the ID always visible; header version text hidden below md.
- Check at 375 and 320 px in dark mode; 44 px targets.

### Task 23: Release process for usability testing and later UNIMED changes
**Files:** `docs/RELEASE_PROCESS.md`, `.github/workflows/deploy.yml` (staging job), `wrangler.jsonc` (second environment), `docs/HANDOVER.md`.
- Branches: `feat/*` -> PR -> `staging` branch (auto-deploys to a staging Worker with its own Supabase project) -> researcher/testers verify -> merge to `main` (production) and tag `vX.Y.Z`.
- Freeze rule: during a usability session no deploys to the tested environment; findings logged against the visible version.
- Answer for the researcher: yes, later amendments can be made without rebuilding from scratch; this repo plus a staging environment is all that is needed. HASA IT may require their own staging for UNIMED, so the hand-over package = repo + `HANDOVER.md` + `RELEASE_PROCESS.md` + `CHANGELOG.md`.
- Staging creation needs the user's Cloudflare/Supabase accounts and secrets (do not create or enter keys without the user).
- Feedback log template (`docs/USABILITY_FEEDBACK_LOG.md`): date, version, patient, what happened, severity, decision.

## Open questions for the researcher
1. P013: should the reminder say "continue dabigatran, dose change recommended" instead of a flat "continue Dabigatran 150 mg BD"?
2. P002: what exactly was wrong with "continue Warfarin" (INR/TTR poor? sex text? should it be an action)?
3. Reminders: is it acceptable that reminders need no decision (only alerts), to shorten the phone list?
4. Who at HASA IT creates the staging environment, and what is the UNIMED timeline?
