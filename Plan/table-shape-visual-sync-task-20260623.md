# Table Shape Visual Sync Task - 2026-06-23

## Scope

- Fix the seating canvas so table type changes visually update the table shape and seat layout.
- Keep the existing table data contract, desktop-only scope, and official floor-design export language.
- Do not use subagents.

## Checklist

- [x] Add shared table geometry utility.
- [x] Update `TableZone` to render geometry-driven surfaces and seats.
- [x] Update auto-seat canvas preview to use the same geometry.
- [x] Add focused smoke coverage.
- [x] Run requested verification gates.

## Review

- Implemented shared geometry in `src/utils/tableGeometry.js` and wired both the live seating canvas and auto-seat preview to it.
- Added `scripts/check-table-geometry.mjs` and included it in `scripts/check-qa.mjs`.
- Verification passed: `node scripts/check-table-geometry.mjs`, `npm run check:phase4-designer-ux`, `npm run check:phase5-dnd-refactor`, `npm run lint`, and `npm run check:qa`.
- Local dev URL verified: http://127.0.0.1:5173/.
