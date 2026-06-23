# P3 @engineer Group Rules Model

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

群組 schema 擴充為顏色、圖示、優先權、拆桌規則、拆桌下限與區域偏好，並新增統計 utility。

## 完成內容

- `guestGroups` normalize 支援 `color`、`icon`、`priority`、`allowSplit`、`minPerSplitTable`、`preferredZone`、`avoidedZone`。
- 新增 `buildGuestGroupStats()` / `buildGuestGroupStatsList()`。
- 自動同行群組 reconcile 保留使用者調整過的群組設定。

## 驗收與證據

- group stats 與 table assignment 一致。
- `npm run check:phase3-auto-seat-groups` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
