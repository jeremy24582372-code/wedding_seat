# P11 @engineer Donate Orders

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

Donate 從 server-side spike 升級為 KV 訂單生命週期，不 import `src/`，不讀取 IndexedDB 或 AppState。

## 完成內容

- 新增 `functions/api/donate/_orders.js`，使用 `DONATE_ORDERS` KV binding。
- `create` 建立 ECPay checkout 後儲存 created order。
- `notify` 驗證 CheckMacValue 後更新 paid/failed status。
- 新增 `status` endpoint 查詢 public order summary。

## 驗收與證據

- order record 不含 guest/table/activity/appState。
- `npm run check:phase9-donate-spike` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
