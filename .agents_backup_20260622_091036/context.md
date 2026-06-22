# Wedding Seating Helper — Project Context

> A personal tool that lets the couple import guest lists from Google Sheets, arrange seating via drag-and-drop (10 seats per table), and export results. Target users: Jeremy & Yuri, wedding date 2027-01-23.

## Core Architecture Rules

1. **Serverless Backend** — Pure frontend React app; data stored in Firebase Realtime Database with Google Sheets import/write-back
2. **Auto-sync** — Seating changes are debounced and auto-saved to Firebase (`AUTOSAVE_DEBOUNCE_MS`)
3. **Single-user / Shared State** — No complex auth system; cross-device sync via Firebase
4. **10-seat hard limit** — Every table has exactly 10 seats; enforced in both UI and logic
5. **Environment Variables** — Firebase config and Google Apps Script URL go in `.env` (Vite `VITE_` prefix); must be set in GitHub Secrets for deployment
6. **Defensive Firebase Init** — `firebase.js` checks whether `VITE_FIREBASE_DATABASE_URL` exists; if missing, `db = null` (no crash). `useSeatingState` detects `db === null` and sets `fbReady = true` immediately, entering local-only mode (no persistence)
7. **Import Reconciliation Guard** — On import, source name is the stable key for each party; duplicate names within the same batch are skipped. Re-importing an existing source name updates the `PartyRow`, primary guest, companion seat-units, groups, and lock references — it must never create duplicate guests
8. **Desktop-only Target** — This is an internal planning tool used on desktop computers; default verification covers desktop browser only. Mobile viewport verification is not required unless the user explicitly expands scope

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | React | 19.x |
| Build Tool | Vite | latest |
| Drag & Drop | dnd-kit (@dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities) | latest |
| Styling | Vanilla CSS (custom properties) | — |
| Export - CSV/Excel | SheetJS (xlsx) | latest |
| Export - PDF | State-driven print window HTML/SVG | no extra package |
| Data Source | Google Apps Script Web App | — |
| Persistence | Firebase Realtime Database | — |
| Deployment | GitHub Pages via GitHub Actions | — |
| ID Generation | uuid | 14.x |
| Language | JavaScript (JSX) | ES2022+ |

## Supported Verification Scope

- **Primary target**: desktop browser on a computer.
- **Runtime QA**: desktop Browser/Chrome verification is allowed and expected for drag/drop, layout, Firebase status, import/sync, export, and toast behavior.
- **Out of scope by default**: mobile viewport, phone-specific layout, tablet-specific layout, and cross-device visual QA. Only test these when the user explicitly asks for mobile/tablet support.

## Password

20270123

## Data Models

### Guest (seat-unit)

```js
{
  id: string,          // UUID, generated on import or manual add
  name: string,        // required; companion format: "Name CompanionN"
  category: string,    // relationship category (see Category Color System)
  diet: string,        // dietary notes; not provided by current import source, manual/legacy only
  source: string,      // 'import' (from Sheets) | 'manual' (manually added)
  tableId: string|null,// assigned table ID, null = unassigned
  partyId: string|null,// Phase 0.5: points to partyRow.id; null = no party (manual add or legacy)
  partyRole: string,   // Phase 0.5: 'primary' | 'companion'; legacy fallback = 'primary'
  nameEdited: boolean, // companion only: true = name was manually locked by user in edit modal,
                       // re-import will not overwrite; default false; not needed for primary guest
}
```

### PartyRow (source row)

```js
// Phase 0.5: represents one imported row from Google Sheets (may map to multiple seats)
{
  id: string,          // UUID
  sourceName: string,  // original name (dedup key)
  category: string,    // relationship category
  tableLabel: string,  // designated table (empty string = unspecified)
  headcount: number,   // number of seats this row represents, integer 1–10
  guestIds: string[],  // expanded guest seat-unit ID list
  source: 'import' | 'manual'
}
```

### GuestGroup (group association)

```js
// Phase 5: companion groups, manual groups, and lock preferences
{
  id: string,
  name: string,
  guestIds: string[],
  sourcePartyId: string|null,  // points to PartyRow.id when auto-created from headcount > 1
  preference: string,          // 'same-table' | 'nearby' | 'separate'
  locked: boolean,             // synced with lockedAssignments member state
  notes: string
}
```

