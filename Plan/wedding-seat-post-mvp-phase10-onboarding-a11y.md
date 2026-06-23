# P10 @designer Onboarding And A11y

- 日期：2026-06-23
- 角色：@designer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

總覽加入活動範本中心，既有 onboarding 保留本機資料與備份提醒，主要新增 UI 維持 label/focus/aria。

## 完成內容

- `DashboardHome` 新增婚宴、公司宴會、家族聚餐範本。
- 模板建立新本機活動並套用桌數、容量、桌型、排座模式。
- 新增欄位與動作均使用繁體中文 copy 與可辨識 label。

## 驗收與證據

- 主要操作可由鍵盤與按鈕到達。
- `npm run lint` 與 `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
