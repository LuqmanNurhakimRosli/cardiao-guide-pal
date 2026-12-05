# Changelog

Versions follow `MAJOR.MINOR.PATCH`; the app version lives in `package.json` and is shown in the
sidebar next to the clinical rules version (`src/shared/cdss/ruleManifest.ts`). Dates are commit dates.

## 2.5.0 - Unreleased
- One source of truth for versions: app version, rules version, build sha and build date.
- Sidebar shows "v2.5.0 · rules 2026.12.01"; Audit page shows the build; stale "2026.08.26" labels removed.
- New audit events and the Audit CSV export record `app_version` and `rules_version`.

## 2.4.0 - 2026-12-04
- AF confirmation is asked every time a patient profile is opened (per-visit state, accessible dialog).
- Scenario patients P013-P015 (resting HR 130 and verapamil) with a Scenario Case badge.

## 2.3.0 - 2026-12-04
- Researcher feedback fixes F1, F3, F4, F5: no "continue" advice for a contraindicated OAC,
  CHA2DS2-VASc then HAS-BLED required before action review, app shell stays visible while pages load.

## 2.2.0 - 2026-12-03 to 2026-12-04
- Faster, larger score panel.
- Doctor-focused responsive UI: split-pane score panel, collapsible sidebar rail, sticky decision strip,
  readable lab and vital tiles, 12 px text floor and 44 px touch targets, audit records as cards on phones.

## 2.1.0 - 2026-12-03
- Login system removed (sign-in and clinician-role requirement from 2.0.0 no longer apply).
- Score checks shown in a side panel beside the dashboard.
- Public Supabase settings baked into the browser build.

## 2.0.1 - 2026-12-02
- Deploy fixes (Supabase vars in wrangler config, CI on Node 24), scrollable confirmation dialogs,
  numbered pagination and fixed sidebar.

## 2.0.0 - 2026-12-01
- AFCArE amendment v2: security hardening, corrected clinical rules, Supabase persistence,
  sign-in with a clinician role required for CDSS access (at the time; removed in 2.1.0).

## 1.0 (prototype) - 2026-04-24 to 2026-09-04
- First CDSS prototype: rules engine, EMR adapter, patient dashboard, alert accept/override/defer,
  audit log, patient directory with CSV export.