### Table

```js
{
  id: string,          // UUID
  label: string,       // display name (e.g. "Table 1", "Head Table")
  seats: 10,           // fixed capacity
  guestIds: string[]   // ordered list of guest IDs (max length 10)
}
```

### AppState (Firebase & in-memory)

```js
{
  guests: Guest[],
  tables: Table[],
  tablePositions: { [tableId]: { x, y } }, // FloorPlan free-drag positions
  unassignedGuestIds: string[],             // guests not yet placed
  partyRows: PartyRow[],                    // Phase 0.5: source row records (pre-expansion)
  guestGroups: GuestGroup[],                // Phase 5: companion/manual groups & preferences
  seatingRules: object,                      // Phase 4: preview-first auto-seat rules
  lockedAssignments: { [guestId]: boolean }, // Phase 5: locked seats; auto-seat won't move these
  lastSaved: ISO8601 string
}
```

> `tablePositions` and `unassignedGuestIds` must be written to Firebase; missing either causes table positions to reset or guest pool to disappear after reload.
> `partyRows` must also be written to Firebase; when missing, legacy Firebase data falls back to `[]` without crashing.
> `guestGroups`, `seatingRules`, and `lockedAssignments` must be written to Firebase; when missing, they fall back to `[]`, default rules, and `{}` respectively, without crashing.

## Seating Integrity Contract

`seatingIntegrity.js` is the core protection layer for Firebase load, table removal, and data repair:

- `normalizeSeatingStateFromFirebase()` discards invalid guest/table IDs, removes duplicate seat references, releases guests exceeding 10-seat limit or with duplicate assignments back to unassigned, and realigns `guest.tableId`.
- `removeTableFromState()` must synchronously release that table's guests, delete `tablePositions[tableId]`, clear `lockedAssignments` for released guests, and re-normalize `guestGroups`.
- When adding any Firebase state field or table/guest mutation, ensure this protection layer's invariants are preserved.

## Metrics Definitions (Phase 0.5)

| Metric | Field | Definition |
|--------|-------|------------|
| Source row count / Parties | `stats.partyTotal` | `partyRows.length` |
| Actual headcount / Seats | `stats.seatTotal` | Sum of `partyRows.headcount` |
| Assigned seats | `stats.assignedSeats` | `guests.filter(g => g.tableId)` |
| Unassigned seats | `stats.unassignedSeats` | `guests.filter(g => !g.tableId)` |

## Google Sheets Data Pipeline

### Apps Script — Expected Output Format

Google Apps Script (`apps-script-doPost.js`) must return a JSON array with English keys:

```json
[
  { "name": "John", "category": "Groom's Side", "tableLabel": "Table 1", "headcount": 2 },
  { "name": "Jane", "category": "Bride's Side", "tableLabel": "", "headcount": 1 }
]
```

### useGoogleSheets.js — Field Mapping Rules

`fetchGuests()` supports both English keys and Chinese header fallbacks (defensive mapping):

| JSON key | Chinese header fallback | Notes |
|----------|----------------------|-------|
| `name` | `姓名` | Required; empty values are filtered out |
| `category` | `關係分類` → `關係` | Defaults to `'其他'` |
| `tableLabel` | `桌次` | May be empty; when present, import auto-assigns to matching table |
| `headcount` | `人數` | **Phase 0.5**; empty or invalid defaults to `1`, max `10`; determines seat-unit expansion and capacity stats |
| `diet` | `飲食` | Optional legacy field; current import source has removed this column, empty string is valid |

> **Important**: Current import source columns are "姓名 / 關係分類 / 桌次 / 人數". `飲食` is retained only for legacy data compatibility and manual-add use; it is no longer a required import source field.
> **Phase 0.5**: `人數` is not a remark field — it determines how many seat-units this row expands into and affects table capacity statistics.

### Import Reconciliation Rules

`applyGuestImport()` first deduplicates within a single import batch by `name`; duplicate source rows are counted as skipped. For source names that already exist, the system updates the same party instead of creating a second set of guests:

