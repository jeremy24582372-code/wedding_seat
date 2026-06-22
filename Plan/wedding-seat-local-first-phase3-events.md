# Phase 3 @engineer：多活動資料模型

## 狀態

完成。

## 目標

把既有單一 `AppState` 包成可管理多活動的 `EventRecord`，並維持現有排座、DnD、自動排座與匯出核心不重寫。

## 本 Phase 實作範圍

- [x] 擴充 Local-first IndexedDB adapter 的活動 API：`loadCurrentEvent`、`listEvents`、`createEvent`、`switchEvent`、`duplicateEvent`、`deleteEvent`。
- [x] 使用 `events`、`eventSnapshots`、`settings` store 儲存活動 metadata、活動 state snapshot 與目前活動 ID。
- [x] 讓 `usePersistedSeatingStore` 透過 adapter boundary 管理目前活動、活動列表與 autosave flush。
- [x] 讓 `useSeatingState` 將活動 CRUD 傳給 App，不讓 UI 直接碰 IndexedDB。
- [x] 新增桌面全域 `EventManager`，支援建立、切換、複製、刪除目前活動。
- [x] 刪除活動走既有 `ConfirmDialog` 二次確認。
- [x] 新增 `scripts/check-phase3-events.mjs`，驗證多活動資料隔離與 source contract。

## 驗收結果

- [x] `npm run check:phase3-events`：通過。
- [x] `npm run lint`：通過。
- [x] `npm run check:qa`：sandbox 內 Node gates 與 lint 通過，production build 因 Vite/Rolldown `spawn EPERM` 失敗；依 KB lesson 043 使用 escalated `npm run check:qa` 重跑後通過，包含 production build。
- [x] `npm run build`：已由 escalated `npm run check:qa` 的 Production build gate 覆蓋並通過。
- [x] `git diff --check`：通過；僅有 Windows LF/CRLF 提醒。
- [x] 桌面 Browser smoke：通過。於 `http://127.0.0.1:5189/wedding_seat/` 建立 3 個活動，分別新增不同賓客；切換 A/B 時資料互不污染；複製 B 後複本保留 B 的賓客；刪除 C 後活動清單不再出現 C；重新整理後仍停在 B 複本，賓客 B 保留且 A/C 不出現在賓客頁；console error/warning 為 0。
- [x] dev server 清理：已停止 PID 44012；HTTP probe 顯示 5189 拒絕連線且無 LISTENING owner。

## 風險與決策

- 活動切換前會先 flush pending autosave，避免切換時遺失上一個活動的最後變更。
- 刪除最後一個活動時，adapter 會自動建立新的空白預設活動，避免 App 進入沒有 current event 的狀態。
- 本 Phase 不改 portable snapshot schema；完整匯入匯出正式化留到 Phase 4。
- 本 Phase 不新增 npm dependency。
- Browser 截圖輸出在 Windows CDP `Page.captureScreenshot` 曾 timeout；已改用 DOM、reload、console logs 與 HTTP probe 作為 smoke 證據。

## Review

Phase 3 通過。多活動 CRUD 已在 adapter、hook 與 UI 三層接線，且 focused memory-driver gate 與桌面 runtime smoke 都證明活動 state 彼此隔離。剩餘 P2：活動 metadata 的 `eventDate` 在 smoke 裡顯示為「日期未設定」，不阻斷本 Phase 的資料隔離與 CRUD gate；可在 Phase 4/5 補強 metadata 編輯與匯出 schema 時一起處理。