# 自動排座右側畫布預覽實作紀錄

## 目標

將「自動排座規則」Modal 右側由建議移動清單優先，調整為「套用後座位圖」唯讀預覽，讓使用者在正式套用前直接看見桌次與座位分布。

## 不可退讓契約

- 維持 preview-first：產生預覽不得修改正式 state。
- 預覽資料來源只使用 `preview.plan.nextState`。
- 不修改 `createAutoSeatPreview()`、`applyAutoSeatPlan()`、Firebase schema、10-seat hard limit。
- 不把完整 `FloorPlan` 嵌入 Modal，避免註冊 DnD、桌次拖拉、改名或刪除行為。
- 保留摘要、無法安排原因與完整移動明細。
- 避開目前工作樹中既有的樓面輸出修改檔案。

## 實作方案

1. 新增專用 `AutoSeatCanvasPreview`：
   - 使用 SVG 呈現舞台、桌次、每桌 10 個座位與套用後人數。
   - 提供放大、縮小與重置控制，放大後可在預覽區捲動檢視。
   - 每個已安排座位直接顯示賓客姓名。
   - 使用 `preview.plan.nextState.tablePositions`，缺少位置時才使用 `defaultTablePosition()`。
   - 本次建議安排座位用深玫瑰高亮。
   - 新增桌次使用不同輪廓標示。
   - 自動依實際桌位範圍裁切 viewBox，避免大量空白造成縮圖過小。
2. 重整 `AutoSeatPreview`：
   - 摘要置頂。
   - 畫布預覽成為主要內容。
   - 新增桌次、無法安排原因與移動明細放入次要資訊區。
3. 更新 Modal CSS：
   - 右側寬度增加。
   - 預覽畫布保持桌機可讀性。
   - 明細使用可展開區塊，避免重新形成長清單主畫面。

## 驗收條件

- [x] 尚未產生預覽時，右側清楚說明會顯示套用後座位圖。
- [x] 產生預覽後，右側顯示舞台、桌次、座位、姓名與桌位人數。
- [x] 預覽圖可放大、縮小、重置，並可在放大後捲動檢視。
- [x] 本次建議移動座位與新增桌次有清楚視覺標示。
- [x] 摘要數字與 `preview.summary` 一致。
- [x] 無法安排原因與移動明細仍可查看。
- [x] 可安排成功時不顯示額外綠色提示列。
- [x] 關閉或取消 Modal 不改動正式座位。
- [x] `npm run check:phase3-auto-seat-groups`、`npm run lint` 通過。
- [ ] 最終版 `npm run build` 未重跑；第一次版本已通過 production build，後續縮放／姓名修改的沙箱外執行未獲允許。
- [x] 使用者完成 Desktop Browser 視覺驗證並確認沒問題。

## 進度

- [x] 讀取專案契約、知識庫與相關技能。
- [x] 完成架構選擇：專用唯讀 SVG，不重用完整 FloorPlan。
- [x] 實作元件與樣式。
- [x] 執行自動化驗證。
- [x] 完成 Desktop Browser 視覺驗證。

## Review

- 右側現在以 `preview.plan.nextState` 呈現唯讀畫布，不會註冊正式畫布的 DnD、拖桌、改名或刪除行為。
- 已安排座位直接顯示姓名；本次建議安排座位以深玫瑰標示；新增桌次使用金色虛線輪廓。
- 預覽提供 100% 至 250% 放大、縮小與重置控制，放大後可在畫布區捲動檢視。
- 成功安排時不顯示額外綠色提示列；只有存在 blocked 項目時才顯示無法安排原因。
- 驗證通過：`npm run lint`、`npm run check:phase3-auto-seat-groups`、`git diff --check`，並由使用者完成桌機畫面驗證。
- 依使用者要求，本次不回寫知識庫。
