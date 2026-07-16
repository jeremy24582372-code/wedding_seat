# Mobile Export Dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking. Do not dispatch subagents for this task.

**Goal:** Replace the overflowing mobile export dropdown with an accessible modal chooser while preserving the desktop dropdown and every existing export callback.

**Architecture:** `App` owns mobile-dialog visibility and renders the dialog beside the existing root modals, outside the transformed mobile sheet. `Toolbar` routes the same export trigger to the modal at widths up to 760px and to its existing dropdown above 760px. A focused Node source gate locks the responsive, focus, onboarding, and touch contracts before production code changes.

**Tech Stack:** React 19, JavaScript/JSX, Vanilla CSS design tokens, Node assertion gate.

## Global Constraints

- Widths up to 760px use the modal chooser; 761px and above keep the desktop dropdown.
- Keep exactly one `Toolbar`; do not duplicate export state or callbacks.
- Keep all user-facing copy in Traditional Chinese.
- Keep every touch target at least 44×44px with at least 8px spacing.
- Preserve Visual Viewport positioning, focus return, Escape handling, onboarding IDs, and all export/data contracts.
- Do not add dependencies or change IndexedDB, seating, backup, or export formats.

---

### Task 1: Lock the mobile export-dialog contract with a failing gate

**Files:**
- Modify: `scripts/check-mobile-workspace.mjs`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: source text from `App.jsx`, `Toolbar.jsx`, `ExportOptionsDialog.jsx`, and `ExportOptionsDialog.css`.
- Produces: exact assertions for root rendering, mobile routing, dialog semantics, focus scope, seven actions, onboarding targets, touch sizing, and horizontal-overflow protection.

- [x] **Step 1: Add source reads and failing assertions**

```js
const toolbarSource = read('src/components/Toolbar.jsx');
const exportDialogSource = read('src/components/ExportOptionsDialog.jsx');
const exportDialogCss = read('src/components/ExportOptionsDialog.css');

assertIncludes(appSource, [
  '<ExportOptionsDialog',
  'mobileExportDialogOpen',
  'onOpenMobileExportDialog',
], 'App must render the mobile export chooser outside the transformed tool sheet');

assertIncludes(exportDialogSource, [
  'data-mobile-modal="true"',
  'role="dialog"',
  'aria-modal="true"',
  'useDialogFocusScope',
  '選擇匯出格式',
  'btn-export-floor-design-png',
  'btn-export-portable-snapshot',
], 'The mobile export chooser must preserve modal, focus, export, and onboarding contracts');
```

- [x] **Step 2: Run the gate and verify RED**

Run: `npm run check:mobile-workspace`

Expected: FAIL because `ExportOptionsDialog.jsx` does not exist.

### Task 2: Implement the root-level mobile export chooser

**Files:**
- Create: `src/components/ExportOptionsDialog.jsx`
- Create: `src/components/ExportOptionsDialog.css`
- Modify: `src/App.jsx`
- Modify: `src/components/Toolbar.jsx`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: the seven existing `onExport*` callbacks and `useDialogFocusScope({ containerRef, initialFocusRef, onClose })`.
- Produces: `ExportOptionsDialog` and Toolbar props `mobileWorkspace`, `mobileExportDialogOpen`, and `onOpenMobileExportDialog`.

- [x] **Step 1: Add the dialog component**

Define three immutable option groups outside the component. Render the panel as `role="dialog" aria-modal="true"`, focus the first export action, close only on its own backdrop, and call `onClose()` immediately before the selected existing callback.

- [x] **Step 2: Add token-based responsive CSS**

Use `position: fixed`, `var(--z-modal)`, `var(--color-*)`, `var(--space-*)`, a two-column option grid, `min-height: 44px`, `gap: var(--space-2)`, a scrollable body, and `overflow-x: clip`. Keep the panel within `100%` of the Visual Viewport-owned backdrop.

- [x] **Step 3: Route Toolbar by viewport mode**

```jsx
if (mobileWorkspace) {
  closeMenus();
  onOpenMobileExportDialog?.();
  return;
}
setExportOpen(value => !value);
```

Set `aria-haspopup` to `dialog` on mobile and `menu` on desktop. Preserve `data-tour="export-menu"` and the existing desktop option IDs.

- [x] **Step 4: Render and control the dialog from App**

Store `mobileExportDialogOpen` in `App`, close it when exiting the mobile breakpoint, render it before the DnD workspace, and pass the existing export callbacks unchanged.

- [x] **Step 5: Run the focused gate and verify GREEN**

Run: `npm run check:mobile-workspace`

Expected: exit 0 with `Mobile workspace smoke passed.`

### Task 3: Verify runtime behavior and document evidence

**Files:**
- Modify: `Plan/wedding-seat-mobile-export-dialog-20260714.md`

**Interfaces:**
- Consumes: the implemented dialog and focused gate.
- Produces: command, breakpoint, interaction, focus, overflow, and screenshot evidence in the task Review.

- [x] **Step 1: Run static verification**

Run:

```powershell
npm run check:mobile-workspace
npm run check:phase4-designer-ux
npm run lint
npm run build
git diff --check -- src/App.jsx src/components/Toolbar.jsx src/components/ExportOptionsDialog.jsx src/components/ExportOptionsDialog.css scripts/check-mobile-workspace.mjs
```

Expected: every command exits 0; documented Vite chunk-size and line-ending warnings are non-blocking.

- [x] **Step 2: Run rendered breakpoint verification**

At 375, 390, 430, and 760px, open `座位圖 → 更多 → 匯出`, verify the dialog, all seven actions, Escape/close/focus return, and zero horizontal overflow. At 761px, verify the desktop dropdown remains positioned under the export trigger.

- [x] **Step 3: Review and update the task artifact**

Run the Reviewer checklist against the approved spec, record exact evidence and remaining browser limitations in `Plan/wedding-seat-mobile-export-dialog-20260714.md`, and only then mark every task complete.
