# Wedding Seat Local-first Phase 0 Baseline

## 執行摘要

Phase 0 以 `@qa` 角色完成。這次沒有使用子代理或子查詢；角色行為依 `.agents/agents.md`，執行來源以 `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md` 為準。

結論：可以進入 Phase 1。Portable snapshot 與 JSON/AppState round-trip 已通過，完整 `check:qa` 在升權後通過 production build，只有既有 chunk-size warning。

## 現況盤點

### Firebase

- 目前仍是 public runtime 的主要 persistence path。
- `usePersistedSeatingStore()` 直接 import Firebase helper，所有 state mutation 都排程 Firebase autosave。
- `AppShell`、`DashboardHome`、`manualSave`、`App.jsx` 仍有 Firebase 狀態與手動儲存語境。
- Phase 1 必須先建立 adapter boundary，不能直接刪 `firebase.js`。

### Google Sheets

- 匯入路徑可保留：`useGoogleSheets().fetchGuests(options)` 支援使用者在匯入窗格輸入 Apps Script URL。
- 手動貼上 / Excel / Google Sheets copy-paste 匯入路徑存在。
- 寫回同步仍存在：`syncToGoogleSheets()`、`App.jsx` sync handler、Toolbar sync action。
- Phase 1/4 必須移除公開版寫回流程，只保留 import-only。

### 匯出與備份

- 現有匯出包含 JSON、Excel、座位清單 PDF、桌次圖 PDF、座位圖 SVG、座位圖 PNG、AI prompt、完整備份快照。
- Portable snapshot 已有 `kind/version/exportedAt/appState/workspaceSettings/localStorage`。
- Legacy JSON backup 仍是 raw AppState；Phase 4 需正式化 public activity backup schema。

### Local-first 缺口

- 目前沒有 IndexedDB。
- `db === null` 只是 session local-only，不是可重新整理/關閉瀏覽器後保留的本機資料庫。
- Phase 1 必須證明 IndexedDB adapter 可 round-trip 完整 AppState。

## 驗證結果

| Gate | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run check:phase4-designer-ux` | Pass |
| `npm run check:phase0-import-party` | Pass |
| `npm run check:portable-snapshot` | Pass |
| `git diff --check` | Pass，只有 LF/CRLF warning |
| `npm run check:qa` | Pass after sandbox escalation；production build succeeded with existing chunk-size warning |

## 修正項目

Phase 0 原則上不改核心 `src` 行為，但驗證被既有 `ImportGuestsModal` drift 擋住，因此做了最小修正：

- 補回 direct spreadsheet grid 合約。
- 保留 row controls、`PAGE_SIZE_OPTIONS`、每頁控制、資料格線分頁與欄位摘要。
- 保持貼上區本身是 grid，不加入 textarea-to-grid 中介流程。

## Gate 決策

Phase 1 可以開始，原因：

- `check:portable-snapshot` 通過。
- `check:qa` 內的 state JSON round-trip 通過。
- production build 在升權後成功。
- Phase 0 沒發現 portable snapshot 或 JSON 匯出不能還原的阻斷問題。

Phase 1 不得宣稱以下事項：

- 不得宣稱 public build 已無 Firebase，因為 Phase 0 明確確認 Firebase 仍在 public path。
- 不得宣稱 Google Sheets 已 import-only，因為 write-back 仍存在。

## Phase 1 Handoff

請以 `@engineer` 角色執行 Phase 1。

必須交付：

- persistence adapter interface。
- public default IndexedDB adapter。
- legacy Firebase adapter 或明確移除 public Firebase path。
- public UI 移除 Firebase status/manual save/save failure 語境。
- public flow 移除 Google Sheets write-back。
- 保留 Google Sheets URL import 與貼上匯入。
- 新增/更新 IndexedDB AppState round-trip 驗證。

