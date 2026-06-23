# P2 @designer Activity And Guest UX

- 日期：2026-06-23
- 角色：@designer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

活動建立/編輯表單露出新活動欄位，賓客頁維持繁中桌面工作流並新增複製賓客入口。

## 完成內容

- `EventManager` 支援活動類型、預估人數、桌數、預設桌型、預設容量、排座模式。
- `GuestTable` 增加複製賓客操作，複製結果進未分配清單。
- 保留既有搜尋、分類篩選、匯入、手動新增與編輯流程。

## 驗收與證據

- 不新增 G3 賓客欄位。
- `npm run lint` 與 `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