- Existing primary guest updates name, category, diet, `partyId`, and `partyRole`.
- When `headcount` increases, new "Name CompanionN" seat-units are added; when it decreases, excess companions are removed and their table references are cleared.
- `partyRows` preserves source row truth; `guestIds` is realigned to currently existing seat-units.
- `guestGroups` is maintained via `ensurePartyGuestGroups()`; `lockedAssignments` only retains references for still-existing guests.
- When a source row has `tableLabel`, missing tables are created and party seat-units are assigned where possible; seat-units that don't fit go to unassigned.

### Google Sheets Sync Write-back Rules

`syncToGoogleSheets()` must read the Apps Script `doPost()` response body before determining success:

- `{ ok: true }` or `{ success: true }` is an explicit success.
- `{ ok: false }` or `{ success: false }` must show sync failure even if HTTP status is 200.
- Non-JSON, empty body, opaque response, non-2xx HTTP, or network failure must never show success.
- `buildGoogleSheetsPayload()` outputs only `name / category / diet / tableLabel`; Apps Script writes these as "姓名 / 關係分類 / 飲食 / 桌次".
- `headcount` is import-only capacity data and must not be included in sync payload or sync target sheet.

## Project Structure

```
排座位/
├── .agents/
│   ├── agents.md              ← Agent role definitions
│   ├── context.md             ← This file (project knowledge)
│   └── qa_scratch/            ← QA batch audit scratch output
├── .env                       ← VITE_SHEETS_URL, VITE_FIREBASE_*, VITE_PASSWORD_HASH (do not commit)
├── .github/
│   └── workflows/
│       └── deploy.yml         ← GitHub Actions: build + deploy to GitHub Pages
├── apps-script-doPost.js      ← Google Apps Script source (deploy separately via GAS editor)
├── database.rules.json        ← Firebase Realtime Database security rules
├── eslint.config.js           ← ESLint flat config
├── firebase.json              ← Firebase CLI config
├── .firebaserc                ← Firebase project alias
├── index.html
├── package.json
├── vite.config.js             ← base: '/wedding_seat/' (GitHub Pages repo subpath)
├── scripts/                   ← Node.js verification scripts (see Verification Scripts section)
├── 啟動排座位幫手.bat          ← Local dev one-click launcher
├── public/
│   ├── favicon.svg
│   ├── icons.svg
│   └── fonts/                 ← Local font files
└── src/
    ├── main.jsx               ← Entry point, wraps PasswordGate
    ├── App.jsx                ← Root component + DnD context + layout
    ├── App.css                ← Global styles
    ├── design-tokens.css      ← CSS custom properties design token system
    ├── index.css              ← Base reset & font import
    ├── firebase.js            ← Defensive Firebase init (db may be null)
    ├── assets/
    │   ├── hero.png
    │   ├── react.svg
    │   └── vite.svg
    ├── components/
    │   ├── AppShell.jsx / .css       ← App shell frame, brand bar, Firebase/lastSaved status
    │   ├── PlannerTabs.jsx           ← Overview / Guests / Groups / Floor Plan tab scaffold
    │   ├── PasswordGate.jsx / .css   ← Password-protected entry (SHA-256 hash verification)
    │   ├── ErrorBoundary.jsx         ← React error boundary (prevents crash white screen)
    │   ├── DashboardHome.jsx / .css  ← Post-login default overview workbench
    │   ├── ProgressSummary.jsx       ← Seating completion and capacity usage progress
    │   ├── MetricRail.jsx / .css     ← Dashboard metric rail
    │   ├── PageHeader.jsx / .css     ← Shared tab page header component
    │   ├── GuestDashboard.jsx / .css ← Guest management, search/filter, quality summary
    │   ├── GuestTable.jsx            ← Party + seat-unit data table with edit entry
    │   ├── GuestQualityPanel.jsx     ← Split-table, capacity, unassigned, and import summary alerts
    │   ├── AddGuestModal.jsx / .css  ← Manual guest add modal
    │   ├── GroupManager.jsx / .css   ← Group creation, preferences, locking
    │   ├── GroupCard.jsx             ← Single group edit card
    │   ├── GroupMemberPicker.jsx     ← Group member selector
    │   ├── LockBadge.jsx / .css     ← Lock status badge
    │   ├── FloorPlan.jsx / .css     ← Free-drag canvas (largest, most complex component)
    │   ├── TableZone.jsx / .css     ← Table zone: seat droppables, status colors, party markers
    │   ├── GuestCard.jsx / .css     ← Draggable guest card
    │   ├── DragGuestToken.jsx / .css ← Drag overlay token
    │   ├── UnassignedPool.jsx / .css ← Unassigned guest sidebar
    │   ├── Toolbar.jsx / .css       ← Seating tab command bar (import/add/sync/export)
    │   ├── AutoSeatRulesModal.jsx / .css ← Auto-seat rules modal
    │   ├── AutoSeatPreview.jsx           ← Preview summary, suggested moves, blocked reasons
    │   ├── AutoSeatCanvasPreview.jsx     ← Auto-seat preview visualization on canvas
    │   ├── FloorDesignExportModal.jsx / .css ← Floor design export modal
    │   ├── ConfirmDialog.jsx / .css      ← Generic confirm dialog
    │   └── Toast.jsx / .css              ← Global toast notifications (success / error / warning)
    ├── hooks/
    │   ├── useSeatingState.js        ← Core state management; loads/repairs Firebase state via seatingIntegrity
    │   ├── usePersistedSeatingStore.js ← Persisted state access layer
    │   ├── useFirebase.js            ← save/load/subscribe + useFirebaseListener + useFirebaseStatus
    │   ├── useGoogleSheets.js        ← Fetch guests from Apps Script (field mapping + dedup logic)
    │   ├── useGuestImportFlow.js     ← Import flow control (fetch → reconcile → state commit)
    │   ├── useGuestDragAndDrop.js    ← Guest drag event handler (DnD context handler)
    │   ├── useFloorPlanSelection.js  ← FloorPlan table multi-select and lasso selection
    │   ├── useFloorPlanTableDrag.js  ← FloorPlan table drag positioning
    │   ├── useFloorPlanViewport.js   ← FloorPlan pan and zoom
    │   ├── useAutoSeatFlow.js        ← Auto-seat preview → apply flow hook
    │   ├── useLockedSeatMoves.js     ← Locked seat move confirmation hook
    │   ├── useExport.js              ← JSON / CSV-Excel / print-window PDF export hook
    │   ├── useToast.js               ← Toast state management hook
    │   └── useConfirmDialog.js       ← Confirm dialog state hook
    └── utils/
        ├── constants.js              ← MAX_SEATS, DEFAULT_TABLE_COUNT, AUTOSAVE_DEBOUNCE_MS
        ├── seatingStateCore.js       ← Core seating state operation functions
        ├── seatingHelpers.js         ← Seating-related helper functions
        ├── seatingIntegrity.js       ← Firebase state normalization, table removal release, invariant repair
        ├── partyRows.js              ← Headcount, party role, companion naming, partyRows normalization
        ├── importGuests.js           ← Import reconciliation, table creation, party seat-unit expansion
        ├── googleSheetsRows.js       ← Sheets row normalization + missing headcount diagnostics
        ├── googleSheetsPayload.js    ← Google Sheets sync payload; excludes headcount
        ├── googleSheetsSyncResponse.js ← Sheets sync response validation
        ├── guestDashboard.js         ← Guest tab selector + data quality rules
        ├── guestGroups.js            ← Group/lock normalization
        ├── autoSeatPlanner.js        ← Preview-first auto-seat pure planner
        ├── dndDrop.js                ← DnD drop event handling logic
        ├── dndOverlay.js             ← DnD drag overlay logic
        ├── manualSave.js             ← Manual save trigger
        ├── exportShared.js           ← Export shared formatting, group/lock summary, HTML escape
        ├── csvExportBuilder.js       ← CSV/Excel handoff row builder
        ├── jsonExportBuilder.js      ← Full AppState backup builder
        ├── printHTMLBuilder.js       ← Seating list PDF print HTML builder
        ├── printWindow.js            ← One-shot print-window guard
        ├── floorPrintHTMLBuilder.js  ← Floor plan PDF SVG print HTML builder
        ├── floorDesignLayoutModel.js ← Floor design layout model
        ├── floorDesignSvgBuilder.js  ← Floor design SVG builder
        ├── floorDesignPromptBuilder.js ← Floor design prompt text generator
        ├── floorDesignImageExport.js ← Floor design image export
        ├── weddingFloorPrintLayout.js   ← Wedding floor plan print layout
        ├── weddingFloorPrintRenderer.js ← Wedding floor plan print renderer
        ├── weddingFloorSeatAnnotations.js ← Wedding floor plan seat annotations
        └── weddingFloorTypography.js    ← Wedding floor plan typography
```

