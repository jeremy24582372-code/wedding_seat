# Phase 7 @qa：MVP Release Gate

## 狀態

完成。

## Release Verdict

可公開測試：是，限桌面瀏覽器 MVP 測試。

不可公開測試：手機 / 平板版、多裝置同步、雲端協作、Cloudflare Pages production 部署、Donate / 金流。

## 驗收證據

- [x] `npm run check:qa`：通過。sandbox 內所有 Node gates 與 lint 通過，production build 因已知 Vite/Rolldown `spawn EPERM` 失敗；依 KB lesson 043 使用 escalated `npm run check:qa` 重跑後通過。
- [x] `npm run check:portable-snapshot`：通過。
- [x] `npm run check:phase6-conflicts`：通過。
- [x] `git diff --check`：通過；僅有 Windows LF/CRLF 提醒。
- [x] Source / dist grep：`dist` 與公開 runtime source 沒有 Firebase status、Firebase env、`databaseURL`、Google Sheets 寫回或同步試算表文案。
- [x] Production preview smoke：通過。
  - URL：`http://127.0.0.1:5191/wedding_seat/`
  - 建立活動：`Phase7 Release 799519`
  - 新增賓客：`Phase7 Guest 799519`
  - 重新整理後目前活動與賓客保留。
  - Dashboard 顯示本機資料提醒、衝突檢查、立即備份與匯入備份。
  - 可見文字沒有 Firebase 或 Google Sheets 寫回語境。
  - Console error/warning：0。
  - Preview PID 56600 已停止，5191 已無 LISTENING owner。

## P0 / P1 / P2

- P0：無。
- P1：無。
- P2：
  - Vite bundle 大於 500 kB 警告仍存在；MVP 不阻斷。
  - 手機與平板不支援，維持本計畫 out of scope。
  - Cloudflare Pages 部署屬 Post-MVP Phase 8，尚未執行。
  - Activity metadata 編輯體驗可後續補強；目前建立、切換、複製、刪除、匯入備份已可用。

## Release Notes

本 MVP 目前具備：免登入、公開版不連 Firebase、IndexedDB 本機儲存、多活動管理、Google Sheets import-only、Excel/Sheets 貼上匯入、完整快照匯出/匯入、既有 CSV/PDF/PNG/SVG/AI prompt 匯出、衝突檢查、本機資料風險提示與桌面 Browser 驗證。

## Review

Phase 7 通過。可以交給桌面使用者做公開 MVP 試用，但不得宣稱支援手機、多裝置同步、雲端協作或 Cloudflare production deployment。