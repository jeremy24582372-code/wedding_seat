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


## 2026-06-25 Review Update

Additional export defects fixed:

- Resized venue objects now keep their adjusted source `width`/`height` in PDF/PNG/SVG exports instead of disappearing or falling back to default dimensions.
- Venue object label font size now flows from the canvas state into the shared layout model and SVG renderer, then scales into print units for PDF/PNG/SVG.
- Custom table exports now receive the edited `customShape` from the table record, and the layout signature includes the normalized custom polygon signature.
- Table rotation now flows through the layout model into table geometry and SVG shape transforms for rotated rectangular/oval table surfaces.
- Hardened `check-custom-table-shape.mjs` so the cap test uses finite candidate points and cannot hang forever when a generated point is rejected by geometry normalization.

Verification completed after the update:

- `node --check src/utils/floorDesignLayoutModel.js`: passed
- `node --check src/utils/floorDesignSvgBuilder.js`: passed
- `node --check scripts/check-floor-design-layout.mjs`: passed
- `node --check scripts/check-floor-design-export.mjs`: passed
- `node --check scripts/check-wedding-floor-print-renderer.mjs`: passed
- `npm run check:floor-design-layout`: passed
- `npm run check:floor-design-export`: passed
- `npm run check:floor-pdf-renderer`: passed
- `npm run check:phase4-export-contract`: passed
- `npm run check:phase4-designer-ux`: passed
- `node scripts/check-custom-table-shape.mjs`: passed
- `npm run lint`: passed
- `npm run check:qa`: passed with the existing Vite large chunk warning only
- `git diff --check`: passed; Git reported only LF-to-CRLF normalization warnings