# Doctor-Focused Responsive UI/UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Make the CDSS readable and calm for doctors on a clinic laptop (1280–1440 px), a ward tablet (768–1024 px) and a phone, without changing any clinical logic.

**Architecture:** Fix the three root causes found in the audit: (1) type scale too small, (2) layout sized by *viewport* breakpoints while the real space is eaten by a fixed sidebar and a fixed score panel, (3) data tiles that truncate or wrap their most important text. Use Tailwind v4 container queries and a flex split-pane instead of the `sm:pr-[456px]` padding hack.

**Tech Stack:** React, TanStack Start, Tailwind CSS v4.2 (container queries built in), shadcn/ui (`sheet.tsx`, `tooltip.tsx`), Vitest.

**Spec:** Audit in section 1 below (from the live site `?p=P001` at 1366, 1024 and 375 px, plus code reading). Clinical rules: `src/shared/cdss/afcare-rules.ts` is **out of scope — do not edit**.

## Global Constraints

- Do not change anything under `src/shared/cdss/` (engine, rules, tests stay green: `npm test` = 81 tests).
- Minimum text size **12 px** (`text-xs`); body **14 px** (`text-sm`); key clinical values **18–24 px**.
- Touch targets **≥ 44 px** on screens narrower than 1024 px.
- Never use colour alone for status: always icon or text as well (WCAG 1.4.1); body text contrast ≥ 4.5:1.
- Animate `transform`/`opacity` only; respect `prefers-reduced-motion` (existing `motion-reduce:` pattern).
- Keep existing U-03 alert colours (`alertTone.ts`) and the dark theme working.

---

## 1. Audit findings (what the screenshot shows)

| # | Finding | Evidence | Impact for a doctor |
|---|---|---|---|
| A1 | **Tiny type.** 355 uses of `text-[8–11px]` / `text-xs` across pages; labels at 9–10.5 px (`AssessmentPage.tsx:209,314,355,585,733,859`) | Tiles say "BP LATEST", "RESTING HR" in ~10 px caps | Cannot be read at arm's length or in a ward |
| A2 | **Content squeezed by two fixed things.** Sidebar is 256 px; when the score panel opens, page gets `sm:pr-[456px]` (`AssessmentPage.tsx:191`). At 1366 px that leaves ~650 px for a 3-column dashboard; at 1024 px ~330 px | Screenshot: comorbidity rail 240 px, cards wrap to 3-5 lines | The page the doctor is cross-checking becomes unreadable exactly when the panel is open |
| A3 | **Viewport breakpoints ignore real width.** `lg:grid-cols-[240px_1fr]` / `[280px_1fr_340px]` (`:295`) decide by window width, not by the space left | 1024 px layout shows a 1-word-per-line patient name ("Patient 1 - Siti") | Layout breaks between 1024 and 1440 px |
| A4 | **Lab tile label is a sentence.** "CRCL (COCKCROFT-GAULT, ML/MIN) — USED FOR DOAC DOSING" wraps to 5 lines; value then sits far below | Screenshot, "Laboratory metrics" | The number that drives DOAC dosing is the hardest to find |
| A5 | **Truncated data.** `truncate` on sub-labels shows "Measure…", "Actual …", "Not rec…", "Sample: 2026…" | Vitals and labs tiles (`Stat`, `:878`) | Date/source of a vital is cut off |
| A6 | **Orange-on-orange tiles.** Every flagged tile is orange text on orange tint; BP, weight and labs all look "abnormal" | Screenshot | Real abnormal values do not stand out (alert fatigue) |
| A7 | **Score panel noise.** "EMR" chip repeated on all 6 rows; title wraps to two lines next to the score badge; rows ~40 px | Right panel | Slow to scan; small tap targets on tablet |
| A8 | **Uppercase + wide tracking everywhere** (54 `uppercase`) | Section titles, tile labels | All-caps is ~15 % slower to read; reduces hierarchy |
| A9 | **No decision summary at the top.** AF status, both scores and the OAC recommendation are in different cards | Dashboard | Doctor must hunt for "what should I do" |
| A10 | **Panel is an overlay everywhere.** Fixed `sm:w-[440px]` drawer (`ScoreEvidenceModal.tsx:22`) at every size | Mobile screenshot: full-screen overlay, no way to see the dashboard | OK on phone (should be a bottom sheet), wrong on tablet |

## 2. Design decisions

