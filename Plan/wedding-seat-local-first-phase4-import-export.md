# Phase 4 @engineer：匯入、匯出與備份正式化

## 狀態

完成。

## 目標

把完整快照提升為公開版資料安全核心，支援活動 metadata、schema version、建立新活動匯入與覆蓋目前活動匯入，同時保留 Google Sheets / Excel 貼上 / CSV 類流程為 import-only 或 handoff export。

## 本 Phase 實作範圍

- [x] `portableSnapshot` 升級為 v2，加入 `schemaVersion` 與 `activity` metadata。
- [x] v2 匯出包含 `appState`、workspace settings、floor design localStorage overrides 與活動 metadata。
- [x] `normalizePortableSnapshot()` 保留 v1 portable backup 與 legacy raw AppState JSON 匯入相容性。
- [x] `useExport()` 將目前活動 metadata 傳入完整快照。
- [x] 完整快照匯入支援兩種明確模式：建立新活動、覆蓋目前活動。
- [x] `ConfirmDialog` 支援可選 secondary action，讓匯入模式不需要新增另一套 modal。
- [x] 保留 Google Sheets 匯入 URL；沒有新增 Sheets 寫回或同步流程。
- [x] 新增 `scripts/check-phase4-activity-backup.mjs` 並納入 `check:qa`。

## 驗收結果

- [x] `npm run check:phase4-activity-backup`：通過。
- [x] `npm run check:portable-snapshot`：通過。
- [x] `npm run check:phase4-export-contract`：通過。
- [x] `npm run check:phase4-designer-ux`：通過。
- [x] `npm run check:phase0-state-json`：通過。
- [x] `npm run lint`：通過。
- [x] `npm run check:qa`：sandbox 內所有 Node gates 與 lint 通過，production build 因已知 Vite/Rolldown `spawn EPERM` 失敗；依 KB lesson 043 使用 escalated `npm run check:qa` 重跑後通過，包含 production build。
- [x] `git diff --check`：通過；僅有 Windows LF/CRLF 提醒。

## 決策

- `PORTABLE_SNAPSHOT_VERSION` 升級到 2，但 v1 匯入仍可用；legacy raw AppState JSON 仍可匯入。
- 建立新活動匯入時不沿用備份內的 `activity.id`，避免與本機已有活動 ID 衝突。
- 覆蓋目前活動只覆蓋排座資料與工作設定，不在本 Phase 增加活動 metadata 編輯器；metadata 深化留給後續 UX。
- Google Sheets 在公開版仍只作為匯入來源，Apps Script URL 保存在此瀏覽器 localStorage。
- 本 Phase 不新增 npm dependency。

## Review

Phase 4 通過。完整備份已具備 versioned activity schema，匯入可以明確選擇建立新活動或覆蓋目前活動，且既有 portable/legacy 匯入相容性由 focused checks 保護。剩餘 P2：活動 metadata 編輯與每活動備份時間仍可在 Phase 5/後續 UX 補強。