# 行動版貼上資料表格緊湊化

## 目標

在 760px 以下保留既有試算表式貼上與填寫流程，同時降低表格的視覺重量、橫向寬度與可視高度。761px 以上桌機版、資料列模型、貼上解析、選取與匯入 callbacks 不變。

## 核准方案

- 保留表格，不改為逐列卡片。
- checkbox 使用 44×44px 觸控包裝與 20×20px 視覺控制。
- 手機表格使用 `width: 100%`、`min-width: 548px` 與較窄欄寬。
- 資料列與輸入框維持 52px／44px，輸入字級維持 16px。
- 表格可視高度改為 `clamp(260px, 38dvh, 360px)`，捲動限於表格容器。
- 不新增 sticky 首欄、卡片 renderer、state、套件或第二套資料流程。

## 追蹤

- [x] 讀取 `@mobile-designer`、專案 context 與適用 skills。
- [x] 確認現況基線與大尺寸根因。
- [x] 取得「緊湊表格」方案核准。
- [x] 更新 focused gate 並取得 RED：缺少 checkbox touch labels。
- [x] 實作 checkbox 觸控包裝與手機表格密度調整。
- [x] 執行 focused、aggregate、lint、build 與 diff check。
- [x] 驗證 375／390／430／760／761／1440px 與互動行為。
- [x] 完成 Review 與剩餘實機邊界紀錄。

## 驗收

- 手機 checkbox 視覺為 20×20px，完整 label hit area 為 44×44px。
- 手機 table 最小寬度 548px；頁面水平 overflow 為 0，窄畫面只在 spreadsheet 內橫向捲動。
- 手機資料列 52px、cell input 44px／16px；表格高度介於 260px 與 360px。
- 開啟 modal 時仍聚焦「關閉」，不自動聚焦儲存格；Escape 後焦點回到觸發按鈕。
- 761px 與 1440px 保留既有桌機表格密度。

## Review

### 實作結果

- header 全選與資料列選取 checkbox 保留原有 input、ref、checked、onChange 與 aria-label，只增加 `label.import-guests-modal__checkbox-target`。
- 手機 checkbox label 為 44×44px、原生 checkbox 為 20×20px；checkbox cell 使用高 specificity 清除表頭 padding，沒有再被撐寬。
- 手機 table 改為 `width: 100%; min-width: 548px`，欄寬為 52／40／144／136／96／80px；表格高度為 `clamp(260px, 38dvh, 360px)`。
- 手機輸入維持 44px／16px、資料列維持約 52px，grid line 降為 1px；`contain-intrinsic-size` 同步更新為 52px，避免 50 列虛擬化捲動估算跳動。
- 資料 state、貼上解析、選取／刪除 handlers、匯入 callbacks、section 順序與 initial focus 均未改。

### TDD 與自動檢查

- RED：focused gate 回報 `ImportGuestsModal must wrap header and row checkboxes in touch-sized labels`，實際值 0、預期 2。
- GREEN：`node scripts/check-mobile-import-guests.mjs`、`check:mobile-workspace`、`check:phase4-designer-ux`、targeted ESLint、全域 lint、Vite production build 與 focused diff check 全數 exit 0。
- Build 只有既有的 >500kB chunk 提示，沒有編譯錯誤。

### Runtime 證據

| Viewport | Checkbox／Label | Row／Input | Input 字級 | Table 寬 | Spreadsheet 高 | Page overflow X |
| --- | --- | --- | --- | --- | --- | --- |
| 375×667 | 20／44px | 52.67／44px | 16px | 548px | 260px | 0 |
| 390×844 | 20／44px | 52.67／44px | 16px | 548px | 320.72px | 0 |
| 430×932 | 20／44px | 52.67／44px | 16px | 548px | 354.16px | 0 |
| 760×900 | 20／44px | 52.67／44px | 16px | 664px | 342px | 0 |
| 761×900 | 16／16px | 31／29px | 14px | 690px | 420px | 0 |
| 1440×900 | 16／16px | 31／29px | 14px | 690px | 452.81px | 0 |

- 390px 開啟時 initial focus 仍為「關閉匯入賓客窗格」、modal body `scrollTop=0`。
- 點擊 44px row label 可切換 checked；姓名／關係分類可填寫，水平滑到最右側後「人數」input 完整位於 spreadsheet 內，`scrollLeft=234/238`、page `scrollX=0`。
- Escape 關閉後 modal count=0，焦點回到「匯入賓客」；Browser console 0 error、0 warning。
- 截圖：`C:\Users\jerem\.codex\visualizations\2026\07\16\mobile-import-grid-density\mobile-import-grid-390.png`、`mobile-import-grid-390-right.png`、`mobile-import-grid-761.png`。

### 邊界

- Browser viewport 可證明 responsive geometry、焦點、橫向捲動與輸入行為；iPhone Safari 的實際軟體鍵盤與 WebKit focus zoom 仍保留為發布前實機 smoke。
- Reviewer 未發現 P0–P2 功能、無障礙、responsive 或 cascade 問題。審查提出的 P3 測試範圍缺口已修正：focused gate 現在會以平衡括號擷取 `@media (width <= 760px)`，並在該區塊內驗證 52px 表頭／資料列高度，避免桌機規則誤通過手機斷言。
- Runtime 已點擊資料列的 44px label；表頭全選沿用相同 label 結構並通過 source gate，但未額外進行獨立 browser click。真實 iPhone Safari 軟體鍵盤／手勢仍是唯一實機邊界。
- 工作樹另有 floor export、group manager 等未提交修改；本任務沒有修改或納入那些檔案。
