# P5 @engineer Floor Model

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

桌型、per-table capacity 與場地元素 schema 建立，舊桌位 migration 預設 10 人，post-MVP 桌位支援 2-16 人。

## 完成內容

- `constants.js` 定義 table types、capacity normalizer、venue element types。
- `seatingIntegrity`、`seatingStateCore`、`seatingHelpers`、auto-seat、export layout 全面改用 per-table capacity。
- `useSeatingState` 新增 table settings 與 venue element CRUD。
- DND swap 改用實際桌容量判斷，10 人桌仍拒絕 index 10。

## 驗收與證據

- 每桌容量 2/10/16 可 normalize；舊資料為 10。
- `npm run check:phase1-data-integrity`、`npm run check:phase5-dnd-refactor` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
