# Phase 6 QA Final Report

日期：2026-06-17  
唯一角色：@qa  
來源計畫：`Plan/qa-best-execution-plan-20260615.md` Phase 6

## 結論

Phase 6 本機 source review、regression gates、production build、lint、rules check 與桌機 runtime smoke 已完成。沒有 open P0/P1。

核准範圍：local / desktop correctness、state integrity、import / export contract、DnD state contract、manual save/local-mode behavior。  
不得宣稱完成的範圍：RTDB 雙客戶端 concurrent edit live/emulator integration。

## 已修正 Findings

| ID | Severity | 狀態 | 摘要 |
| --- | --- | --- | --- |
| P1-B1-01 | P1 | fixed | `removeTableFromState()` 現在會釋放 stale `guest.tableId === removedTableId` 的 guest，並清 locks / positions / groups。 |
| P1-B1-02 | P1 | fixed | `normalizeUnassignedGuestIds()` 支援 Firebase object-shaped persisted list。 |
| P2-B2-01 | P2 | fixed | `normalizePartyRows()` 支援 object-shaped `partyRows`。 |
| P2-B5-01 | P2 | fixed | seat swap mutation 加入 0..9 integer index guard，避免破壞固定 10 seats invariant。 |
| P2-B9-01 | P2 | fixed | `check:qa` 納入 state JSON round-trip regression。 |

## Release Gate

| ID | 狀態 | 說明 |
| --- | --- | --- |
| B3-RG-01 | needs-live-integration | RTDB dual-client concurrent edit 仍需 live Firebase 或 RTDB emulator 雙客戶端 smoke；source review 與本機模式不能替代此證據。 |

## Prompt Export Contract

使用者已明確校正：快速匯出 prompt 目前不需要像 PDF/SVG/PNG 一樣先確認 layout warnings，這是 intentional contract。

- PDF / SVG / PNG：visual export 前呼叫 `confirmFloorDesignWarnings()`。
- Prompt：使用同一份 layout signature / warning result，但快速複製不跳 warning confirmation。
- Regression：`npm run check:floor-design-export` 與 `npm run check:phase4-export-contract` 已保護此行為。

## Verification Commands

| Command | Result |
| --- | --- |
| `npm run check:phase1-data-integrity` | passed |
| `npm run check:phase0-import-party` | passed |
| `npm run check:phase0-state-json` | passed |
| `npm run check:phase5-dnd-refactor` | passed |
| `npm run check:phase4-export-contract` | passed |
| `npm run check:floor-design-export` | passed |
| `npm run rules:check` | passed |
| `npm run check:qa` | sandbox hit known Vite/Rolldown `spawn EPERM`; escalated rerun passed |
| `npm run lint` | passed |
| `npm run build` | escalated rerun passed with existing chunk-size warning |
| `git diff --check` | passed with LF/CRLF warnings only |

## Desktop Runtime Smoke

Temporary isolated Vite server:

- URL: `http://127.0.0.1:5186/wedding_seat/`
- `envDir`: `.tmp/phase6-runtime-env`
- exposed Vite env verified to contain only `VITE_PASSWORD_HASH` plus Vite built-ins
- UI status badge: `本機模式`

Runtime checks:

- Password login succeeded.
- Added guest `QA甲`.
- Dragged `QA甲` from unassigned pool to `1桌` seat 1.
- UI changed to `1/1`, unassigned `0`, `1桌，1/10 人`.
- Clicked occupied seat to move guest back to unassigned.
- UI returned to `0/1`, unassigned `1`, `1桌，0/10 人`.
- Console: 0 errors, 1 expected Firebase local-mode warning.

Coverage note:

- Full-table 10/10 plus 11th guest rejection, same-table reorder, cross-table move/swap, stale draggable identity, and invalid seat-index boundaries are covered by `scripts/check-phase5-dnd-refactor.mjs` and aggregate `check:qa`.
- Live Firebase cross-device conflict is intentionally excluded from local smoke and remains B3-RG-01.

## Final Decision

Phase 6 is approved for local/source/regression correctness with no open P0/P1.

Release cannot claim Firebase dual-client conflict recovery complete until B3-RG-01 has live/emulator evidence.
