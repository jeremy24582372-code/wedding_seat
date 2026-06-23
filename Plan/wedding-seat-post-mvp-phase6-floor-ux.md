# P6 @designer Floor UX

- 日期：2026-06-23
- 角色：@designer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

桌型、容量與場地元素進入座位圖 UI；場地元素可新增、拖曳、鎖定、複製、刪除。

## 完成內容

- `TableZone` 提供桌型 select 與容量 input，容量不得小於已入座人數。
- `FloorPlan` 渲染 venue elements，支援 pointer drag 與 element action menu。
- `Toolbar` 增加新增場地物件選單。

## 驗收與證據

- 不阻斷既有賓客 DnD；場地元素 pointer event stop propagation。
- `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
