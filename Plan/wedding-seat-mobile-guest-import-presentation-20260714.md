# 行動版匯入賓客呈現改善任務

## 目標

在 760px 以下改善 `ImportGuestsModal` 的焦點、密度、觸控與表格呈現，同時完整保留「欄位需求 → Google Sheets／Excel → 貼上資料」的既有順序與資料流程。

## 核准決策

- 採用專屬手機版排版，不只縮小字體與留白。
- 開啟時初始焦點改為「關閉」，不得聚焦第一列姓名欄或喚起鍵盤。
- 所有 section 與內容預設展開，不使用重排、收合、頁籤或步驟流程。
- 761px 以上桌機版與所有 import callbacks／資料契約不變。

## 追蹤

- [x] 讀取 `@mobile-designer`、專案 context、KB Safari contract 與相關 lessons。
- [x] 檢視參考截圖、ImportGuestsModal JSX／CSS、focus scope 與 Visual Viewport 資料流。
- [x] 確認自動鍵盤與跳轉根因。
- [x] 比較純密度調整、專屬手機排版與寬度分級方案。
- [x] 取得保留原順序的方案核准。
- [x] 建立正式設計規格。
- [ ] 完成規格自我檢查與使用者書面審閱。
- [ ] 建立 TDD implementation plan。
- [ ] 新增精準守門並取得 RED。
- [ ] 實作 initial-focus 與手機 CSS，取得 GREEN。
- [ ] 驗證 375／390／430／760／761／1440px、focus、keyboard、touch target 與 overflow。
- [ ] 執行 focused gates、lint、build、diff check 與 Reviewer。
- [ ] 在 Review 記錄證據與基線限制。

## 預定修改範圍

- `src/components/ImportGuestsModal.jsx`
- `src/components/ImportGuestsModal.css`
- `scripts/check-phase4-designer-ux.mjs`
- 視現有未提交 mobile gate 狀態，僅在不碰觸另一項快照匯入 RED 的前提下修改 `scripts/check-mobile-workspace.mjs`。

## 驗證矩陣

| 範圍 | 驗證 |
| --- | --- |
| 初始焦點 | 關閉按鈕、body scrollTop 0、無鍵盤旗標 |
| 資訊架構 | requirements → sheets → paste；各一次且全部展開 |
| 手機密度 | 緊湊 header／section／footer，無固定 560px paste 高度 |
| 觸控 | action、URL、toolbar、checkbox hit area、cell、footer ≥44px |
| 捲動 | body 垂直捲、spreadsheet 內部橫／縱捲、頁面水平溢位 0 |
| 焦點返回 | Escape 關閉並回到原匯入按鈕 |
| 桌機 | 761px 與 1440px 保持現有三欄與資料流 |
| 品質 | focused gates、lint、build、diff check、截圖與量測 |

## Review

實作完成後在此記錄 RED／GREEN 命令輸出、各 viewport 量測、截圖路徑、Reviewer findings、`check:mobile-workspace` 基線差異及真實 iPhone Safari smoke 邊界。
