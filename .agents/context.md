# Wedding Seating Helper — Project Context

> Responsive Local-first React/Vite app for Jeremy and Yuri's wedding planning. It imports guest rows, manages multiple seating activities, supports complete desktop and touch-first mobile seating workflows, and exports restore-grade backups plus handoff/print assets.

## Current Status

- Canonical public URL: `https://wedding-seat.pages.dev/`.
- Active repo/branch: `jeremy24582372-code/wedding_seat`, branch `localstorage`.
- Latest locally observed release commit: `76144a8 v1.3.0 大改版`.
- Public MVP is Local-first: IndexedDB is the primary persistence layer; legacy Firebase sync code has been archived to the `legacy-firebase-archive` branch and removed from the public `localstorage` branch.
- `README.md`, `.github/workflows/deploy.yml`, and Cloudflare Pages project env now follow the public Local-first runtime: no Firebase/password build variables are injected.
- The responsive editor uses the touch-first mobile workspace at widths up to 760px and preserves the existing desktop workspace above 760px.

## Core Architecture Rules

1. **Local-first persistence**: public runtime stores data in browser IndexedDB through `usePersistedSeatingStore()` and `src/utils/indexedDbPersistence.js`.
2. **No login gate**: `src/main.jsx` renders `App` inside `ErrorBoundary`; the old `PasswordGate` flow is removed.
3. **Multi-activity model**: IndexedDB stores `events`, `eventSnapshots`, and `settings`; `current-event-id` selects the active activity.
4. **Google Sheets import-only**: users can paste spreadsheet rows or provide an Apps Script Web App URL in `ImportGuestsModal`; public UI must not offer Google Sheets write-back.
5. **Legacy Firebase boundary**: Legacy Firebase and Google Sheets write-back files (`src/firebase.js`, `src/hooks/useFirebase.js`, `src/utils/legacyFirebasePersistence.js`, `src/utils/manualSave.js`, `src/utils/googleSheetsPayload.js`, `src/utils/googleSheetsSyncResponse.js`, `database.rules.json`, `.firebaserc`, `firebase.json`) are archived in the read-only `legacy-firebase-archive` branch and removed from the public branch. They must never be reintroduced into the public runtime or `package.json`.
6. **10-seat hard limit**: every table has exactly 10 seats. State repair must preserve unique guest location across `tables[].guestIds`, `guests[].tableId`, and `unassignedGuestIds`.
7. **Responsive editor support**: widths up to 760px use the touch-first mobile workspace; widths above 760px use the desktop workspace. Release verification covers both sides of the breakpoint.
8. **Traditional Chinese UI**: all user-facing app copy is Traditional Chinese.
9. **Environment safety**: `.env` is local/user-owned and must not be committed. Legacy `VITE_PASSWORD_HASH` may exist locally but is unused by the current app.
10. **Donate isolation**: `functions/api/donate/*` is a Cloudflare Pages Functions spike for ECPay checkout creation and notification verification. It must remain server-side only and must not read IndexedDB, app state, guest lists, tables, or seating models.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React 19 + JavaScript/JSX |
| Build | Vite 8, `@vitejs/plugin-react` |
| Drag and drop | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Persistence | IndexedDB adapter (legacy Firebase archived in `legacy-firebase-archive`) |
| Import/export | Google Apps Script import, manual paste grid, SheetJS, JSON backup, browser print/SVG/PNG |
| Styling | Vanilla CSS with custom properties in `src/design-tokens.css` |
| Responsive workspace | Mobile bottom navigation and accessible sheets at widths up to 760px; desktop editor above 760px |
| Deployment | Cloudflare Pages production; GitHub Pages workflow remains legacy/compatibility |
| Server-side spike | Cloudflare Pages Functions donate API; ECPay merchant secrets must be Cloudflare secrets only |

## Data Contracts

`AppState` must remain restore-grade and include:

```js
{
  guests,
  tables,
  tablePositions,
  unassignedGuestIds,
  partyRows,
  guestGroups,
  seatingRules,
  lockedAssignments,
  lastSaved
}
```

`EventRecord` wraps one seating activity:

```js
{
  id,
  schemaVersion,
  name,
  eventType,
  eventDate,
  venueName,
  defaultTableSize,
  createdAt,
  updatedAt,
  lastExportedAt
}
```

Portable snapshots are defined in `src/utils/portableSnapshot.js`:

- `kind`: `wedding-seating-portable-snapshot`
- `version`: `2`
- `schemaVersion`: `2`
- includes `activity`, `appState`, `workspaceSettings`, and local floor-design label overrides
- import supports creating a new activity or overwriting the current activity after confirmation

## Import Rules

- Expected source columns: `姓名 / 關係分類 / 桌次 / 人數`.
- `人數` is capacity data: it expands one source row into seat-unit guests through `partyRows`.
- Duplicate source names within one import batch are skipped; re-importing an existing source name updates the existing party instead of creating duplicate guests.
- Apps Script URLs are user-entered in `ImportGuestsModal`; users may cache their own URL in that browser localStorage under `wedding-seating.googleSheetsUrl`. Public builds must not inject a shared `VITE_SHEETS_URL`.
- `Google Sheets write-back` and `sync success` product flows are public-version blockers.

## Seating And Export Rules

- `seatingIntegrity.js` normalizes loaded state, removes duplicate seat references, repairs stale table IDs, and protects the 10-seat limit.
- `autoSeatPlanner.js` is preview-first. Closing/canceling the modal must not mutate state; applying a preview must re-check its fingerprint.
- The head table (`1桌` / `主桌`) is excluded from auto-seat candidate placement by default.
- JSON/portable backup is the restore format. CSV/Excel is a handoff format. PDF/SVG/PNG exports are derived from state, not from screenshotting the live canvas.
- Floor design exports embed `public/floor-design-background/OUTPUT.png` directly via the shared floor-design layout/export utilities (the unused `public/floor-design-corners/` assets have been removed).

## Project Structure

```txt
.agents/
  agents.md                 role definitions only
  context.md                authoritative agent project context
  qa_scratch/               QA batch findings and release artifacts
Plan/                       roadmap, phase artifacts, task notes
src/
  main.jsx                  React entry; no password gate
  App.jsx                   top-level state wiring, DnD context, modals, tabs
  components/               UI components and co-located CSS
  hooks/                    app state, import, export, DnD, settings hooks
  utils/                    pure state, persistence, import/export, layout utilities
scripts/                    Node verification gates registered in package.json
public/                     static assets, icons, fonts, floor-design background image
vite.config.js              base path from `VITE_BASE_PATH` or `/wedding_seat/`
```

## Deployment

- Cloudflare Pages project: `wedding-seat`.
- Production branch: `localstorage`.
- Build command: `npm run build`.
- Output directory: `dist`.
- Production base path: set `VITE_BASE_PATH=/`.
- Production/preview public env keys: `VITE_BASE_PATH`, `PUBLIC_BASE_URL`, `ECPAY_STAGE`. Do not set `VITE_SHEETS_URL` for public builds.
- Production/preview public env must not include `VITE_FIREBASE_*` or `VITE_PASSWORD_HASH`.
- `vite.config.js` defaults to `/wedding_seat/` for GitHub Pages compatibility when `VITE_BASE_PATH` is absent.
- Before release claims, verify the target URL and root asset paths under the actual deployment.

## Verification Commands

Use focused gates for narrow work and `npm run check:qa` for broad release confidence.

| Purpose | Command |
| --- | --- |
| Lint | `npm run lint` |
| Production build | `npm run build` |
| Aggregate QA | `npm run check:qa` |
| Local persistence | `npm run check:phase1-local-persistence` |
| Entry UX | `npm run check:phase2-entry-ux` |
| Multi-activity events | `npm run check:phase3-events` |
| Activity backup | `npm run check:phase4-activity-backup` |
| Desktop UX | `npm run check:phase5-desktop-ux` |
| Mobile workspace | `npm run check:mobile-workspace` |
| Conflicts | `npm run check:phase6-conflicts` |
| Portable snapshot | `npm run check:portable-snapshot` |
| Floor design | `npm run check:floor-design-layout`, `npm run check:floor-design-export` |

Known Windows/Codex behavior: Vite/Rolldown or npm cache may hit sandbox `spawn EPERM`; rerun the same important build/check command with approved escalation when that exact sandbox pattern appears.

## Conventions

- UI copy: Traditional Chinese.
- Code comments: English, only when useful.
- Components: PascalCase with co-located CSS.
- Hooks: `useCamelCase`.
- Utilities: `camelCase`, preferably pure and script-testable.
- CSS: use design tokens from `src/design-tokens.css`; avoid one-off hardcoded colors.
- Git: preserve unrelated user changes. Do not touch `.env` unless explicitly requested.
