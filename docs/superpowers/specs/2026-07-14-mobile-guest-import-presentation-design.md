# 行動版匯入賓客呈現設計

## 目標

改善 `ImportGuestsModal` 在 760px 以下的 Safari 手機體驗：開啟時停留在視窗最上方且不喚起鍵盤，並在完整保留既有資訊順序與內容的前提下，降低垂直壅擠、提升觸控可用性與表格操作清晰度。

## 核准範圍

- 原始區塊順序固定為：`需要的資料欄位` → `Google Sheets 匯入／Excel／CSV` → `貼上資料`。
- 所有區塊預設展開；不新增收合、頁籤、步驟流程或來源切換器。
- 不改匯入解析、欄位契約、50 列草稿、Google Sheets／檔案 callback、party model、IndexedDB 或資料寫入流程。
- 760px 以下套用專屬手機呈現；761px 以上保留現有桌機版。
- 不新增 npm 相依套件。

## 現況與根因

`ImportGuestsModal` 將 `firstCellRef` 傳入 `useDialogFocusScope` 作為初始焦點。共用 focus scope 在下一個 animation frame 聚焦第一列姓名輸入框；全域 `useMobileVisualViewport` 收到 `focusin` 與鍵盤造成的 Visual Viewport resize 後，又對該欄位呼叫 `scrollIntoView()`。因此 iPhone Safari 會開啟鍵盤並把 modal body 捲到位於第三區的表格。

行動版樣式目前僅在 1020px 以下把桌機三欄改為單欄，仍保留桌機卡片內距、完整欄位卡、兩組 URL 工具、560px paste 最小高度、420px spreadsheet 最小高度，以及垂直堆疊的頁尾按鈕，沒有 760px 以下的密度與觸控契約。

## 互動設計

### 初始焦點

- 新增明確的 `closeButtonRef`，將它傳入 `useDialogFocusScope`。
- 開啟 modal 後，初始焦點落在 header 的「關閉」按鈕；modal body 的 `scrollTop` 保持 `0`，`data-mobile-keyboard-open` 不出現。
- 保留 Tab／Shift+Tab containment、最上層 Escape 與關閉後回到原「匯入賓客」觸發按鈕的既有契約。
- 移除只為自動聚焦存在的 `firstCellRef`；`activeRowIndexRef` 仍以 `0` 初始化，因此使用者直接貼上時仍從第一列開始，資料行為不變。
- 使用者實際點擊 URL 或表格欄位後，Safari 才能開啟鍵盤；Visual Viewport 邏輯繼續把該欄位捲入可視區。

### 內容順序

- DOM、視覺與鍵盤順序保持一致，不使用 CSS `order`、grid area 重排或條件式重複元件。
- `requirements`、`sheets`、`paste` 三個 section 仍各渲染一次，順序與現況相同。
- Apps Script URL、Excel／CSV、公開 Google Sheets URL 的內部順序與 callback 保持不變。

## 手機版面設計

### Modal 框架

- 在 `@media (width <= 760px)` 使用 Visual Viewport 與 safe-area 已提供的 app-level modal 幾何。
- panel 佔滿可用寬高，使用較小圓角；header 與 footer 留在可捲 body 外，避免操作按鈕被長內容推走。
- body 是唯一主要垂直捲動容器，頁面本身不得產生水平捲動。

### Header

- 保留 kicker、標題、說明與關閉文字。
- 改為緊湊的標題區：375–430px 使用 16px 內距，標題與 44×44px 關閉按鈕同一列，說明位於下一列。
- 不縮小到低於現有可讀性標準；關閉按鈕保留明顯 `:focus-visible`。

### 需要的資料欄位

- 保留摘要與四個欄位說明，移除桌機式的大面積留白。
- 每個欄位卡改為緊湊資訊列，內距 12px、列間距 8px；名稱、必填狀態與說明仍完整顯示。
- 375–559px 單欄；560–760px 可在同一 section 內採兩欄、row-major 順序，DOM 順序不變。

### Google Sheets／Excel／CSV

- 保留原本的 Apps Script、Excel／CSV、公開 Sheets 三段順序與所有說明文字。
- URL input 至少 44px 高，手機 computed font-size 固定 16px。
- 每組 action 使用相同視覺層級與至少 8px 間距；在可容納時採兩欄，窄寬度可自然換行，但不可重新排列按鈕順序。
- 巢狀 `external-import` 使用較淡分隔線與 12px 內距，不再形成視覺上過厚的第二張大卡。

