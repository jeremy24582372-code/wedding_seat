# Mobile Layer Order Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore all four visible mobile layer-order buttons in Safari and rename the panel heading to `圖層順序`.

**Architecture:** Keep the existing `FloorPlan` layer callbacks and state untouched. Add a focused source/CSS regression contract, then override only the mobile layer-row grid so the badge, truncated label, and four fixed touch targets share one row.

**Tech Stack:** React 19 JSX, vanilla CSS, Node assertion smoke gates, Vite 8.

## Global Constraints

- Widths up to 760px are owned by `@mobile-designer`; 761px and above must preserve the desktop experience.
- Keep all interactive targets at least 44×44px and adjacent targets at least 8px apart.
- Preserve exactly one `FloorPlan` and the existing `onReorderCanvasLayer(item.ref, action)` data flow.
- All user-facing copy is Traditional Chinese.
- Do not add npm dependencies or change persistence, seating, backup, or export contracts.

---

### Task 1: Mobile layer row regression and minimal fix

**Files:**
- Modify: `scripts/check-mobile-workspace.mjs`
- Modify: `src/components/FloorPlan.jsx`
- Modify: `src/components/FloorPlan.css`
- Modify: `Plan/wedding-seat-mobile-layer-order-controls-20260714.md`

**Interfaces:**
- Consumes: existing `onReorderCanvasLayer(item.ref, 'top' | 'up' | 'down' | 'bottom')` callback and layer item markup.
- Produces: a mobile single-row layout with four fixed 44×44px actions and the heading `圖層順序`.

- [ ] **Step 1: Write the failing regression contract**

Add checks equivalent to:

```js
assertIncludes(floorPlanSource, [
  '<strong>圖層順序</strong>',
  "onReorderCanvasLayer(item.ref, 'top')",
  "onReorderCanvasLayer(item.ref, 'up')",
  "onReorderCanvasLayer(item.ref, 'down')",
  "onReorderCanvasLayer(item.ref, 'bottom')",
], 'Mobile layer order must expose its heading and all four existing actions');

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-item',
  ['grid-template-columns: 26px minmax(0, 1fr) auto', 'gap: 2px'],
  'Mobile layer rows must keep the label and all actions on one row'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-actions',
  ['grid-column: auto', 'grid-template-columns: repeat(4, 44px)', 'gap: var(--space-2)'],
  'Mobile layer actions must remain in-row with four touch targets and 8px gaps'
);
```

- [ ] **Step 2: Run the focused check and verify RED**

Run: `npm run check:mobile-workspace`

Expected: FAIL because the current heading is `<strong>圖層</strong>` and the mobile actions use `grid-column: 1 / -1`.

- [ ] **Step 3: Implement the minimal JSX and mobile CSS changes**

Change the heading to:

```jsx
<strong>圖層順序</strong>
```

Add a width-limited override after the shared mobile/short-landscape rules:

```css
@media (width <= 760px) {
  .floor-plan__layer-panel {
    padding: 6px;
  }

  .floor-plan__layer-list {
    align-content: start;
    grid-auto-rows: max-content;
  }

  .floor-plan__layer-item {
    grid-template-columns: 26px minmax(0, 1fr) auto;
    gap: 2px;
  }

  .floor-plan__layer-actions {
    grid-column: auto;
    grid-template-columns: repeat(4, 44px);
    gap: var(--space-2);
    justify-content: end;
  }

  .floor-plan__layer-btn {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
  }
}
```

- [ ] **Step 4: Run focused GREEN checks**

Run: `npm run check:mobile-workspace`

Expected: PASS with `Mobile workspace smoke passed.`

Run: `npm run check:canvas-layer-order`

Expected: PASS with the existing layer-order action assertions.

- [ ] **Step 5: Run static and production verification**

Run: `npm run lint`

Expected: exit code 0.

Run: `npm run build`

Expected: exit code 0; the existing chunk-size warning is acceptable.

- [ ] **Step 6: Verify rendered geometry and interaction**

At 375, 390, 430, and 760px, open `座位圖` → `圖層` and assert each visible layer item contains four 44×44px buttons whose rectangles remain inside the item and whose adjacent horizontal gap is at least 8px. Click an enabled `下移一層` button and verify the target layer moves down one display row. At 761px, verify the desktop layout is unchanged. Check page identity, nonblank DOM, framework-overlay absence, console health, zero horizontal overflow, and screenshot evidence.

- [ ] **Step 7: Record review evidence**

Update the task artifact checkboxes and review section with the exact commands, viewport results, interaction result, remaining WebKit risk, and changed files.

## Self-Review

- Spec coverage: heading, four actions, touch size, 8px spacing, 375–761px boundary, state preservation, and verification all map to Task 1.
- Placeholder scan: no deferred implementation or ambiguous error-handling steps remain.
- Interface consistency: all four action names match the existing `FloorPlan.jsx` callback contract.
