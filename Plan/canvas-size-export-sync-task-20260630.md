# 座位圖畫布尺寸同步匯出修正

## Scope
- 使用 `.agents/agents.md` 的 `@designer` 邊界：保留桌機工作流、既有婚禮桌次圖視覺語言。
- 正式桌次圖 PDF / PNG / SVG 共用同一份 floor-design export layout model。
- PNG 實際像素尺寸同步目前畫布設定的 `canvasWidth x canvasHeight`。
- SVG / PDF 使用同一長寬比的 export frame，不再固定 A4 portrait。
- 保留 `buildLegacyFloorPrintHTML()` 的固定 `1850 x 2400` 行為。

## Checklist
- [x] 讀取 agent/context 與相關專案知識庫。
- [x] 確認根因：source canvas 已變，但 page/viewBox/raster size 固定。
- [x] 實作動態 export page/content frame/layout signature。
- [x] 串接 PNG raster size 與 PDF/SVG 動態頁面。
- [x] 更新 focused checks 覆蓋 `1850x2400`、`2560x1440`、`2400x2400`。
- [x] 執行指定驗證。
- [x] 補上 review evidence。

## Review Evidence
- `npm run check:floor-design-layout`：通過。
- `npm run check:floor-design-export`：通過。
- `npm run check:floor-pdf-renderer`：通過。
- `npm run check:phase4-export-contract`：通過。
- `npm run check:phase4-designer-ux`：通過。
- `npm run lint`：通過。
- `npm run check:qa`：通過；Vite production build 僅保留既有 chunk size warning。
- Browser CDP verification：Chrome 與 Edge 均確認 `2560x1440` artifact 的 SVG `viewBox` 為 `0 0 297 167.063`、`data-source-canvas="2560x1440"`，PNG IHDR metadata 為 `2560x1440`。