1. **Type scale tokens** in `styles.css`: `--text-meta` 12 px, `--text-body` 14 px, `--text-value` 20 px (labs/vitals), `--text-title` 18 px. Labels become sentence case, 12 px, `font-medium`, no letter-spacing.
2. **Three layout modes by width:**
   - `≥ 1280 px`: sidebar (256) + content + **docked** score panel (`min(420px, 34vw)`) as a flex sibling — content reflows, no overlay.
   - `768–1279 px`: sidebar becomes a **56 px icon rail**; score panel is a right **Sheet** (overlay, 90 % max width 440).
   - `< 768 px`: existing top bar + bottom nav; score panel is a **bottom sheet** (85 dvh).
3. **Dashboard uses container queries.** The dashboard root is `@container`; columns are chosen by the width it actually has (`@3xl` ≥ 768 px → 2 cols, `@5xl` ≥ 1024 px → 3 cols). Tiles use `grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]`.
4. **Decision strip** (new, sticky under the header): AF status · CHA₂DS₂-VASc · HAS-BLED · OAC recommendation · "Review alerts" button. Everything else is supporting evidence below.
5. **Tiles:** label ≤ 2 short words (full wording moves to a tooltip / info icon), value 20 px, unit 12 px beside it, source/date line wraps (no `truncate`). Tinted only when truly abnormal; abnormal = tint **+ icon + word** ("High").
6. **Score panel rows:** 48 px tall, whole row is the checkbox hit area, one "Source: EMR" legend instead of six chips, score shown as a large number in the header, sticky footer.
7. **Regression guard:** a Vitest test fails the build if anyone adds `text-[8px]…text-[11px]` again.

## 3. File structure

| File | Action | Responsibility |
|---|---|---|
| `src/styles.css` | Modify | Type-scale tokens, `.label-meta` utility |
| `src/shared/styles/typeScale.test.ts` | Create | Fails on `text-[8–11px]` anywhere in `src/` |
| `src/shared/components/layout/SplitPane.tsx` | Create | Docked panel (≥1280) / Sheet (<1280) / bottom sheet (<768) |
| `src/shared/hooks/useMediaQuery.ts` | Create | `useMediaQuery(query)` (SSR-safe) |
| `src/shared/components/layout/AppShell.tsx` | Modify | Icon rail at 768–1279 px |
| `src/pages/assessment/AssessmentPage.tsx` | Modify | Remove padding hack, container-query grid, `Stat`, `Section`, `Row` |
| `src/pages/assessment/components/DecisionStrip.tsx` | Create | Sticky summary (A9) |
| `src/pages/assessment/components/ScoreEvidenceModal.tsx` | Modify | Panel content only; rows + header (A7) |
| `src/pages/patients`, `alerts`, `analytics`, `timeline`, `summary`, `audit` | Modify | Type floor, responsive tables (phase 4) |

---

## Phase 1 — Foundations (type scale + guard)

### Task 1: Type-scale tokens and regression test

**Files:**
- Modify: `src/styles.css` (inside `:root`, and a new utility at the end)
- Create: `src/shared/styles/typeScale.test.ts`

**Interfaces:**
- Produces: CSS utilities `.label-meta`, `.value-lg`; test `typeScale.test.ts` (will fail until Tasks 2–7 remove all tiny sizes, so it is committed with an allow-list that shrinks — see step 3).

- [ ] **Step 1: Add the tokens.** In `src/styles.css`, add at the end of the file:

```css
/* Doctor-readable type scale (min 12px). Use instead of text-[9–11px]. */
@layer components {
  .label-meta {
    font-size: 0.75rem; /* 12px */
    line-height: 1.25rem;
    font-weight: 500;
    color: var(--color-muted-foreground);
  }
  .value-lg {
    font-size: 1.25rem; /* 20px */
    line-height: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
}
```

- [ ] **Step 2: Write the guard test** `src/shared/styles/typeScale.test.ts`:

```ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const TINY = /text-\[(?:8|9|10|10\.5|8\.5|11)(?:px)?\]/g;
// Files still to be migrated. Remove an entry when its task is done; list must end empty.
const ALLOW: string[] = [];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

describe("type scale floor", () => {
  it("has no text smaller than 12px", () => {
    const offenders = walk("src")
      .filter((f) => !ALLOW.some((a) => f.replaceAll("\\", "/").endsWith(a)))
      .filter((f) => TINY.test(readFileSync(f, "utf8")) || ((TINY.lastIndex = 0), false));
    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Step 3: Seed the allow-list** with the 18 files currently failing (run `npm test -- typeScale`, copy the printed `offenders` into `ALLOW` as path suffixes). Run again → PASS.
- [ ] **Step 4: Commit** `git add src/styles.css src/shared/styles && git commit -m "feat(ui): add 12px type floor tokens and regression test"`

---

## Phase 2 — Layout (fixes A2, A3, A10)

### Task 2: `useMediaQuery` hook

**Files:** Create `src/shared/hooks/useMediaQuery.ts`

**Produces:** `useMediaQuery(query: string): boolean`

- [ ] **Step 1: Write it**

```ts
import { useEffect, useState } from "react";

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false); // false on server = mobile-first, no hydration mismatch
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}
```

- [ ] **Step 2: Commit** `feat(ui): add useMediaQuery hook`

### Task 3: `SplitPane` (docked panel / sheet / bottom sheet)

**Files:** Create `src/shared/components/layout/SplitPane.tsx`

**Interfaces:**
- Consumes: `useMediaQuery`; `Sheet`, `SheetContent` from `src/shared/components/ui/sheet.tsx`.
- Produces: `<SplitPane open onOpenChange panelTitle panel>{main}</SplitPane>`

- [ ] **Step 1: Write it**

```tsx
import type { ReactNode } from "react";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";

