# 手機匯出選擇視窗設計規格

## 背景與根因

寬度 760px 以下的「更多工具」以可捲動 sheet 顯示單一 `Toolbar`。目前「匯出」仍沿用桌機用的絕對定位 `role="menu"`，選單從右欄按鈕下方向下延伸，會超出 Safari 可見區並產生水平捲動。

## 核准方案

手機版改用獨立、置中的「選擇匯出格式」modal；761px 以上桌機維持既有下拉選單。

- Modal 由 `App` 根層控制，避免被「更多工具」sheet 的 `transform` 與 `overflow` 裁切。
- 保留單一 `Toolbar`、既有匯出 callbacks、按鈕 ID、新手引導 target 與匯出資料契約。
- 選項依「資料檔案」、「列印」、「桌次圖」分組，使用兩欄觸控按鈕。
- 選擇項目時先關閉選擇視窗，再同步呼叫原本匯出 callback；桌次圖格式仍開啟既有預覽視窗。
- 關閉按鈕、遮罩點擊與 Escape 都只關閉最上層 modal；關閉後焦點回到「匯出」。

## 行動與無障礙契約

- 只在寬度 760px 以下啟用；761px 以上不渲染手機 modal。
- 使用 `role="dialog"`、`aria-modal="true"`、可讀標題與 `useDialogFocusScope()`。
- 沿用 `data-mobile-modal="true"` 的 Visual Viewport、安全區與虛擬鍵盤定位。
- 每個操作至少 44×44px，相鄰操作至少 8px，內容不得造成水平頁面捲動。
- 所有文字使用繁體中文，所有顏色、間距、圓角與陰影沿用既有 CSS Token。

## 範圍

- 新增 `src/components/ExportOptionsDialog.jsx` 與 `src/components/ExportOptionsDialog.css`。
- 修改 `src/App.jsx`、`src/components/Toolbar.jsx` 與 `scripts/check-mobile-workspace.mjs`。
- 不修改 IndexedDB、活動、座位、匯出格式、桌次圖預覽或桌機工作流程。
- 不新增 npm 相依套件。

## 驗收

- 手機點選「匯出」後，獨立選擇視窗立即出現，原本向下延伸的選單不再出現。
- 七個既有匯出選項皆可執行，PNG 與完整快照的新手引導 target 保持可用。
- Escape、關閉與遮罩點擊可返回「更多工具」，焦點回到「匯出」。
- 375、390、430、760px 無水平溢位；761px 維持桌機下拉選單。
- `check:mobile-workspace`、`check:phase4-designer-ux`、lint 與 build 通過。

