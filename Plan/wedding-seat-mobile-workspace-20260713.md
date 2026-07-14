# Wedding Seating Mobile Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans task-by-task. Track this checklist together with `.superpowers/sdd/progress.md`.

**Goal:** Provide a complete touch-first mobile editing workspace at widths up to 760px while preserving the existing desktop editor, local-first data model, and export contracts.

**Architecture:** Keep `App` as the owner of seating state and existing mutation handlers. Render exactly one `Toolbar`, one `UnassignedPool`, and one `FloorPlan`; at widths up to 760px, CSS and accessible wrappers present the toolbar/pool/inspector as mobile sheets around the full-height canvas. Bridge `FloorPlan` selection to a focused mobile inspector, and add pointer-based pan/pinch behavior without changing persisted schemas.

**Tech Stack:** React 19, Vite 8, vanilla CSS tokens, Pointer Events, dnd-kit, Node contract checks.

## Global Constraints

- All user-facing copy is Traditional Chinese.
- Do not change persistence, portable snapshot, event, seating, or export schemas.
- Do not add npm dependencies or public network requirements.
- Desktop behavior above 760px remains compatible.
- Mobile interactive targets are at least 44×44px with at least 8px spacing where adjacent.
- Mobile layout accounts for `env(safe-area-inset-bottom)` and uses `100dvh`.
- Add `viewport-fit=cover`; mobile sheet inputs use at least 16px text to avoid iOS focus zoom.
- At every viewport there is only one `Toolbar`, one `UnassignedPool`, and one `FloorPlan` instance.
- One-finger empty-canvas movement pans; two-finger movement pinches; selected object handles retain editing behavior.
- Guest touch drag uses long-press activation and batch assignment remains a non-drag fallback.

## User-facing Mobile Operation Contract

- At widths up to 760px, the bottom navigation switches between the full-height canvas and the Guests, Objects, or More sheet; widths from 761px retain the desktop workspace.
- Empty-canvas one-finger movement pans and two-finger movement zooms. Object manipulation is selection-first so an initial touch selects without unexpectedly moving or resizing the object.
- The Guests sheet remains vertically scrollable. A dedicated grip starts drag-and-drop after a 250ms hold, while batch assignment remains available without dragging.
- The Objects sheet edits the selected table or venue element through the existing state mutation paths. The More sheet exposes the existing import, backup, restore, undo/redo, and export tools.
- Mobile and desktop modes reuse the same `Toolbar`, `UnassignedPool`, and `FloorPlan` instances and therefore preserve the same Local-first persistence and export contracts.

---

### Task 1: Mobile Workspace Shell

**Files:**
- Create: `src/components/MobileWorkspace.jsx`
- Create: `src/components/MobileWorkspace.css`
- Modify: `src/App.jsx`
- Modify: `src/App.css`
- Create: `scripts/check-mobile-workspace.mjs`
- Modify: `package.json`

**Interfaces:**
- `MobileWorkspace({ activePanel, onPanelChange, unassignedCount, selectionLabel })` renders navigation and sheet backdrop only.
- Existing toolbar/sidebar/inspector wrappers receive the active panel state and become the corresponding modal sheet at widths up to 760px; they are not duplicated. Active sheets use `role="dialog"`, `aria-modal="true"`, a labelled title, close button, Escape close, and focus return.
- Panels are `canvas`, `guests`, `objects`, and `more`; selecting the active panel returns to `canvas`.

- [x] Add a failing `check:mobile-workspace` contract covering the four navigation labels, dialog semantics, single-instance rule, viewport-fit, safe-area CSS, 16px sheet inputs, 44px targets, and App reuse of `UnassignedPool`/`Toolbar`.
- [x] Run it and confirm the missing-component assertions fail.
- [x] Implement the mobile bottom navigation and one accessible bottom sheet at a time without duplicating business handlers.
- [x] Re-run the focused contract, lint, and desktop UX gate.

### Task 2: Mobile Selection Inspector

**Files:**
- Create: `src/components/MobileObjectInspector.jsx`
- Create: `src/components/MobileObjectInspector.css`
- Modify: `src/components/FloorPlan.jsx`
- Modify: `src/App.jsx`
- Modify: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- `FloorPlan` emits `onSelectionChange({ tableIds, venueElementIds })` whenever selection changes.
- Inspector consumes the selected table or venue element and existing callbacks for rename, position, settings, duplicate, remove, lock, and layer order.
- Table fields: label, X, Y, supported type/capacity settings, and rotation when applicable.
- Venue fields: label, X, Y, width, height, rotation, label font size, lock, duplicate, delete, and layer order.

- [x] Extend the contract with failing assertions for the selection callback and labeled numeric inputs.
- [x] Run it and confirm failure for the missing inspector bridge.
- [x] Implement controlled fields using existing normalization/mutation paths and explicit destructive confirmation paths.
- [x] Re-run the focused contract, relevant canvas checks, and lint.

### Task 3: Touch Canvas and Guest Gestures