## Key Services & Dependencies

| Service | Purpose | Config Location |
|---------|---------|----------------|
| Google Apps Script | Read guest list from Google Sheets; write back manual guests | `.env` → `VITE_SHEETS_URL` |
| Firebase Realtime DB | Auto-persist seating arrangement state; real-time cross-device sync | `.env` → `VITE_FIREBASE_*` |
| GitHub Actions | Build Vite app and deploy to GitHub Pages on push to `main` | `.github/workflows/deploy.yml` |
| SheetJS (xlsx) | Generate CSV/Excel export files | npm dependency |
| State-driven print window | Generate seating-list and floor-plan PDF through browser print dialog | built-in browser API |

## Verification Scripts

`scripts/` contains Node.js static analysis scripts that verify code contracts without starting the dev server. All scripts are registered as npm scripts:

| Script | Command |
|--------|---------|
| Firebase state init | `npm run check:phase0-firebase` |
| Import party expansion | `npm run check:phase0-import-party` |
| State JSON structure | `npm run check:phase0-state-json` |
| Data integrity | `npm run check:phase1-data-integrity` |
| Google Sheets sync | `npm run check:phase2-google-sheets-sync` |
| Auto-seat groups | `npm run check:phase3-auto-seat-groups` |
| Export contract | `npm run check:phase4-export-contract` |
| Designer UX | `npm run check:phase4-designer-ux` |
| DnD refactor | `npm run check:phase5-dnd-refactor` |
| Manual save | `npm run check:manual-save` |
| Floor design layout | `npm run check:floor-design-layout` |
| Floor design export | `npm run check:floor-design-export` |
| Wedding floor PDF layout | `npm run check:floor-pdf-layout` |
| Wedding floor PDF renderer | `npm run check:floor-pdf-renderer` |
| QA general | `npm run check:qa` |
| RTDB security rules | `npm run rules:check` |

