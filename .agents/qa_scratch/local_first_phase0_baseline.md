# Local-first Phase 0 Baseline

Role: `@qa`
Date: 2026-06-22
Execution source: `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md`
Constraint: no subagent/subquery delegation; role behavior follows `.agents/agents.md`.

## Scope

Phase 0 establishes the Local-first migration baseline before implementation. The public-version plan overrides Firebase-first statements in `.agents/context.md`; Firebase is reviewed as current/legacy evidence, not target architecture.

Mobile and tablet verification are out of scope for this plan.

## Source Batch Plan

Reviewed with a context-limited source approach:

| Batch | Area | Files / evidence | Status |
| --- | --- | --- | --- |
| 1 | Persistence / Firebase boundary | `src/hooks/usePersistedSeatingStore.js`, `src/hooks/useFirebase.js`, `src/utils/manualSave.js`, keyword inventory | Reviewed in Phase 0 |
| 2 | Google Sheets import/write-back | `src/hooks/useGoogleSheets.js`, `src/hooks/useFirebase.js`, `src/App.jsx`, `src/components/Toolbar.jsx`, keyword inventory | Reviewed by boundary + inventory |
| 3 | Export / portable snapshot | `src/hooks/useExport.js`, `src/utils/portableSnapshot.js`, `src/utils/jsonExportBuilder.js`, smoke scripts | Reviewed |
| 4 | Public UI status wording | `src/components/AppShell.jsx`, `src/components/DashboardHome.jsx`, keyword inventory | Inventoried |
| 5 | DnD / auto-seat invariants | existing focused scripts and `check:qa` subchecks | Verified by scripts |

Phase 0 did not read all source files at once.

## Current Dependency Inventory

### Firebase

- `src/firebase.js` imports Firebase SDK and initializes RTDB when `VITE_FIREBASE_DATABASE_URL` exists.
- `src/hooks/useFirebase.js` owns `saveStateToFirebase()`, `loadStateFromFirebase()`, `subscribeToState()`, `useFirebaseStatus()`, and `syncToGoogleSheets()`.
- `src/hooks/usePersistedSeatingStore.js` still schedules debounced Firebase autosave for every state mutation.
- `src/App.jsx`, `src/components/AppShell.jsx`, `src/components/DashboardHome.jsx`, `src/utils/manualSave.js`, and existing smoke scripts still expose Firebase status / manual save / failure recovery semantics.
- Public Local-first Phase 1 must create an adapter boundary before removing public Firebase execution paths.

### Google Sheets

- Import path is preserved through `useGoogleSheets().fetchGuests(options)` with user-provided URL override.
- Manual paste import exists through `ImportGuestsModal` and `pastedGuestRows.js`.
- Write-back still exists through `syncToGoogleSheets()` in `useFirebase.js`, `handleSyncSheets()` in `App.jsx`, and the Toolbar "同步排位結果到 Google Sheets" action.
- Public Local-first work must remove write-back as a product flow while keeping Google Sheets import.

### Export / Portable Snapshot

- `useExport()` exposes JSON, Excel, seating PDF, floor PDF, floor SVG, floor PNG, AI prompt copy, and portable snapshot export.
- `buildPortableSnapshot()` includes `kind`, `version`, `exportedAt`, `appState`, `workspaceSettings`, and selected localStorage label overrides.
- `normalizePortableSnapshot()` supports current portable snapshots and legacy JSON AppState backups.
- `buildJsonBackup()` currently returns raw AppState; Phase 4 should formalize a public activity backup schema.

### Local-only / IndexedDB

- No IndexedDB implementation exists yet.
- Current `db === null` path is local-only session memory, not durable persistence.
- `localStorage` is currently used for Google Sheets URL, workspace settings, and floor-design label overrides, not the main seating state.

## QA Matrix

| Area | Invariant | Current result | Phase owner |
| --- | --- | --- | --- |
| AppState round-trip | JSON backup restores guests/tables/tablePositions/unassigned/party/group/rules/locks | Pass via `check:qa` | `@engineer` Phase 1/4 |
| Portable snapshot | portable export/import preserves AppState + workspace settings + label overrides | Pass via `npm run check:portable-snapshot` | `@engineer` Phase 4 |
| Firebase removal | public build must not execute Firebase autosave/status/manual save | Current blocker: Firebase is still public path | `@engineer` Phase 1 |
| Sheets import-only | Sheets import remains, write-back removed | Current blocker: write-back still public UI/path | `@engineer` Phase 1/4 |
| DnD integrity | 10-seat hard limit and move flows remain valid | Existing smoke passes in `check:qa` | `@engineer` Phase 1+ |
| Auto-seat | preview-first and group/lock behavior remain valid | Existing smoke passes in `check:qa` | `@engineer` Phase 6 |
| Public UI language | Firebase/cloud-sync wording removed from public UI | Current blocker: AppShell/Dashboard still show Firebase wording | `@designer` Phase 2/5 |
| Desktop-only scope | no mobile/tablet gate required | Confirmed | `@qa` Phase 7 |

## Verification

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run check:phase4-designer-ux` | Pass |
| `npm run check:phase0-import-party` | Pass |
| `npm run check:portable-snapshot` | Pass |
| `git diff --check` | Pass; only LF/CRLF warnings |
| `npm run check:qa` | Pass after rerunning with approved escalation for known Vite/Rolldown sandbox `spawn EPERM`; production build succeeded with existing chunk-size warning |

## Findings

### P1-LF0-01: Public path still Firebase-first

`usePersistedSeatingStore()` imports Firebase and schedules Firebase autosave directly. Public Local-first cannot be implemented safely until persistence is abstracted behind an adapter.

Owner: `@engineer` Phase 1.

### P1-LF0-02: Google Sheets write-back is still public UI

`syncToGoogleSheets()` remains available and `Toolbar` still exposes sync wording. Public MVP requires Google Sheets import-only.

Owner: `@engineer` Phase 1 / Phase 4.

### P1-LF0-03: Local-only mode is not durable

Current `db === null` mode prevents crashes but only keeps state in memory. Refresh/close persistence requires IndexedDB adapter before public release.

Owner: `@engineer` Phase 1.

### P2-LF0-04: Import modal contract drift was repaired

`ImportGuestsModal` had drifted from the paged grid smoke contract. It now preserves a direct spreadsheet grid, row controls, page-size controls, URL-driven Sheets import, and focused checks pass.

Owner: fixed during Phase 0 because it blocked lint/check:qa.

## Phase 0 Gate

Pass to start Phase 1:

- Portable snapshot round-trip passed.
- JSON/AppState round-trip passed through `check:qa`.
- `check:qa` passed with production build after known sandbox EPERM escalation.
- No evidence that backup/restore is currently blocking Phase 1.

## Handoff To Phase 1

Use `@engineer`.

Must do:

- Introduce a persistence adapter boundary.
- Make IndexedDB the public default persistence adapter.
- Keep Firebase only as explicit legacy/private adapter if retained.
- Remove public UI access to Firebase status/manual save/failure wording.
- Remove Google Sheets write-back from public product flow.
- Keep Google Sheets import and manual paste import working.
- Add IndexedDB AppState round-trip verification before Phase 2.

