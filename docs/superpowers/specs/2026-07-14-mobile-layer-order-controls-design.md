# Mobile Layer Order Controls Design

## Goal

修正 760px 以下 Safari 座位圖的圖層順序面板，讓每個圖層列都能同時看見並操作「最上層、上移、下移、最下層」四個排序按鈕，並將面板標題由「圖層」改為「圖層順序」。

## Approved Design

- 採用 `@mobile-designer` 角色，修改範圍限於 760px 以下的圖層面板。
- 每個圖層項目維持單行：類型徽章、可省略的名稱、四個排序按鈕。
- 四個按鈕保留既有 Unicode 圖示、callback、disabled 狀態、title 與 aria-label，不改排序資料流。
- 每個按鈕至少 44×44px，相鄰按鈕維持 `var(--space-2)`（8px）間距。
- 375px 的窄面板以較小的非互動欄位間距與內距騰出空間；長名稱允許 ellipsis，但排序按鈕不可縮小、換列或超出圖層項目。
- 圖層清單的 grid row 必須採內容高度並靠上排列；面板高度不足時使用既有垂直捲動，不可將 44px 觸控列壓縮至更小高度。
- 僅將面板內標題改為「圖層順序」；工具列觸發按鈕仍顯示「圖層／收合圖層」，避免增加浮動工具列寬度。

## Architecture And Data Flow

`FloorPlan.jsx` 繼續呼叫既有 `onReorderCanvasLayer(item.ref, action)`，其中 `action` 仍為 `top`、`up`、`down`、`bottom`。`FloorPlan.css` 只修正 mobile media query 下的列配置，不修改 `canvasLayerOrder`、IndexedDB、桌次、場地物件、undo/redo 或桌面版樣式。

## Failure Handling

最上層與最下層項目延續既有 disabled 狀態。長名稱使用既有 ellipsis；不新增捲動方向、手勢或替代排序路徑。

## Verification Contract

- `check:mobile-workspace` 必須先以舊實作失敗，再以新實作通過。
- `check:canvas-layer-order` 驗證四種排序動作未回歸。
- `lint` 與 production `build` 必須通過。
- Browser 驗證 375、390、430、760、761px；760px 以下每列四個按鈕都在列內、44×44px、相鄰至少 8px、頁面無水平溢位，761px 保持桌面邊界。

## Self-Review

- 無資料模型、持久化、匯出或新增依賴變更。
- 無桌面版重設計；761px 邊界列入驗證。
- 文案、觸控尺寸與間距均符合 `@mobile-designer` 約束。
