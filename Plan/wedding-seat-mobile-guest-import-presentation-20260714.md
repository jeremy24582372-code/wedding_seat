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
- [x] 完成規格自我檢查與使用者書面審閱。
- [x] 建立 TDD implementation plan。
- [x] 新增精準守門並取得 RED。
- [x] 實作 initial-focus 與手機 CSS，取得 GREEN。
- [x] 驗證 375／390／430／760／761／1440px、focus、keyboard、touch target 與 overflow。
- [x] 執行 focused gates、lint、build、diff check 與 Reviewer。
- [x] 在 Review 記錄證據與基線限制。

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
| 桌機 | 761px 退出 mobile layer 並沿用既有 tablet 單欄；1440px 保持現有三欄與資料流 |
| 品質 | focused gates、lint、build、diff check、截圖與量測 |

## Review

### 實作結果

- 初始焦點由第一列姓名 input 改為 header 的「關閉」按鈕；第一列不再持有 autofocus ref，`activeRowIndexRef`、貼上、解析、validation 與 import callbacks 未改。
- 760px 以下加入單欄 presentation layer、safe-area padding、緊湊 section、44px actions／checkbox／cell、16px URL 與表格輸入、contained spreadsheet scrolling、兩欄 footer；560–760px 的欄位說明採兩欄。
- DOM、視覺與鍵盤順序仍為 `需要的資料欄位 → Google Sheets／Excel／CSV → 貼上資料`，三區各一份且預設展開，沒有 `order`、收合、頁籤或第二套 mobile state flow。

### TDD 與品質證據

- Focus/order RED：`missing const closeButtonRef = useRef(null)`；修正後 `Mobile import guests presentation smoke passed.`。
- CSS RED：`missing @media (width <= 760px)`；修正後 focused、`check:phase4-designer-ux`、`check:mobile-workspace` 全部 GREEN。
- Reviewer Safari RED：表格 input 缺少 `font-size: 16px`；加入 focused assertion 與 mobile CSS 後 GREEN，runtime computed style 在 375／390／430／760px 均為 `16px`，761／1440px 保留原本 `14px`。
- Fresh gates：focused smoke、兩個 aggregate gates、`eslint .`、`vite build` 皆 exit 0；build 只有既有 >500kB chunk 提示，沒有編譯失敗。
- Browser console：0 error、0 warning。4173／4174 QA server 均已停止且 port 無 listener。

### Viewport 證據

| Viewport | 呈現 | Body columns | 欄位說明 | 最小 action 高度 | Input 字級 | Overflow X | 初始／返回焦點 |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
| 375×667 | mobile | 333px | 1 欄 | 44px | 16px | 0 | 關閉／匯入賓客 |
| 390×844 | mobile | 348px | 1 欄 | 44px | 16px | 0 | 關閉／匯入賓客 |
| 430×932 | mobile | 388px | 1 欄 | 44px | 16px | 0 | 關閉／匯入賓客 |
| 760×900 | mobile | 710px | 2 欄 | 44px | 16px | 0 | 關閉／匯入賓客 |
| 761×900 | 既有 tablet | 703px | 1 欄 | 原值 30px | 原值 14px | 0 | 關閉／匯入賓客 |
| 1440×900 | 既有 desktop | 263／320／735px | 1 欄 | 原值 30px | 原值 14px | 0 | 關閉／匯入賓客 |

- 390px 開啟時 body `scrollTop=0`、active element 為非文字輸入的「關閉」按鈕；主動點第一列姓名後才進入 input，body 捲到 1050、頁面仍 `scrollY=0`／overflow X=0。
- 390px Escape 後 modal count=0，active element 回到「匯入賓客」。窄手機 spreadsheet 同時具有內部水平與垂直捲動；760px 可完整容納 624px 表格，因此不製造不必要的水平捲軸。
- 截圖：`C:\Users\jerem\.codex\visualizations\2026\07\14\019f5fdb-c202-7ad0-a315-8d90715d3190\mobile-import-guests\mobile-import-{375,390,430,760,761,1440}.png`。

### Reviewer 與邊界

- Reviewer 無剩餘 blocking finding；確認 760px range syntax 不外溢到 761px，1440px 三欄與資料流保持不變。
- Chromium 可證明沒有初始文字焦點、viewport 不縮小與 modal body 從頂部開啟；iOS 軟體鍵盤與 Safari toolbar 仍需真實 iPhone 做最後 smoke，這是本機自動化邊界。
- 工作樹原先已有共享 `useDialogFocusScope`／Visual Viewport 未提交整合；本任務只在其上改 initial target 與 mobile presentation，production source 未 stage／commit，避免混入其他任務的 dirty diff。
