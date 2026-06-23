# 座位圖畫布撤銷/重做修正任務

## 背景

使用 `@engineer` 角色處理座位圖畫布編輯行為。現況的 undo/redo 只快照部分座位欄位，無法完整涵蓋畫布上的桌位座標、場地元素與畫布工作設定。

## 需求

1. 座位圖上的「撤銷」必須能還原畫布上的編輯動作。
2. 將原本工具列「編輯」區移到畫布內「操作說明」右邊。
3. 畫布內只保留「撤銷」與「重做」兩個圖示按鈕，文字以 `aria-label` / `title` 提供，不在按鈕中顯示。

## 實作規格

- undo/redo 快照改為涵蓋 restore-grade 座位狀態：賓客、桌次、桌位座標、未分配、party rows、群組、排座規則、鎖定與場地元素。
- undo/redo 快照另外保存 `workspaceSettings.floorPlan`，涵蓋畫布尺寸、縮放、格線、輔助線、鎖定與格線大小。
- `Toolbar` 不再渲染「編輯」群組。
- `FloorPlan` 在「操作說明」按鈕右側渲染 icon-only undo/redo 按鈕。
- 保留鍵盤快捷鍵 `Ctrl+Z` / `Ctrl+Shift+Z`。

## 驗證計畫

- 新增 focused smoke：檢查 undo snapshot coverage 與 UI wiring。
- 執行 `npm run lint`。
- 執行相關座位/畫布 focused checks。
- 視情況執行 `npm run build` 或 `npm run check:qa`。

## Review

- 已將 undo/redo 快照擴充到 restore-grade 座位狀態與 `workspaceSettings.floorPlan`，讓畫布上的桌位座標、場地元素與畫布設定可透過撤銷/重做還原。
- 已將工具列「編輯」群組移除，改在 `FloorPlan` 的「操作說明」右側放置 icon-only「撤銷 / 重做」兩個按鈕，並保留 `aria-label` / `title`。
- 已調整場地元素拖曳流程，拖曳中只更新本地位置，放開指標時才提交一次狀態更新，避免單次拖曳產生大量 undo 歷史。
- 先前已執行並通過：`npm run check:canvas-undo-redo`、`npm run lint`、`npm run check:phase4-designer-ux`、`npm run check:qa`。依使用者後續指示，未再追加驗證。
