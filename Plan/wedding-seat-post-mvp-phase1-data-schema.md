# P1 @engineer Activity Data Schema

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

擴充活動資料與初始狀態，支援活動類型、預估人數、桌數、預設桌型、預設容量與排座模式。

## 完成內容

- `EventRecord` / portable snapshot 加入 post-MVP 活動 metadata。
- `buildInitialState()` 支援 `tableCount`、`defaultTableCapacity`、`defaultTableType`，舊資料預設 10 人圓桌。
- IndexedDB event persistence 與 portable snapshot migration 保持 restore-grade。

## 驗收與證據

- 舊活動可 normalize；新活動欄位可進入 IndexedDB 與完整快照。
- `npm run check:portable-snapshot` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