### 貼上資料

- 保留 section title、paste summary、parse status、row toolbar、spreadsheet 與錯誤訊息的現有順序。
- 移除手機版固定 `min-height: 560px`；spreadsheet 使用受控高度，讓使用者在區塊內捲動資料列，而 footer 始終可見。
- 表格仍是直接貼上目標，保留內部橫向捲動；不把欄位改成卡片表單。
- 手機列高與 editable cell 至少 44px；checkbox 使用 44×44px hit area。欄位間提供清楚視覺間隔，避免連續 29px 輸入框造成誤觸。
- 表頭、checkbox／列號區在內部捲動時保持可辨識；名稱、關係分類、桌次與人數欄順序不變。
- row toolbar 按鈕至少 44px，維持 `新增 10 列` → `減少 10 列` → `範例資料` → 條件式刪除的原順序。

### Footer

- 375–760px 使用兩欄 grid，順序固定為左側「取消」、右側「匯入全部表格資料」。
- 兩個按鈕至少 44px 高、間距至少 8px，並包含底部 safe-area padding。
- 錯誤狀態不改變 footer 順序或推動 footer 離開可視區。

## 桌機與資料邊界

- 761px、1020px 與 1440px 不套用新的手機密度規則；現有三欄桌機版、表格寬度與 header/footer 呈現保持不變。
- JSX 只新增關閉按鈕 ref／移除第一格 initial-focus ref，不更改 import handlers、draftRows、validation、file parsing 或 callback signatures。
- 所有 UI 文案維持繁體中文且不更名既有 control IDs／ARIA labels。

## 錯誤與邊界處理

- Google Sheets、公開 URL、Excel／CSV 與貼上驗證錯誤沿用現有 state 與文案。
- 外部匯入 busy／disabled 狀態保留，手機樣式需讓 disabled 狀態仍可辨識。
- 375px 不得裁切 footer 標籤；760px 與 761px 必須清楚切換，不允許 fractional breakpoint 漂移。
- 真實 iPhone Safari 軟體鍵盤仍是最終 WebKit smoke boundary；Chromium mock 只驗證 focus、Visual Viewport 與 scroll 資料流。

## 驗證設計

### TDD 守門

1. 先新增精準 gate，要求 ImportGuestsModal 使用 `closeButtonRef` 作為 initial focus，禁止 `initialFocusRef: firstCellRef`。
2. Gate 明確驗證 JSX section index：requirements < sheets < paste，且每個 section 只出現一次。
3. Gate 檢查 760px 手機 CSS 的 panel、header、body、section、URL input、spreadsheet、toolbar 與 footer 契約。
4. 先執行並確認因缺少新契約而 RED，再做最小 JSX／CSS 變更取得 GREEN。

### Runtime

- 375×667、390×844、430×932、760×900：開啟後 active element 是關閉按鈕、body `scrollTop=0`、鍵盤旗標不存在、頁面水平溢位為 0。
- 實際點第一列姓名欄後：欄位取得焦點，mock Visual Viewport 縮小時仍可見，表格內部可橫向／縱向捲動。
- 量測關閉、URL、各 action、row toolbar、checkbox hit area、table input 與 footer 控制不小於 44px；相鄰 action 間距不小於 8px。
- Escape 關閉 modal、焦點回到原匯入按鈕；行動「更多」sheet 保持開啟。
- 761×900 與 1440×900：桌機三欄、初始頂部位置、無新手機 footer/grid 樣式。
- 產出 390px、760px 與 761px 截圖，確認原順序、首屏與水平溢位。

### 命令

- `npm run check:phase4-designer-ux`
- `npm run check:mobile-workspace`
- `npm run lint`
- `npm run build`
- `git diff --check`

目前工作樹的 `check:mobile-workspace` 同時含另一項尚未完成的行動快照匯入對話框守門；執行時必須先比對基線，將本任務結果與該既有 RED 分開記錄，不得為了讓 gate 變綠而實作或刪除不在本規格內的快照功能。

## 非目標

- 不重排、收合、刪除或簡化任何匯入內容。
- 不建立新的 mobile-only ImportGuestsModal 或第二套狀態／事件流程。
- 不修改桌機資訊架構、匯入資料模型、持久化、快照匯入或行動快照選擇器。
- 不部署或觸發正式環境建置。
