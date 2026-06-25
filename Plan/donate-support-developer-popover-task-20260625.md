# 支持開發者贊助彈窗調整任務

## Role

使用 `.agents/agents.md` 的 `@designer` 角色執行。範圍限定為桌面版 header 贊助 popover 的 UI、文案、層級與 focused UX gate，不改排座資料模型、不改 Cloudflare Donate API。

## Requirements

- 點開 `贊助` 時，popover 必須顯示在座位圖工具列與工具選單之上。
- 贊助金額固定為四個按鈕：`NT$ 66`、`NT$ 168`、`NT$ 520`、`NT$ 1314`。
- 移除自訂金額輸入。
- 標題改為 `支持開發者`。
- 標題下方描述改為 `不會讀取或上傳活動、賓客、桌次、座位圖或備份資料。`
- 付款方式為 Apple Pay 時顯示 QR Code。
- 以小字顯示聯絡方式：`Gmail：jeremy24582372@gmail.com`。

## Design Notes

- 維持現有 token-based CSS，不新增一組獨立色系。
- Apple Pay QR Code 使用 `qrcode@1.5.4` 在前端本機產生 SVG data URL，不呼叫外部 QR 圖片服務，避免把贊助 URL 送到第三方服務。
- QR Code 只帶入贊助入口、金額與付款方式；不包含任何活動、賓客、桌次、座位圖或備份資料。

## Verification Plan

- `npm run check:phase4-designer-ux`
- `npm run lint`
- `npm run build`
- 必要時補 focused source check，確認舊文案、自訂金額與低 z-index 沒有回歸。

## Progress

- [x] 讀取 `.agents/context.md` 與 `@designer` 角色。
- [x] 定位 Donate popover 與座位圖 toolbar z-index 衝突。
- [x] 更新 Donate UI 與 popover 層級。
- [x] 更新 focused UX gate。
- [x] 執行驗證並記錄結果。

## Review

- `npm run check:phase4-designer-ux`：通過，覆蓋新標題、描述、固定金額、自訂金額移除、Apple Pay QR、Gmail 與 popover z-index。
- `npm run check:phase9-donate-spike`：通過，確認 Donate API spike 隔離與付款通知測試仍正常。
- `npm run lint`：通過。
- `npm run build`：沙箱內命中已知 Vite/Rolldown `spawn EPERM`；提升權限重跑通過，僅保留既有 bundle size warning。
- Browser QA：`http://127.0.0.1:5173/wedding_seat/` 載入正常，座位圖頁籤中點 `贊助` 後 popover 蓋過 toolbar；Apple Pay 顯示 SVG QR Code，console 無 error/warn。
- `git diff --check -- <本次檔案>`：通過。全工作區 `git diff --check` 仍因既有 dirty 檔 `src/hooks/useExport.js:297` EOF 空行失敗，非本次變更檔案。
- `npm run check:qa`：兩次逾時（約 124 秒、304 秒）且無輸出，因此未作為本任務完成證據。
