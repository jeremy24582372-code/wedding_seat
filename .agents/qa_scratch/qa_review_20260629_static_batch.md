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

## Fix Review - 2026-06-30

Role: `@engineer`

### Changes

- Neutralized Donate QR accessibility labels in `src/components/DonatePanel.jsx`; `aria-label` and image `alt` now say `手機付款 QR Code` instead of Apple Pay.
- Updated `scripts/check-phase4-designer-ux.mjs` to require the neutral phone-payment QR labels.
- Updated `README.md` to align the Google Sheets URL window name with the current `匯入賓客` copy.
- During full QA, fixed an additional Phase 2 onboarding contract issue: `src/components/OnboardingOverlay.jsx` keeps the approved 15-step tour, including the activity creation and activity dialog steps, and `src/components/OnboardingOverlay.css` restores real dimmed spotlight masks.

### Verification

- `npm run lint` passed.
- `npm run check:phase1-local-persistence` passed.
- `npm run check:phase2-entry-ux` passed.
- `npm run check:phase4-designer-ux` passed.
- `npm run check:floor-pdf-renderer` passed.
- `npm run check:qa` currently fails outside this onboarding correction on `Phase 4 export contract` and `Floor design layout`; focused onboarding, Donate/designer UX, lint, floor export/image/PDF renderer, and production build stages pass in the current run.
- `git diff --check` passed with LF/CRLF warnings only.

### Notes

- Main-table medallion rendering, import-copy smoke assertions, and EOF whitespace were already clean in the current worktree before code edits; the focused gates confirmed those contracts.
- Current full-QA blockers are the separate floor-design contract drift (`viewBox="0 0 228.938 297"` vs expected `210 297`, plus center-aisle spacing), so they were not changed by the onboarding-step correction.

### User correction - 2026-06-30

- The activity creation guidance steps are intentional. Restored `activity-management-create` and `activity-management-dialog`, and updated Phase 2 smoke from 13 steps to 15 steps.
