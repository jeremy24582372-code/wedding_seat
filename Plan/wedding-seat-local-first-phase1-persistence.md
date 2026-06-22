# Phase 1 Persistence Boundary Report

Role: `@engineer`

Source plan: `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md`

## Scope

This phase establishes the public Local-first persistence boundary and removes public runtime dependencies on Firebase state, manual Firebase save UI, and Google Sheets write-back sync UI.

## Implemented

- Added IndexedDB persistence adapter in `src/utils/indexedDbPersistence.js`.
  - Database name: `wedding-seating-local-first`
  - Stores:
    - `events`
    - `eventSnapshots`
    - `settings`
  - Public adapter exports `loadState()`, `saveState()`, and `subscribe()`.
  - Current Phase 1 uses a single default event wrapper; Phase 3 can expand this to full multi-event CRUD.
- Added `src/utils/legacyFirebasePersistence.js` to wrap existing Firebase helpers behind the same adapter shape.
  - This file is not imported by the public app path.
- Refactored `src/hooks/usePersistedSeatingStore.js`.
  - Public default is `localFirstPersistenceAdapter`.
  - Loads saved state from IndexedDB on startup.
  - Saves app state through debounced local adapter writes.
  - Exposes `storageReady`, `storageStatus`, local save failure, retry, and dismiss contract.
- Updated public UI path.
  - Removed Firebase status from `AppShell`.
  - Removed manual Firebase save button and copy.
  - Removed Google Sheets write-back sync button from dashboard and toolbar.
  - Kept Google Sheets import / paste import entry points.
  - Updated snapshot import confirmation to describe local browser persistence.
- Updated QA gates.
  - Added `npm run check:phase1-local-persistence`.
  - Updated `npm run check:qa` to use public Local-first gates instead of public Firebase/manual-save gates.
  - Updated existing snapshot/export smoke tests to include `floorPlan.gridSize`.

## Runtime Evidence

Browser smoke was run against an isolated origin:

- URL: `http://127.0.0.1:5187/wedding_seat/`
- Flow: app loads -> add guest `LocalFirst-1782108191431` -> wait for autosave -> reload -> open guest list -> guest remains visible.
- Result:
  - Before reload visible count: `2`
  - After reload visible count: `2`
  - Local status visible: `本機已啟用`
  - Browser console errors/warnings: none

The temporary Vite server on port `5187` was stopped after verification.

## Verification

- `npm run check:phase1-local-persistence` passed.
- `npm run lint` passed.
- `npm run check:phase4-export-contract` passed.
- `npm run check:portable-snapshot` passed.
- `npm run check:phase0-state-json` passed.
- `npm run check:phase4-designer-ux` passed.
- `npm run check:qa` passed with sandbox escalation for Vite/Rolldown production build.
  - Non-escalated run passed all Node gates and lint, then failed only at build with known Windows sandbox `spawn EPERM`.
  - Escalated rerun completed production build successfully.
- Public source/build search had no matches for:
  - `Firebase 已連線`
  - `Firebase 斷線`
  - `Firebase 儲存失敗`
  - `同步試算表`
  - `同步到試算表`
  - `btn-sync-sheets`
  - `firebaseStatus`
  - `useFirebaseStatus`
  - `syncToGoogleSheets`
  - `performManualSave`
  - `fbReady`
- `git diff --check` passed with line-ending warnings only.

## Gate

Phase 1 gate is met:

- IndexedDB adapter can round-trip complete `AppState`.
- Public app path uses Local-first persistence.
- Public UI no longer exposes Firebase status/manual save or Google Sheets write-back sync.
- Legacy Firebase code remains available only behind a separate adapter wrapper and is not imported by the public app path.

Proceed to Phase 2.
