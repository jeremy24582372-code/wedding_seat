# Venue Object Empty Title Task 2026-07-01

## Scope

- Role: `.agents/agents.md` `@engineer`.
- Target: seating canvas venue objects only, not table labels.
- Goal: allow users to manually clear all title text from venue objects without the app restoring the previous label or fallback copy.

## Implementation Checklist

- [x] Preserve explicit empty `venueElements[].label` values in state normalization.
- [x] Save an empty string when the FloorPlan venue title editor is submitted blank.
- [x] Keep a non-text clickable edit affordance for empty-label venue objects on the canvas.
- [x] Preserve empty venue labels through floor-design layout model and SVG/PDF renderer output.
- [x] Update focused future-check fixtures for state normalization, layout model, SVG export, and PDF renderer contracts.

## Review Notes

- Existing objects without a `label` field still receive the legacy fallback label.
- Manually cleared labels remain `''` through state, duplication, backup/restore normalization, and formal export model construction.
- Formal SVG/PDF output keeps the venue object shape and metadata but omits visible venue label text when the label is empty.
- Verification commands were intentionally not run because the user requested no verification.