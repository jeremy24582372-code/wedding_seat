# Phase 5 @designer：桌面排座工作區與備份提醒優化

## 狀態

完成。

## 目標

讓公開版工作區更清楚表達「資料在本機」、「請定期備份」、「這是桌面工具」，並補強危險操作的確認路徑。

## 本 Phase 實作範圍

- [x] 總覽本機資料提醒改為明確指出目前活動只存在這台桌面瀏覽器。
- [x] 在總覽本機資料區顯示目前活動名稱、日期與場地摘要。
- [x] 將「立即備份」「匯入備份」「清除目前活動資料」集中成資料安全動作。
- [x] 新增清除目前活動資料的二次確認，清楚列出活動、賓客、桌次、來源列數量。
- [x] 清除目前活動資料只重設目前活動 AppState，不刪除其他活動，也不清除 Google Sheets 匯入網址。
- [x] 保留刪除活動與覆蓋活動的既有二次確認。
- [x] 整理 `DashboardHome.css` 內既有重複 local notice block，避免樣式重複與 media query 混亂。
- [x] 新增 `scripts/check-phase5-desktop-ux.mjs` 並納入 `check:qa`。

## 驗收結果

- [x] `npm run check:phase5-desktop-ux`：通過。
- [x] `npm run check:phase2-entry-ux`：通過。
- [x] `npm run lint`：通過。
- [x] `npm run check:qa`：sandbox 內所有 Node gates 與 lint 通過，production build 因已知 Vite/Rolldown `spawn EPERM` 失敗；依 KB lesson 043 使用 escalated `npm run check:qa` 重跑後通過，包含 production build。
- [x] 桌面 Browser smoke：通過。於 `http://127.0.0.1:5190/wedding_seat/`，1366px 桌面驗證總覽本機資料區可見目前活動、立即備份、匯入備份、清除目前活動資料；點擊清除會出現二次確認，取消後關閉；console error/warning 為 0。
- [x] dev server 清理：已停止 PID 49880；HTTP probe 顯示 5190 拒絕連線且無 LISTENING owner。
- [x] `git diff --check`：通過；僅有 Windows LF/CRLF 提醒。

## 設計決策

- 避免使用 landing/hero 風格；本工具是桌面操作工作台，維持密集、安靜、可掃描的 dashboard layout。
- 危險動作使用現有 ConfirmDialog，不新增新的 modal 系統。
- 清除目前活動資料放在總覽本機資料區，而不是工具列，因為它屬於資料安全與復原風險，不是日常排座操作。
- 本 Phase 不新增 npm dependency，不引入 icon library。

## Review

Phase 5 通過。公開版現在在總覽頁更直接地說明本機資料風險，並提供備份、還原、清除目前活動資料的桌面工作流。危險操作確認已覆蓋刪除活動、覆蓋活動與清除目前活動資料。