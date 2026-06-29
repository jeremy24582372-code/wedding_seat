# QA Review 2026-06-29 Static Batch

Role: `@qa`
Scope: current dirty working tree review only. No subagents used.

## Verification

- `npm run check:qa` failed.
- Passing before failures: data integrity, Local-first events/backups/conflicts, public final QA, Donate spike, export contract, portable snapshot, DnD, undo/redo, canvas layer order, floor design layout/export.
- Failing gates:
  - Lint: `src/utils/floorDesignSvgBuilder.js` has unused `renderMainMedallion`.
  - Phase 1 Local-first persistence and Phase 4 designer UX: smoke scripts still expect `匯入清單` / `開啟匯入清單窗格` while UI now uses `匯入賓客`.
  - Floor PDF renderer: still expects `class="wfp-design-main-medallion"`.
  - `git diff --check`: extra blank lines at EOF in `src/App.jsx`, `src/components/ImportGuestsModal.jsx`, and `src/components/Toolbar.jsx`.

## Findings

1. P1: Restore or formally retire the main-table medallion contract.
   - Source has `renderMainMedallion()` defined but no longer rendered.
   - `scripts/check-wedding-floor-print-renderer.mjs` still asserts `wfp-design-main-medallion`.
   - Recommendation: restore the render call and associated main-table styles unless this was an intentional visual redesign. If intentional, update the renderer test and remove the unused function in the same change.

2. P1: Align import-copy smoke tests with the new `匯入賓客` wording.
   - UI now uses `匯入賓客`; scripts still require `匯入清單`.
   - Recommendation: follow KB lesson 099: update all smoke assertions to require the new copy and reject stale legacy copy where useful.

3. P2: Donate QR accessibility labels still say Apple Pay.
   - Visible helper copy is neutral, but `aria-label` and image `alt` still say `Apple Pay`.
   - Recommendation: change those labels and script expectations to payment-method-neutral wording such as `手機付款 QR Code`.

4. P2: Clean whitespace before completion.
   - `git diff --check` reports new blank lines at EOF in three files.
   - Recommendation: remove the extra EOF blank lines and rerun `git diff --check`.

## Residual Risk

- Public path search did not show a new Firebase runtime or Google Sheets write-back path in changed UI files.
- `src/data/builtInExampleActivity.generated.js` search found no URL payload, supporting the anonymous-example claim.
- Browser interaction was not run in this review; after fixes, run `npm run check:qa` plus a focused desktop check for legal dialog focus/escape and Donate link target behavior.
