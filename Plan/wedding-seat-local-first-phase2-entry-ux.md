# Phase 2 Public Entry UX Report

Role: `@designer`

Source plan: `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md`

## Scope

This phase turns the public Local-first app entry into a desktop-oriented product flow. It does not add the Phase 3 multi-event data model yet; `建立活動` and `開啟目前活動 / 開啟空白活動` currently enter the single Local-first workspace established in Phase 1.

## Design Direction

The UI/UX skill returned a teal/orange wedding-oriented system, but the current product is an operational desktop planner rather than a marketing landing page. I kept the existing restrained planner UI and applied only the relevant guidance:

- Clear primary action hierarchy.
- High-contrast text and visible focus states.
- No emoji icons in the new public entry.
- Explicit local data risk and backup call-to-action.
- Desktop-first validation target.

## Implemented

- Updated `src/components/OnboardingOverlay.jsx` / `.css`.
  - First screen now acts as the public welcome entry.
  - Entry actions:
    - `建立活動`
    - `開啟目前活動` / `開啟空白活動`
    - `匯入備份`
  - Copy states that the app is Local-first, no login is required, and data stays in the current browser.
  - Emoji icons were removed from this new entry and replaced by numbered step markers.
- Added backup tracking.
  - `src/hooks/useExport.js` reports `snapshot.exportedAt` after complete snapshot export.
  - `src/App.jsx` persists last backup time to `localStorage` under `wedding-seating-last-backup-exported-at:v1`.
- Updated public local storage status.
  - `src/components/AppShell.jsx` shows last local save and last complete backup time.
  - `src/components/DashboardHome.jsx` shows a Local-first risk notice and backup CTA.
  - Dashboard status includes `儲存位置`, `最後儲存`, `上次備份`, and capacity.
- Added focused verification.
  - `scripts/check-phase2-entry-ux.mjs`
  - `npm run check:phase2-entry-ux`
  - Included in `npm run check:qa`.

## Browser Evidence

Desktop Browser smoke was run at `1366x768` against isolated local origin:

- URL: `http://127.0.0.1:5188/wedding_seat/`
- Welcome entry checks:
  - `公開版歡迎頁`: present
  - `Wedding Seating 本機版`: present
  - `建立活動`: present
  - `開啟空白活動` or `開啟目前活動`: present
  - `匯入備份`: present
  - Local-first copy: present
- Interaction:
  - Clicked `建立活動`.
  - Dashboard rendered.
- Dashboard checks:
  - `資料只保存在此瀏覽器`: present
  - `立即備份`: present
  - `尚未匯出備份`: present
  - `本機已啟用`: present
  - Firebase / Google Sheets write-back copy: absent
  - Browser console errors/warnings: none

The temporary Vite server on port `5188` was stopped after verification.

## Verification

- `npm run check:phase2-entry-ux` passed.
- `npm run lint` passed.
- `npm run check:qa` passed with sandbox escalation for Vite/Rolldown production build.
  - Non-escalated run passed all Node gates and lint, then failed only at known Windows sandbox `spawn EPERM`.
  - Escalated rerun completed production build successfully.
- Public source/build search had no matches for visible Firebase status/manual-save/write-back sync strings.
- `git diff --check` passed with line-ending warnings only.

## Gate

Phase 2 gate is met:

- Desktop user can enter the public app without login.
- Entry actions for create/open/import-backup are visible.
- Local data risk is visible before the core workflow.
- Local storage status includes last save and backup state.
- Firebase status is not visible in public UI.
- No mobile validation was added.

Proceed to Phase 3.