**Files:**
- Create: `src/hooks/useFloorPlanTouchGestures.js`
- Modify: `src/hooks/useFloorPlanViewport.js`
- Modify: `src/components/FloorPlan.jsx`
- Modify: `src/components/FloorPlan.css`
- Modify: `src/hooks/useGuestDragAndDrop.js`
- Modify: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Touch gesture hook receives `viewportRef`, current zoom, and `onZoomChange`.
- It exposes viewport pointer handlers plus `isTouchGestureActive`; mouse handlers continue using marquee selection.
- Pinch zoom clamps to the existing 0.3–2 range and preserves the content point under the gesture midpoint.
- dnd-kit uses separate mouse and touch sensors; touch activates after a 250ms hold with 8px tolerance, with listeners limited to a dedicated drag grip so the card remains vertically scrollable.

- [x] Add failing contract assertions for touch sensor delay/tolerance, touch-action/overscroll, and touch handler wiring.
- [x] Run it and confirm the gesture contract fails.
- [x] Implement pan/pinch and prevent selection marquee from consuming touch pointers.
- [x] Re-run focused DnD, mobile workspace, canvas, lint, and build checks.

### Task 4: Responsive and Runtime Verification

**Files:**
- Modify only the components/styles needed to fix verified defects.
- Append evidence to this artifact and `.superpowers/sdd/progress.md`.

- [x] Run `npm run check:mobile-workspace`, `npm run check:phase5-desktop-ux`, canvas/DnD focused gates, `npm run lint`, `npm run build`, and `npm run check:qa`.
- [x] Verify desktop behavior at 1440px; mobile behavior at 375×667, 390×844, 430×932, and 760px wide; and the non-mobile boundary at 761px plus 768×1024.
- [x] Verify navigation, guests batch assignment, table/venue inspection, pan/pinch, undo/redo, import/export access, keyboard focus, virtual keyboard, and no unintended page overflow.
- [x] Record a fidelity ledger comparing the pre-change desktop surface and final desktop/mobile screenshots at five or more concrete points.
- [x] Complete broad code review and resolve all Critical/Important findings.

## Review Evidence

- Task 1: RED observed on missing MobileWorkspace; focused contract, scoped lint, desktop UX, DnD, and build passed. Independent re-review: spec PASS, quality APPROVED, no Critical/Important findings.
- Task 2: RED observed on missing inspector, followed by locked-state/stale-selection/clamp regression RED. Focused contract, scoped lint, layer, undo/redo, designer UX, and build passed. Independent re-review: spec PASS, quality APPROVED.
- Task 3: RED observed for gesture math/lifecycle, selection-first controls, cancel restoration, keyboard DnD, and pointer-safe collision fallback. Direct geometry/keyboard/collision tests, mobile workspace, DnD, canvas, scoped lint, full lint, and build passed.
- Final broad review: APPROVED with no Critical/Important findings after verifying that locked table/venue wrappers remain object gesture targets and that mobile canvas, guest, and unassigned controls meet the 44×44px touch-target contract.
- Runtime matrix: Browser QA passed at 375×667, 390×844, 430×932, 760×900, 761×900, 768×1024, and 1440×900. Mobile navigation is flush with the viewport bottom, desktop hides it from 761px, page overflow remains 0×0, and each viewport keeps exactly one export control, unassigned pool, and floor plan.
- Accessibility/runtime: Guests, Objects, and More expose one modal dialog at a time; focus moves to Close, Escape closes, and focus returns to the invoking bottom-navigation button. Inspector and toolbar controls measured at least 44px with 16px inputs. Multi-touch itself is covered by pure gesture geometry/lifecycle contracts because the in-app Browser surface does not synthesize simultaneous touch pointers.
- Aggregate QA: the new mobile gate, lint, and production build pass inside `check:qa`. The aggregate remains red only on known pre-existing release-artifact/floor-export contract drift (missing `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md`, stale floorDesignExport defaults in three snapshot gates, and stale floor-design header assertions); the project KB already records this separate baseline blocker.

### Fidelity Ledger

1. Desktop 1440px retains the original top planner tabs, horizontal toolbar, left unassigned pool, right canvas controls, table geometry, typography, and warm neutral palette.
2. Mobile 390px keeps the same canonical FloorPlan rendering and table cards; only surrounding chrome is compacted into a full-height canvas plus bottom navigation.
3. Toolbar, UnassignedPool, and FloorPlan are relocated rather than duplicated; runtime ID checks stay 1/1/1 across all tested breakpoints.
4. The desktop left guest pool becomes the Guests sheet, while the desktop toolbar becomes More; both retain their existing import, batch, add, undo/redo, and export actions.
5. A mobile-only Objects sheet exposes the selected table/venue fields without changing the desktop in-canvas editing controls or persisted schema.
6. The accepted desktop canvas control stack remains on the right in mobile, while safe-area-aware bottom navigation and 44px targets provide the touch affordances absent from the desktop reference.
7. Visual comparison used `wedding-seat-desktop-1440.png` and `wedding-seat-mobile-final-390.png`; both show the same 1桌/6桌 geometry, accent color, grid, labels, and canvas hierarchy. The final mobile control stack uses 44px targets and scrolls within the canvas height instead of growing the page.
