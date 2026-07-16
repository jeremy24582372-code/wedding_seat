# Mobile Overview Hint Removal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the mobile overview-mode banner and compact pill while preserving the 65% seat-editing threshold.

**Architecture:** Delete the notice-only React state, timer, resolver, JSX, and CSS. Keep `MOBILE_FLOOR_PLAN_EDIT_ZOOM = 0.65` as the single interaction and accessibility-copy source.

**Tech Stack:** React 19, JavaScript/JSX, Vanilla CSS, Node assertion gate.

## Global Constraints

- The full notice, compact pill, CTA, and replacement overlays must not render.
- The mobile seat-editing threshold remains exactly `0.65`.
- Seat aria guidance remains derived from `MOBILE_FLOOR_PLAN_EDIT_ZOOM`.
- No new dependency, persistence field, data contract, or desktop behavior change.

---

### Task 1: Lock the no-notice contract

**Files:**
- Modify: `scripts/check-mobile-workspace.mjs`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: `FloorPlan.jsx`, `FloorPlan.css`, `floorPlanTouch.js`, and `TableZone.jsx` source.
- Produces: negative assertions for notice-only code and positive assertions for the 64%／65% boundary and shared seat guidance.

- [x] **Step 1: Write the failing gate**

Assert that `floor-plan__edit-zoom-notice`, `mobileOverviewNoticeMode`, `目前為全景選取模式`, and `resolveMobileOverviewNoticeMode` are absent while `MOBILE_FLOOR_PLAN_EDIT_ZOOM` remains `0.65`.

- [x] **Step 2: Run the focused gate and verify RED**

Run: `npm run check:mobile-workspace`

Expected: FAIL because the existing notice JSX and state still exist.

### Task 2: Remove the notice implementation

**Files:**
- Modify: `src/components/FloorPlan.jsx`
- Modify: `src/components/FloorPlan.css`
- Modify: `src/utils/floorPlanTouch.js`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: `mobileWorkspace`, `zoom`, and `canUseMobileSeatEditing(zoom)`.
- Produces: the existing `mobileSeatEditingEnabled` behavior without any notice UI.

- [x] **Step 1: Delete notice-only React code**

Remove the notice resolver import, local state/ref, timer effect, derived notice values, and notice JSX. Preserve `mobileSeatEditingEnabled` and its `seatInteractionDisabled` consumer.

- [x] **Step 2: Delete notice-only CSS and resolver**

Remove every `.floor-plan__edit-zoom-notice*` rule and `resolveMobileOverviewNoticeMode`; retain the shared 65% constant and `canUseMobileSeatEditing`.

- [x] **Step 3: Run the focused gate and verify GREEN**

Run: `npm run check:mobile-workspace`

Expected: exit 0 with `Mobile workspace smoke passed.`

### Task 3: Verify and document

**Files:**
- Modify: `Plan/wedding-seat-mobile-overview-hint-20260714.md`

**Interfaces:**
- Consumes: the completed removal.
- Produces: static and browser evidence that no notice renders while the threshold remains active.

- [x] **Step 1: Run static verification**

Run `npm run check:mobile-workspace`, `npm run lint`, `npm run build`, and scoped `git diff --check`.

- [x] **Step 2: Run viewport verification**

At 390px and 55%, verify the notice and compact pill are absent, seat aria guidance still says 65%, and horizontal overflow is zero. At 761px, verify the desktop boundary is unchanged.

- [x] **Step 3: Update the task Review**

Record RED／GREEN evidence, command results, browser measurements, and the user correction that superseded the prior disclosure design.
