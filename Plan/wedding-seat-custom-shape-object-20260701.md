# Wedding Seat Custom Shape Object 2026-07-01

## Scope

- Role: `.agents/agents.md` `@designer`.
- Target: desktop seating canvas venue objects and formal floor-design exports.
- Goal: add a venue object named `自訂形` with editable polygon points while preserving drag, resize, rotate, label edit/clear, duplicate, delete, layer-order, and export flows.

## Implementation Checklist

- [x] Add `custom-shape` to the Toolbar `新增物件` source list as `自訂形`.
- [x] Add default `custom-shape` venue object dimensions, label, and six-point polygon fallback.
- [x] Add editable `customShape.points` for venue objects using percentage coordinates, with normalization for imported/restored state.
- [x] Add canvas shape editing: drag the whole polygon within the object pane, drag points, double-click shape to insert a point, Delete/Backspace to remove the selected point, and a `編輯形狀` / `完成形狀` control.
- [x] Keep the rectangular hitbox, resize handles, rotate handle, title editor, and action controls outside the polygon clip.
- [x] Render edited polygon points in formal SVG/PDF/PNG export through the shared floor-design SVG builder.
- [x] Preserve existing manually cleared venue titles and their export behavior.
- [x] Update focused smoke gates for designer UX, layer order, layout model, SVG export, and PDF renderer.

## Review Notes

- Requirement changed during implementation: `自訂形` must be user-adjustable, so this task now intentionally extends the venue object schema with `customShape.points`.
- Second requirement correction: edited polygons must also be movable inside their object pane, not only adjustable point-by-point.
- Follow-up correction: Canvas SVG now uses `preserveAspectRatio="none"` so the edit coordinate plane matches the rectangular object box and formal exports.
- `customShape.points` use 0-100 percentage coordinates so resizing the venue object preserves the edited shape proportions; whole-shape moves are clamped to that same 0-100 pane.
- Formal exports keep `data-venue-type="custom-shape"`, source/print boxes, rotation, label font metadata, blank-title behavior, and edited polygon geometry.
- Browser/dev-server QA was stopped after user correction because previous local-server verification flows have run too long. Current verification used short focused Node gates plus lint/build only.
- Full `npm run check:qa` was not rerun after this correction because it was already known to be blocked by the unrelated missing artifact `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` during Phase 10.
- Ports 5173 and 5174 were checked after interruption and are closed.

## Verification

- [x] `npm run check:phase4-designer-ux`
- [x] `npm run check:canvas-layer-order`
- [x] `npm run check:floor-design-layout`
- [x] `npm run check:floor-design-export`
- [x] `npm run check:floor-pdf-renderer`
- [x] `npm run lint`
- [x] `npm run build` (escalated due known Vite/Rolldown sandbox `spawn EPERM`)