## Phase 1 Information Architecture

After login, `App.jsx` renders the app inside `AppShell` with `PlannerTabs`.

| Tab | Component | Current scope |
|-----|-----------|---------------|
| `總覽` | `DashboardHome` | Default entry workbench with source rows, actual seats, assigned/unassigned seats, table count, full-table count, Firebase status, last saved time, progress summary, and primary CTA buttons |
| `賓客` | `GuestDashboard` | Phase 2 guest management view with party/seat-unit table, search, category/status filters, table capacity strip, and data-quality alerts |
| `群組` | `GroupManager` | Phase 5 group management view with auto-generated party groups, manual groups, preferences, notes, lock toggles, and split/remove controls |
| `座位圖` | `Toolbar` + `UnassignedPool` + `FloorPlan` | Phase 3 seating workspace with statusbar, unassigned seat sidebar, canvas controls, mode chips, party/seat-unit visual markers, and original drag-and-drop seating flow; `DndContext` and `id="tables-area"` remain in `App.jsx` for compatibility |

Phase 1 does **not** introduce routing or new dependencies. It keeps `DndContext` in `App.jsx` and uses local `activeTab` state only.

## Phase 2 Guest Management Contract

`GuestDashboard` is a read/write management view layered on top of the same app state used by the seating canvas. It does not introduce a separate store, routing, Firebase schema, or table library.

Primary data flow:

```txt
state.partyRows + state.guests + state.tables
  → buildGuestDashboardModel()
  → GuestQualityPanel / GuestTable
  → existing addGuest / updateGuest / removeGuest / seat-map flow
```

