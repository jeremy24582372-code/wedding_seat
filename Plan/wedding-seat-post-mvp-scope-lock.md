# P0 @pm Scope Lock

- 日期：2026-06-23
- 角色：@pm
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

將 omitted feasible report 轉為本次 post-MVP 執行範圍，保留 local-first、desktop-only、Google Sheets import-only 與 Donate 隔離邊界。G3、G14、G15、G21 維持不做。

## 完成內容

- 以 `.agents/context.md` 的公開版邊界為基礎執行。
- 將舊 10 人硬上限視為舊資料預設值；依本報告 P5 明確升級為 per-table 2-16。
- 全程不啟動子代理；由主流程依 Phase owner role 執行。

## 驗收與證據

- 不加入 mobile、cloud sync、Google write-back、會員制或新 G3 賓客欄位。
- Donate 維持 server-side / Cloudflare Function 隔離，不讀取排座資料。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
