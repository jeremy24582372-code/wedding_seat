# Floor Export Objects And Table Shapes Task - 2026-06-24

## Role

@designer

## Goal

Fix formal floor-design exports so PDF/PNG/SVG include canvas venue objects and render tables according to their table type.

## Scope

- Add venue elements from `state.venueElements` to the shared floor-design layout model and SVG renderer.
- Keep venue element print positions based on the original canvas transform only; `aligned-grid` spacing may move tables but must not move venue elements.
- Render exported table surfaces and seat positions from the shared table geometry for `round`, `long`, `square`, `oval`, `head`, and `custom`.
- Preserve current desktop-only Local-first scope and wedding floor export visual language.
- Do not add dependencies, deployment changes, mobile/tablet scope, Firebase public persistence, or Google Sheets write-back.

## Verification Plan

- `node scripts/check-floor-design-layout.mjs`
- `node scripts/check-floor-design-export.mjs`
- `node scripts/check-wedding-floor-print-renderer.mjs`
- `node scripts/check-table-geometry.mjs`
- `node scripts/check-phase4-export-contract.mjs`
- `node scripts/check-phase4-designer-ux.mjs`
- `npm run lint`
- `npm run check:qa`
- `git diff --check`

## Review

- Implemented shared floor-design layout support for `state.venueElements`, including fixed source-canvas based `printBox` coordinates that do not move when `aligned-grid` export spacing changes.
- Exported table rendering now uses the existing table geometry model, so `round`, `long`, `square`, `oval`, `head`, and `custom` tables produce matching SVG shapes and seat-dot positions.
- Wired formal exports through normalized workspace floor-design export settings, including layout mode, horizontal/vertical gap, name font scale, occupancy visibility, and canvas dimensions.
- Added regression coverage for venue-object anchoring, SVG/PDF venue rendering, SVG/PDF table type rendering, layout signature updates, and the adjusted table class contract.

Verification completed:

- `npm run check:floor-design-layout`: passed
- `npm run check:floor-design-export`: passed
- `npm run check:floor-pdf-renderer`: passed
- `npm run check:phase4-export-contract`: passed
- `npm run check:phase4-designer-ux`: passed
- `npm run check:floor-pdf-layout`: passed
- `npm run lint`: passed
- `npm run check:qa`: passed, including production build; Vite still reports the existing large chunk warning.