Quality checks currently covered:

- Headcount invalid or not matching expanded seat units.
- Specified table not fully satisfied, including capacity-shortage symptoms.
- Same party split across multiple tables.
- Seat units still unassigned.
- Category set to `其他` or empty after normalization.
- Last import summary for skipped duplicate source rows and updated existing source rows.

`lastImportSummary` is local UI state in `App.jsx`; it is intentionally not written to Firebase. Long-lived import history can be added later only if the Firebase contract is explicitly expanded.

## Phase 3 Seating Canvas Contract

The `座位圖` tab is still the only place where the interactive seating canvas lives. Phase 3 is a UI/interaction cleanup only:

- `Toolbar` remains the seating-tab command surface for import, add guest/table, sync, and export.
- `seating-workspace__statusbar` in `App.jsx` provides canvas-specific instructions and quick metrics.
- `UnassignedPool` is the seating-tab sidebar and remains the droppable target for moving seat units back to unassigned.
- `FloorPlan` owns pan, zoom, grid snap, smart guides, table multi-select, table drag, and inline rename.
- `TableZone` owns per-seat droppable targets and the visible table states: empty, filled, full, nearly full, swap target, and party seat-unit markers.
- `GuestCard` remains the draggable card for unassigned seat units and exposes party badges when `partyId` exists.

Do not move `DndContext` or `id="tables-area"` without re-verifying guest drag/drop. Both PDF export flows are state-driven and no longer depend on a live canvas DOM ref.

## Phase 4 Export Contract

`useExport()` is only the browser-facing hook. Export data/HTML builders live in `src/utils/` so they can be verified without rendering React:

- JSON is a restore-grade AppState backup and must preserve `guests`, `tables`, `tablePositions`, `unassignedGuestIds`, `partyRows`, `guestGroups`, `seatingRules`, and `lockedAssignments`.
- CSV/Excel is a handoff format with one row per seat-unit and includes group name, group preference, and lock status.
- Seating list PDF uses `buildPrintHTML(state)` and may include concise group/lock context beside guests.
- Floor plan PDF uses `buildFloorPrintHTML(state)` and rebuilds table positions from `state.tablePositions`; it does not capture the live canvas.
- `printWindow.js` guards `window.print()` so load and fallback timers cannot trigger duplicate print dialogs.
- `html2canvas` and `jspdf` were removed from dependencies because no source code uses DOM screenshot PDF generation.

## Phase 4 Auto Seat Contract

Auto-seat is a preview-first flow; it must not modify seating state before the user clicks "Apply Preview".

Primary data flow:

```txt
state.guests + state.tables + state.partyRows + state.guestGroups + seatingRules
  → createAutoSeatPreview()
  → AutoSeatPreview summary / moves / blocked reasons
  → applyAutoSeatPlan(plan)
  → single state commit + debounced Firebase save
```

`seatingRules` defaults:

```js
{
  fillStrategy: 'balanced', // 'balanced' | 'category-first' | 'keep-existing'
  respectExistingAssignments: true,
  maxPerCategoryPerTable: {},
  preferFillIncompleteTables: true,
  keepGroupsTogether: true
}
```

Rules:

- Preview only arranges expanded seat-units; capacity is hard-limited to `MAX_SEATS = 10`.
- By default, respects existing assignments and only arranges unassigned, unlocked guests.
- `partyRows.guestIds` is only used to group companions; parties default to same-table placement. When capacity is insufficient, they are listed as blocked — never silently split.
- `guestGroups.preference === 'same-table'` manual groups also enter auto-seat grouping; other preferences serve as planning information.
- `guestGroups.preference === 'nearby'` causes unassigned members to preferentially reference tables where same-group members are already seated; spatial distance optimization is not yet implemented.
- `guestGroups.preference === 'separate'` prevents auto-seat from placing same-group members at the same table.
- `lockedAssignments` is the lock source; locked seat-units are not moved by auto-seat preview.
- Table "1桌" / "主桌" is the head table; it is excluded from auto-seat candidate tables by default. Existing manual assignments are preserved, but auto-seat will not fill unassigned guests into the head table.
- If a companion group already has members assigned to a table, auto-seat anchors unassigned companions to that table; if capacity is insufficient or it's the head table, they are listed as blocked — never silently moved to another table.
- `applyAutoSeatPlan()` checks the preview fingerprint; seating data changes require regenerating the preview.
- Canceling or closing `AutoSeatRulesModal` must leave state completely unchanged.

