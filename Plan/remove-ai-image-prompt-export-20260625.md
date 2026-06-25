# Remove AI Image Prompt Export

## Scope

Remove the AI image prompt export from the Wedding Seating Helper export surface.

## Checklist

- [x] Identify UI, hook, builder, documentation, and smoke-test references.
- [x] Remove the export entry points from Dashboard, Toolbar, App wiring, and `useExport()`.
- [x] Delete the prompt builder utility and convert tests into no-residue guards.
- [x] Run focused export/UX checks and lint.
- [x] Stop broad verification after user explicitly requested no further verification.
- [x] Record review evidence.

## Review

Removed the AI prompt export from the current product path:

- `Toolbar` export menu no longer exposes `AI 生圖提示詞`.
- `DashboardHome` quick actions no longer expose the prompt action.
- `App.jsx` no longer wires `exportFloorDesignPrompt`.
- `useExport()` no longer imports/builds/copies prompt text.
- `src/utils/floorDesignPromptBuilder.js` was removed.
- `README.md` and `.agents/context.md` now describe current exports as CSV/PDF/PNG/SVG without prompt export.

Focused checks completed before the user stopped further verification:

- `npm run check:phase4-designer-ux` passed.
- `npm run check:phase4-export-contract` passed.
- `npm run check:floor-design-export` passed.
- `npm run lint` passed after resolving an existing `TableZone.jsx` React hooks lint blocker.

Skipped by user request:

- `npm run build` final rerun after sandbox `spawn EPERM`.
- `npm run check:qa` final rerun after timeout.
- Browser runtime verification.