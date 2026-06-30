# Venue Object Title Font Size Task 2026-06-30

## Role

@designer

## Goal

Increase the venue object title font-size control so object labels can be slightly larger than the wedding floor chart title while keeping the default label size unchanged.

## Scope

- Raise the shared venue object title max from 28px to 36px.
- Keep the existing FloorPlan editor controls wired to shared min/max constants.
- Preserve state normalization and formal floor-design export behavior.

## Verification Plan

- `npm run check:canvas-layer-order`
- `npm run check:floor-design-layout`
- `npm run check:floor-design-export`
- `npm run check:floor-pdf-renderer`
- `npm run check:phase4-designer-ux`
- `npm run lint`

## Review

Completed.

- Raised `MAX_VENUE_LABEL_FONT_SIZE` from 28px to 36px.
- Verified the max is greater than the wedding floor chart title reference (`26.4pt = 35.2px`).
- Confirmed state normalization clamps oversized object labels to the shared max.
- Confirmed floor-design layout, SVG export, and PDF renderer carry the source `labelFontSize` while deriving print font size from canvas-to-print scale.

Verification passed:

- `npm run check:canvas-layer-order`
- `npm run check:floor-design-layout`
- `npm run check:floor-design-export`
- `npm run check:floor-pdf-renderer`
- `npm run check:phase4-designer-ux`
- `npm run lint`
- `npm run build` outside sandbox after the known Vite/Rolldown `spawn EPERM`; build passed with only the existing chunk-size warning.
- `git diff --check` returned only existing LF/CRLF conversion warnings.