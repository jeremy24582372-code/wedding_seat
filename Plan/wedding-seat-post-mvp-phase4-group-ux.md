# P4 @designer Group Rules UX

- 日期：2026-06-23
- 角色：@designer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

群組管理頁顯示規則、統計、拆桌狀態與違規提示，並提供顏色、圖示、優先權與區域設定。

## 完成內容

- `GroupManager` 加入拆桌群組與規則違反 metrics。
- `GroupCard` 顯示安排進度、桌數、未分配、違規狀態；狀態不只靠顏色。
- 新增群組色票、圖示、優先權、允許拆桌、拆桌每桌最少、偏好/避免區域欄位。

## 驗收與證據

- 桌面密集表單仍可掃描，手機下單欄。
- `npm run lint` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