## Phase 5 Group and Lock Contract

`guestGroups` is group data persisted to Firebase; `lockedAssignments` is the actual lock map that affects auto-seat.

Primary data flow:

```txt
partyRows + guestGroups + lockedAssignments
  → normalizeGuestGroups()
  → GroupManager / GroupCard
  → lockedAssignments
  → createAutoSeatPreview()
```

Rules:

- Source rows with `headcount > 1` automatically create or update companion groups via `sourcePartyId` upon import.
- Manual groups can be created, renamed, have preferences changed, members removed, and disbanded — all persisted to Firebase.
- `preference = 'same-table'` groups are treated as same-table groupings in auto-seat preview; `nearby` serves as preference anchor; `separate` prevents auto-seat same-table placement.
- Seat-units with `lockedAssignments[guestId] === true` are not moved by auto-seat preview.
- When manually dragging or clicking to move a locked seat-unit, the app must prompt for confirmation; after confirmation, the user's manual override is still allowed.
- Deleting a guest must synchronously clear `guestGroups[].guestIds` and `lockedAssignments` references.

## Deployment

- **URL**: `https://jeremy24582372-code.github.io/wedding_seat/`
- **Trigger**: Push to `main` branch → GitHub Actions auto-builds & deploys
- **Secrets required** (Settings → Secrets → Actions):
  `VITE_SHEETS_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`,
  `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
  `VITE_FIREBASE_APP_ID`, `VITE_PASSWORD_HASH`
- **vite.config.js** must set `base: '/wedding_seat/'`, otherwise static assets on GitHub Pages subpath will 404
- **Apps Script deployment**: `apps-script-doPost.js` is a local backup; after changes, manually paste into the GAS editor and redeploy as Web App (update `.env` with new URL)

## Firebase Connection Status Badge

`useFirebaseStatus()` hook (`useFirebase.js`) subscribes to `.info/connected` path, returning:

- `'connected'` — WebSocket healthy, bottom-right shows green pulse badge
- `'disconnected'` — Firebase configured but network down, red static badge
- `'unconfigured'` — `db === null` (secrets not set), gray "local mode" badge

## Firebase Init Guard (Important)

`firebase.js` uses a defensive init pattern that **must not be removed**:

```js
// db may be null — all upstream hooks must guard: if (!db) return
let db = null;
if (firebaseConfig.databaseURL) {
  const app = initializeApp(firebaseConfig);
  db = getDatabase(app);
}
export { db };
```

`useSeatingState.js` must immediately set `fbReady = true` when `db === null`, otherwise the app is stuck on the loading spinner forever.

## Conventions

- **Language**: All UI text in Traditional Chinese (繁體中文)
- **Code comments**: English
- **Component style**: One component per file, co-located CSS (`ComponentName.css`)
- **State management**: React hooks (`useState`/`useReducer`) — no Redux needed
- **Naming**: Components PascalCase, hooks `useCamelCase`, utils `camelCase`
- **CSS**: Design tokens defined in `design-tokens.css`, used via `--var-name` custom properties; hardcoded color values are not allowed
- **Git**: Conventional commits (`feat:`, `fix:`, `chore:`)

## Category Color System

| Category | Token Name | Intended Use |
|----------|-----------|-------------|
| 新郎親友 | `--color-cat-groom` | Guest cards from groom's side |
| 新娘親友 | `--color-cat-bride` | Guest cards from bride's side |
| 共同朋友 | `--color-cat-mutual` | Mutual friends |
| 同事 | `--color-cat-colleague` | Work colleagues |
| 其他 | `--color-cat-other` | Uncategorized |

> Colors defined in `design-tokens.css`. Legacy `男方親友` / `女方親友` source values are normalized to `新郎親友` / `新娘親友` in `constants.js`. Must pass WCAG AA contrast and be distinguishable under protanopia/deuteranopia simulation.
