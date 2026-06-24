# 座位圖畫布圖層順序控制任務

## 目標

使用 `.agents/agents.md` 的 `@engineer` 角色，在座位圖畫布加入可設定圖層順序的 UI 與資料模型。依使用者補充，整個實作不使用子代理或子查詢。

## 實作範圍

- 新增 `canvasLayerOrder` 狀態模型，支援桌次與場地物件共用同一份 bottom-to-top 圖層順序。
- 新增圖層 helper：正規化、加入、移除、上移、下移、移到頂層、移到底層。
- 新增/刪除桌次、建立/複製/刪除場地物件、匯入名單、自動排座套用、Undo/Redo、備份/還原流程都保留圖層順序。
- 在 `FloorPlan` 左上角加入「圖層」面板，列表上方代表最上層，提供四個排序按鈕。
- 畫布桌次與場地物件的 `z-index` 改由 `canvasLayerOrder` 計算，拖曳/縮放/旋轉時暫時提升到互動層。

## 驗證結果

- `npm run check:canvas-layer-order` 通過。
- `npm run check:canvas-undo-redo` 通過。
- `npm run check:phase1-data-integrity` 通過。
- `npm run check:phase0-state-json` 通過。
- `npm run check:portable-snapshot` 通過。
- `npm run lint` 通過。
- `npm run build` 在 sandbox 內遇到既有 Windows/Vite `spawn EPERM`，改用非 sandbox 後通過，僅有既有 bundle size warning。
- `npm run check:qa` 通過。
- 本機 Vite dev server 已啟動並以 HTTP 200 驗證：`http://127.0.0.1:5173/wedding_seat/`。

## Review

- 圖層順序的唯一真相在 app state，不放在 `FloorPlan` 本地 state，避免 Undo/Redo、備份、匯入後不同步。
- 新場地物件預設插入桌次下方，維持既有「桌子在物件上方」的直覺；使用者可在面板中改變順序。
- 新桌次與匯入/自動排座建立的桌次預設加到最上層。
- 沒有修改未分配池與無關桌型移除變更。

## Follow-up 修正

- 依使用者截圖回饋，新增場地物件與複製場地物件也必須和新增桌次一樣預設位於最上層。
- 已移除 `createVenueElement` 的 `below-tables` 插入模式，以及 `duplicateVenueElement` 的 `above-source` 插入模式。
- `scripts/check-canvas-layer-order.mjs` 已改為驗證新場地物件預設插入 visual top，並防止這兩種非頂層插入模式回到 seating state action。
- 驗證：`npm run check:canvas-layer-order`、`npm run check:qa` 均通過。
