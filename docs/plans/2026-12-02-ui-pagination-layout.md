# UI/UX: pagination and fixed sidebar (2026-12-02)

## Problem
- Patient directory and audit log render long lists; with the HASA cohort (282+ encounters) or a growing
  audit trail the page becomes very long.
- The whole page scrolls, so the left navigation (and Sign out at its bottom) scrolls out of view.

## Page review
| Page | Long list? | Action |
|---|---|---|
| Patients | Yes, grows with cohort (server already pages, 50/page, controls only "Prev 1/N Next") | 10 per page by default, 10/25/50 selector, numbered pages, always show "1–10 of N" |
| Audit log | Yes, up to 500 rows rendered at once | Same pagination over the filtered rows (client side; export still exports all filtered rows) |
| Analytics | No (fixed-size charts and KPI cards) | None |
| Dashboard / Alerts / Summary / Timeline | No (one patient, bounded lists) | None; benefit from the fixed sidebar |

## Changes
1. **App shell (desktop ≥ md):** shell fills the viewport (`h-dvh`); sidebar stays fixed with its own
   scroll for the nav only; Sign out pinned at its bottom; only the content column scrolls. Content scrolls
   back to the top on every page change. Mobile keeps the current sticky header + bottom bar.
2. **`ListPagination` component** (`src/shared/components/ListPagination.tsx`): "Showing a–b of N",
   rows-per-page select, Prev / numbered pages with ellipsis / Next, 44 px touch targets on mobile,
   `aria-current="page"`, `nav aria-label`.
3. **Patients:** `size` search param (10 default, 25, 50; server caps at 50 as before, S-02).
4. **Audit log:** page + size state, reset to page 1 when a filter changes.

## Done when
Build, type-check, tests pass; in the browser: sidebar and Sign out stay put while content scrolls,
patients page 1 shows P001–P010 and page 2 shows P011–P012, audit pagination works.
