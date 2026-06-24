# Remove Stage From Canvas And Export - 2026-06-24

## Scope

- Remove the visible stage marker from the interactive seating canvas.
- Remove stage/ribbon output from official SVG/PDF floor exports and the legacy floor print HTML.
- Remove legacy `stage` venue-object creation and filter old persisted stage venue elements on state normalization.
- Update focused smoke checks so the stage cannot return through canvas, export, or prompt paths.

## Checklist

- [x] Locate all canvas/export/prompt stage render paths.
- [x] Remove canvas and state stage sources.
- [x] Remove export and prompt stage sources.
- [ ] Update contract checks.
- [ ] Run verification commands.

## Review

Pending implementation and QA.
