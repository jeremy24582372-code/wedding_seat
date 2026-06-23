# P8 @engineer Import Wizard

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

匯入精靈支援貼上、Apps Script URL、Excel/CSV 檔案與公開 Google Sheets URL；檔案/CSV 先進預覽格再匯入。

## 完成內容

- `ImportGuestsModal` 使用 SheetJS 讀 `.xlsx/.xls/.csv/.tsv`。
- 公開 Google Sheets URL 可儲存並 fetch CSV。
- 檔案與 URL 來源載入到既有 spreadsheet preview，同一 normalization contract 後再匯入。
- 匯入來源類型與來源列數會傳給 import summary。

## 驗收與證據

- Google Sheets 仍為 import-only，無 OAuth/write-back。
- `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
