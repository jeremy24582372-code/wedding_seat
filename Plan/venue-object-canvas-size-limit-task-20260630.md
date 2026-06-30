# Venue Object Canvas Size Limit Task — 2026-06-30

## Role
- `@designer` from `.agents/agents.md`
- Scope: desktop seating canvas venue-object resize behavior only.

## Problem
- Venue object resize was capped by legacy fixed limits: `1200` width and `800` height.
- State updates also normalized edited/duplicated venue objects back to those fixed limits.
- Expected behavior: object width can grow up to the current canvas width, height can grow up to the current canvas height, and final object bounds remain inside the canvas.

## Implementation Checklist
- [x] Add shared venue object min/max size constants.
- [x] Update seating state venue object normalization to preserve sizes above the old cap while protecting the global canvas maximum.
- [x] Update canvas resize interaction to use current canvas dimensions and clamp final `x/y/width/height` together.
- [x] Add focused smoke coverage for state normalization and static UI resize contracts.
- [x] Add floor-design export fixture coverage for a venue object wider than the old `1200` cap.

## Verification
- Passed: `npm run check:canvas-layer-order`
- Passed: `npm run check:phase4-designer-ux`
- Passed: `npm run check:floor-design-layout`
- Passed: `npm run check:floor-design-export`
- Passed: `npm run lint`
- Passed: `git diff --check` with LF-to-CRLF warnings only.
- Partial: `npm run check:qa` passed all smoke checks, lint, and production build, then failed on a pre-existing missing public QA artifact: `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md`.

## Review Notes
- No public API or portable snapshot schema change.
- Existing larger venue objects are not silently shrunk just because the canvas is smaller; user resize/edit commits clamp against the active canvas.