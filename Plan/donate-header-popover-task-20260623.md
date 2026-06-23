# Donate Header Popover Task

## Role

`@engineer` from `.agents/agents.md`.

## Scope

- Move the existing Donate UI out of the overview dashboard.
- Add a Donate button immediately to the left of the `本機已啟用` local status pill.
- Show the existing Donate form in a header popover.
- Keep Donate isolated from IndexedDB, seating state, guest lists, tables, and backup data.
- Do not change Cloudflare Pages Functions donate APIs.

## Checklist

- [x] Read `.agents/context.md` and current Donate implementation.
- [x] Remove Donate from overview dashboard.
- [x] Add AppShell Donate button and popover behavior.
- [x] Keep DonatePanel styles component-owned and token-based.
- [x] Run focused checks and build/lint verification.

## Verification Plan

- Static source check: Donate is no longer rendered from `DashboardHome`.
- Focused UI contract: AppShell contains the Donate button before the local status pill and keyboard/outside-click close behavior.
- Existing gates: `npm run check:phase9-donate-spike`, `npm run check:phase4-designer-ux`, `npm run lint`, and build if feasible.

## Review

Implemented as scoped:

- `DonatePanel` is no longer rendered from `DashboardHome`.
- `AppShell` now renders a `贊助` button immediately before the local storage status pill (`本機已啟用` / related states).
- The Donate form opens as a header popover with dialog semantics, Escape close, outside-click close, focus return, and automatic opening for Donate return query parameters.
- Donate remains UI/API-isolated from seating state and local persistence; no Cloudflare Pages Functions donate API files were changed for this task.

Verification completed:

- `node .tmp/check-donate-header-popover.mjs`: passed before temp cleanup attempt.
- `npm run check:phase9-donate-spike`: passed.
- `npm run check:phase4-designer-ux`: passed.
- `npm run lint`: passed.
- `npm run build`: sandbox hit known Vite/Rolldown `spawn EPERM`; escalated same command passed with existing chunk-size warning.
- `npm run check:qa`: passed, including production build, with existing chunk-size warning.

Not run:

- Browser interaction smoke was started but stopped per user instruction: `不用驗證`.
- The interrupted static dist server process was stopped. Cleanup of `.tmp/check-donate-header-popover.mjs` returned Windows `Access denied`, so that non-product temp file remains.
