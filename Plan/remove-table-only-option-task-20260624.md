# 移除只排桌號選項任務

## Scope
- 移除使用者可選的「只排桌號」功能入口。
- 保留既有桌型視覺同步架構，但桌型清單不再包含 `table-only`。
- 舊資料或舊備份若含 `table-only`，載入時回到一般 `seat-level` / `round` fallback。
- 不修改正式 wedding floor design export 視覺語言。

## Checklist
- [x] 讀取 .agents/context.md、@designer 規則與 UI skill。
- [x] 定位 `table-only` 與「只排桌號」在 source / smoke 的使用點。
- [x] 移除桌型選項、活動建立排座模式選項、範本文案與 table-only 樣式。
- [x] 更新 IndexedDB 與 portable snapshot 正規化，舊 table-only 活動改回 seat-level。
- [x] 更新 focused smoke，阻擋 table-only 回到 UI / CSS / 資料正規化。
- [x] 執行 focused gate、lint、check:qa。

## Review
- 已移除 `TABLE_TYPES` 與 `TABLE_GEOMETRY_TYPES` 中的 `table-only`，桌型下拉不再顯示「只排桌號」。
- 建立活動對話框移除「排座模式」控制；公司宴會範本改回一般 `seat-level`，總覽範本文案改為「排到座位」。
- IndexedDB event 與 portable snapshot 正規化不再保留 `table-only`；舊資料若帶入該值會回到一般排座模式。
- TableZone 與 AutoSeatCanvasPreview CSS 移除 table-only 專屬樣式；桌型幾何 smoke 會阻擋該選項回到 UI、CSS 或資料正規化。
- 驗證通過：`node scripts/check-table-geometry.mjs`、`npm run check:phase3-events`、`npm run check:phase4-designer-ux`、`npm run lint`、`npm run check:qa`。
- `npm run check:qa` 的 production build 成功；僅有既有 chunk size warning。