interface SplitPaneProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  panelTitle: string;
  panel: ReactNode;
  children: ReactNode;
}

export function SplitPane({ open, onOpenChange, panelTitle, panel, children }: SplitPaneProps) {
  const docked = useMediaQuery("(min-width: 1280px)");
  const phone = !useMediaQuery("(min-width: 768px)");

  if (docked) {
    return (
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
        {open && (
          <aside
            aria-label={panelTitle}
            className="w-[min(420px,34vw)] shrink-0 overflow-y-auto border-l border-border bg-card animate-in slide-in-from-right motion-reduce:animate-none"
          >
            {panel}
          </aside>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="min-w-0 flex-1">{children}</div>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side={phone ? "bottom" : "right"}
          className={phone ? "h-[85dvh] rounded-t-2xl p-0" : "w-[min(440px,90vw)] p-0"}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{panelTitle}</SheetTitle>
          </SheetHeader>
          <div className="h-full overflow-y-auto">{panel}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
```

- [ ] **Step 2: `npm run build`** → expect success. **Step 3: Commit** `feat(ui): add SplitPane layout`

### Task 4: Use `SplitPane` in the dashboard and drop the padding hack

**Files:** Modify `src/pages/assessment/AssessmentPage.tsx:185-195` and the `scorePanelOpen` conditionals at `:295` and `:661`; modify `src/pages/assessment/components/ScoreEvidenceModal.tsx:22` (remove the `fixed inset-y-0 right-0 … sm:w-[440px]` class string so it renders as plain content).

- [ ] **Step 1: Read** `ScoreEvidenceModal.tsx` lines 1–60 to see how it is opened/closed (props), and `AssessmentPage.tsx` where `scorePanelOpen` is set.
- [ ] **Step 2:** Wrap the page body: `<SplitPane open={scorePanelOpen} onOpenChange={setScorePanelOpen} panelTitle="Score checks" panel={<ScoreEvidenceModal … />}>…existing content…</SplitPane>`. Delete `sm:pr-[456px]`, and delete the `scorePanelOpen ? … : …` ternaries on the grid (`:295`) and aside (`:661`) — the grid is now container-driven (Task 6).
- [ ] **Step 3: Verify** in the browser at 1366, 1024, 375 px: panel docks at 1366 (dashboard reflows, not overlaid), is a right sheet at 1024, a bottom sheet at 375. Esc closes the sheet. `npm run build && npm test` green.
- [ ] **Step 4: Commit** `feat(ui): dock score panel on desktop, sheet on tablet/phone`

### Task 5: Sidebar icon rail at 768–1279 px

**Files:** Modify `src/shared/components/layout/AppShell.tsx:209` (`aside … w-60 lg:w-64`) and the nav item labels inside it.

- [ ] **Step 1:** Change width classes to `w-14 xl:w-64` and wrap each nav label and the "Active case" card text in `hidden xl:inline` / `hidden xl:block`. Add `title={label}` and `aria-label={label}` on each nav link so the rail stays accessible.
- [ ] **Step 2:** Make nav links `min-h-11` (44 px).
- [ ] **Step 3: Verify** at 1024 (rail, icons only, tooltips), 1366 (full labels). **Commit** `feat(ui): collapse sidebar to icon rail on tablets`

---

## Phase 3 — Dashboard hierarchy and tiles (fixes A1, A4–A6, A8, A9)

### Task 6: Container-query grid

**Files:** Modify `AssessmentPage.tsx:189-296`.

- [ ] **Step 1:** Make the page wrapper `@container` (`className="@container mx-auto max-w-[1600px] px-4 @3xl:px-6 py-4 space-y-4"`).
- [ ] **Step 2:** Replace the main grid class with:
  `grid grid-cols-1 gap-4 @3xl:grid-cols-[260px_1fr] @6xl:grid-cols-[260px_1fr_360px]`
  (3 columns only when the content area itself is ≥ 1152 px; otherwise the alert aside drops below).
- [ ] **Step 3:** Replace the tile grids at `:444` and `:483` with
  `grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3`.
- [ ] **Step 4: Verify** at 1920/1440/1366/1024/768/375 with panel open and closed: no horizontal scroll, no one-word-per-line headings. **Commit** `feat(ui): container-query dashboard grid`

### Task 7: Readable `Stat`, `Section`, `Row`

**Files:** Modify `AssessmentPage.tsx:805-886` (the three helpers) and every call site of `Stat` with a long `label` (grep `<Stat` — CrCl, eGFR, INR/TTR labels).

**Interfaces:** `Stat` props gain `unit?: string` and `abnormal?: "high" | "low"` (replaces `flag?: boolean`; keep `flag` working by mapping it to `"high"` until all call sites move).

- [ ] **Step 1: Replace `Stat`:**

```tsx
function Stat({ label, value, unit, abnormal, flag, subLabel, badge, title }: {
  label: string; value: React.ReactNode; unit?: string;
  abnormal?: "high" | "low"; flag?: boolean;
  subLabel?: string; badge?: string; title?: string;
}) {
  const state = abnormal ?? (flag ? "high" : undefined);
  return (
    <div
      title={title}
      className={`flex min-h-[6.5rem] flex-col justify-between rounded-xl border p-3 ${
        state ? "border-amber-600/50 bg-amber-50 dark:bg-amber-500/10" : "border-border bg-card"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="label-meta">{label}</span>
        {badge && <span className="rounded border border-primary/30 bg-primary/10 px-1.5 text-xs font-semibold text-primary">{badge}</span>}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`value-lg ${state ? "text-amber-900 dark:text-amber-200" : "text-foreground"}`}>{value}</span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        {state && <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">{state === "high" ? "▲ High" : "▼ Low"}</span>}
      </div>
      {subLabel && <p className="text-xs leading-snug text-muted-foreground">{subLabel}</p>}
    </div>
  );
}
```

- [ ] **Step 2: `Section`:** title `text-sm font-semibold text-foreground` (drop `uppercase tracking-wider`), padding `p-4`. **`Row`:** `text-sm`, `py-2`.
- [ ] **Step 3: Shorten labels.** CrCl tile: `label="CrCl"`, `unit="mL/min"`, `subLabel="Cockcroft-Gault · used for DOAC dosing"`; eGFR: `label="eGFR"`, `unit="mL/min/1.73 m²"`; Creatinine: `unit="µmol/L"`. Put the old long text in `title=`. Vitals: `label="BP (latest)"`, `unit="mmHg"`. Remove every `truncate`; show the full "Measured / Actual / Sample" date text.
- [ ] **Step 4:** Replace the remaining `text-[9–11px]` and `uppercase tracking-wider` in `AssessmentPage.tsx` (lines listed in A1) with `text-xs` / `label-meta`. Remove `AssessmentPage.tsx` from `ALLOW` in `typeScale.test.ts`.
- [ ] **Step 5: Verify** screenshot of P001 at 1366: CrCl label ≤ 2 lines, value 20 px, no truncated dates. `npm test` green. **Commit** `feat(ui): readable lab and vital tiles`

### Task 8: Decision strip

**Files:** Create `src/pages/assessment/components/DecisionStrip.tsx`; modify `AssessmentPage.tsx` (render it directly under the patient banner, `sticky top-0 z-20`).

**Interfaces:** Consumes the existing `CdssResult` (`src/shared/cdss/types.ts`) — read the exact field names for AF status, `scores`, OAC recommendation and alert count before writing; do not invent fields.

- [ ] **Step 1:** Read `types.ts` `CdssResult` and how `AssessmentPage.tsx` currently reads them (grep `result.`).
- [ ] **Step 2:** Build a single-row card: `AF status chip` · `CHA₂DS₂-VASc 6 (high)` · `HAS-BLED 1 (low)` · `OAC: recommended` · button `Review alerts (n)`. Scores use `value-lg`; each chip has an icon + word (not colour only). It wraps to 2 rows below `@2xl`, and the button becomes full-width on phone.
- [ ] **Step 3:** Clicking a score opens the existing score panel (same handler already used by the score buttons).
- [ ] **Step 4: Verify** at 6 widths; the strip stays visible while scrolling. **Commit** `feat(ui): add sticky decision strip`

### Task 9: Calm the colour system

**Files:** `AssessmentPage.tsx` and `src/shared/cdss/alertTone.ts` consumers (do not change the 4 U-03 colours).

- [ ] **Step 1:** Audit which tiles pass `flag`. Only abnormal values (per `RULES` thresholds already computed by the engine — do **not** re-derive them in the UI) may set `abnormal`. Normal BP/weight tiles must be neutral.
- [ ] **Step 2:** Check contrast of `text-muted-foreground` (`oklch(0.48 0.03 255)` on card) — target ≥ 4.5:1; if lower, darken to `oklch(0.42 0.03 255)` in `styles.css`.
- [ ] **Step 3: Commit** `fix(ui): reserve warning colour for abnormal values`

---

## Phase 4 — Score panel and the other screens (fixes A7, A10; type floor everywhere)

### Task 10: Score panel rows and header

**Files:** Modify `ScoreEvidenceModal.tsx` (457 lines; read the row renderer first) and `Cha2ds2VascHybrid.tsx`.

- [ ] **Step 1:** Header: title on one line (`text-base font-semibold`, shortened to "CHA₂DS₂-VASc"), score as `value-lg` with label "Score 6 · OAC recommended" below; close button `size-11`.
- [ ] **Step 2:** Rows: `min-h-12`, whole row is a `<label>` wrapping the checkbox; remove the per-row "EMR" chip; add one line under the header: "Pre-filled from EMR · tick to override". Rows changed by the doctor show "Edited" instead.
- [ ] **Step 3:** Footer `sticky bottom-0 bg-card/95 backdrop-blur p-3 border-t` with `Reset to EMR` (ghost) and `Confirm score` (primary, `min-h-11`).
- [ ] **Step 4:** Remove tiny fonts in `ScoreEvidenceModal.tsx`, `Cha2ds2VascHybrid.tsx`, `HasBledCalculator.tsx`, `EncounterQuestions.tsx`, `AfEvidenceCard.tsx`, `AfConfirmationModal.tsx`, `MissingDataCard.tsx`; delete them from `ALLOW`.
- [ ] **Step 5: Verify** keyboard: Tab through rows, Space toggles, Esc closes. **Commit** `feat(ui): faster, larger score panel`

### Task 11: Other pages — type floor and responsive tables

**Files:** `PatientsPage.tsx` (12 tiny), `AlertsPage.tsx` (17), `AnalyticsPage.tsx` (21), `TimelinePage.tsx` (16), `SummaryPage.tsx` (9), `AuditPage.tsx` (9), `accept.tsx`/`override.tsx`/`defer.tsx`, `AppShell.tsx` (15).

- [ ] **Step 1:** In each file replace `text-[9–11px]` with `text-xs` and long all-caps labels with `label-meta`; remove file from `ALLOW`.
- [ ] **Step 2:** Patients/Audit tables: below 768 px render each row as a stacked card (name + ID, key fields as `dl`), keep the table on ≥ 768 px; sticky table header; row height ≥ 44 px.
- [ ] **Step 3:** Alert action buttons (Accept / Override / Defer): same size, ≥ 44 px, Override and Defer not visually weaker than Accept (it is a clinical choice, not a default).
- [ ] **Step 4:** When `ALLOW` is empty, `npm test` must pass entirely. **Commit** per page.

---

## Phase 5 — Verification (definition of done)

### Task 12: Cross-device check

- [ ] **Step 1:** `npm test` (81 existing + type guard) and `npm run build` pass.
- [ ] **Step 2:** In the browser, for each of **1920, 1440, 1366, 1024, 768, 375 px** and for P001 (score panel open and closed), the Patients, Alerts, Audit pages: no horizontal scroll, no text < 12 px (`document.querySelectorAll('*')` computed `font-size < 12` returns only icons), no truncated clinical value or date.
- [ ] **Step 3:** Lighthouse accessibility ≥ 95 on `/?p=P001`; keyboard-only run through "open patient → open score panel → toggle → confirm → accept alert".
- [ ] **Step 4:** Dark mode spot-check on the dashboard and score panel.
- [ ] **Step 5:** Ask one clinician to read P001's dashboard from 60 cm and find CrCl, CHA₂DS₂-VASc and the OAC recommendation within 5 seconds each.

## Risks and notes

- `useMediaQuery` returns `false` on first render (SSR), so desktop users see the sheet layout for one frame; acceptable because the panel is closed on load. If it flashes, switch `SplitPane` to CSS-only (`hidden xl:block`) variants.
- Task 8 depends on exact `CdssResult` field names — read before writing.
- Deploy reminder from the handover: run `npm run reset:default` before merging to `main`.
