# Spotlight Guided Tour Task - 2026-06-29

## Scope

- Replace the centered onboarding welcome modal with a guided tour.
- Keep the first step as a required newlywed setting dialog.
- Add DOM spotlight steps that advance when the guided target is clicked.
- Add a header button beside Donate:
  - `新手引導` when inactive.
  - `跳過新手引導` when active.
- Persist completed/skipped tour state in `localStorage` using `wedding-seat-onboarding-done`.

## Implementation Checklist

- [x] Replace `OnboardingOverlay.jsx` and CSS with first-step form plus spotlight tour.
- [x] Wire onboarding active/manual start/skip state in `App.jsx`.
- [x] Add `data-tour` attributes to dashboard, tabs, toolbar, export modal, and backup status.
- [x] Update smoke checks to validate the new tour contract.
- [x] Run verification commands and record results.

## Review Notes

- Implemented a 15-step guided tour with first-step newlywed settings and subsequent DOM spotlight cards.
- Header now shows `新手引導` when inactive and `跳過新手引導` while touring.
- Added safe handling for missing targets and recalculation on resize/scroll.
- Verification passed:
  - `npm run check:phase2-entry-ux`
  - `npm run check:phase4-designer-ux`
  - `npm run lint`
  - `npm run build` (rerun escalated after sandbox `spawn EPERM`)
  - `npm run check:qa`
  - Headless Chrome CDP interaction check through Step 5 (`新人設定` -> `匯入範例`)


### 2026-06-30 correction

- Restored the two approved activity-creation guidance steps: `activity-management-create` and `activity-management-dialog`.
- Phase 2 smoke now treats the guided tour as a 15-step sequence so future QA does not remove these steps as drift.
