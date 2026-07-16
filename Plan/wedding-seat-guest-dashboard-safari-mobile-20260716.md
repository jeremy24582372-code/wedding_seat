# Safari 手機賓客管理 A 方案實作任務

**目標：** 將頂層「賓客管理」頁在 `width <= 760px` 改為已選定的 A「來源群組卡片」，讓 Safari 使用者能先搜尋、篩選與維護賓客，不需水平捲動；`761px` 起完整保留既有桌面表格。

**角色：** `@mobile-designer`；行動版資訊階層、觸控尺寸與 Safari 邊界由此角色負責，資料與桌面行為不在變更範圍。

**接受稿：** `.superpowers/brainstorm/937-1784021412/content/guest-layout-options.html` 的 A 方案。

## 設計規格

- 產品型態：Local-first 婚禮賓客管理工具；既有 React/Vite 與暖白、酒紅、金色設計 token 繼續作為唯一設計系統。
- 容器模型：頁首與篩選採開放式緊湊排列；統計為四格摘要；每筆來源為一張群組卡片，座位單位是卡片內的分隔列。
- 行動版順序：頁面標題 → 搜尋／分類 → 匯入／新增 → 四項統計 → 來源群組卡片。
- 保留文案：`賓客管理`、既有說明、`顯示 x / y 筆`、搜尋提示、`全部分類`、`匯入賓客`、`新增賓客`、四項統計，以及每筆來源／分類／人數／座位單位資料。
- 保留操作：每位座位單位的 `編輯`、`複製`、`刪除` 與二次刪除確認；手機全數直接可見，不改成更多選單。
- 手機隱藏的重複入口：頁首內的 `座位圖` 次要按鈕可隱藏，因全域 `座位圖` 分頁仍保持可見與可操作。
- 視覺：沿用 `--color-*`、`--space-*`、`--radius-*`；無新圖片、漸層、圖示套件或裝飾元件。

## 實作契約

- 僅調整 `GuestDashboard.jsx`、`GuestTable.jsx`、`GuestDashboard.css` 與賓客分頁專屬的 `AppShell.css` 行動規則。
- 同一份 `rows`、同一張 table DOM 與同一組 callbacks 透過 CSS 重排；不複製賓客資料或事件流程。
- `width <= 760px`：搜尋與分類同列、兩個主要命令同列、輸入字級至少 16px、互動目標至少 44×44px、相鄰操作至少 8px。
- `width <= 760px`：桌面 table header 視覺隱藏，來源 row 重排成卡片；所有來源、分類、人數、指定桌次、座位單位與操作仍保留。
- `width <= 760px`：處理左右 safe area，頁面與卡片不得產生水平溢位。
- `width >= 761px`：現有 820px 最小寬度表格、欄位順序、篩選與按鈕配置不變。
- 不改 IndexedDB、賓客模型、匯入、分桌、備份、刪除確認邏輯或 npm dependencies。

## 驗證清單

- [x] 新增 `check:guest-dashboard-mobile` 並先取得目前版的預期 RED。
- [x] 實作 A 方案行動版頁首、篩選、統計與來源群組卡片。
- [x] 驗證搜尋、分類、匯入、新增、編輯、複製及二次刪除流程。
- [x] 驗證 375×667、390×844、430×932、760×900、761×900 與 1440×900。
- [x] 驗證手機水平溢位為 0、欄位 16px、互動目標至少 44px、相鄰操作至少 8px。
- [x] 比對接受稿 A 與實作截圖，完成至少五項 fidelity ledger 與首屏文案差異檢查。
- [x] 執行專屬 gate、`check:mobile-workspace`、桌面 UX gate、lint、build 與 `git diff --check`。
- [x] 完成獨立審查並記錄 Review Evidence。

## Review Evidence

### RED

- `npm run check:guest-dashboard-mobile` 首次執行失敗於缺少 `guest-dashboard__search-field` 與 `guest-dashboard__category-field`，證明門檻會先攔截尚未實作的 A 方案結構。

### GREEN 與瀏覽器量測

- 測試流程：隔離的本機應用程式 → 匯入 3 筆範例來源列／7 位座位需求 → 頂層 `賓客` 分頁 → 搜尋、分類與來源群組卡片維護。
- `375×667`、`390×532`、`390×844`、`430×932`、`760×900`：document 與 dashboard 水平溢位皆為 `0`；同一張 table 的 row 為 `grid` 卡片；第一張卡片 `y=331`，短視窗仍能在首屏看到。
- 上述手機尺寸：搜尋／分類字級 `16px`、高度 `44px`；命令鍵高度 `44px`；座位單位操作最小 `44×44px`，相鄰間距 `8px`；四個分頁高度至少 `44px`。
- `761×900`：row 恢復 `table-row`、table 恢復 `min-width: 820px`、頁首 `座位圖` 捷徑恢復顯示；`1440×900` 桌面表格欄位與操作維持原排列。
- 行動版隱藏重複的頁首 `座位圖` 捷徑，但全域 `座位圖` 分頁仍是 44px 直接入口。
- 搜尋 `林家代表` 與分類 `共同朋友` 都只留下 1 筆正確來源；匯入範例、新增、改名儲存、複製成「複本」、第一次刪除切換成「再按刪除」、第二次刪除完成皆通過。
- 最終瀏覽器 console error：`0`。

### Fidelity ledger

- 一致：48px 緊湊 app bar、四等分主分頁，以及酒紅 active indicator。
- 一致：標題與 `顯示 x / y 筆` 同列，手機移除重複的頁首座位圖捷徑。
- 一致：搜尋／分類同列，匯入／新增同列，新增按鈕採主要酒紅色。
- 一致：四項統計壓成單列摘要，接著立即出現來源群組卡片。
- 一致：每張卡保留來源名稱、來源型態、分類 badge、人數，以及卡片內展開的每位座位單位。
- 實作強化：接受稿用部分按鈕示意；正式版每位都直接顯示 `編輯`、`複製`、`刪除` 三個 44px 操作與二次刪除確認。
- 文案差異：正式版保留既有完整說明「搜尋與維護來源列、同行座位及目前桌次安排。」；數字使用隔離測試的 3 筆／7 位，而非接受稿示意的 52 筆／74 位。
- 接受稿證據：`C:\Users\jerem\AppData\Local\Temp\wedding-guest-concept-options-full.png`；最終實作：`C:\Users\jerem\AppData\Local\Temp\wedding-guest-dashboard-a-final-390x844.png`。

### 回歸門檻

- 通過：`npm run check:guest-dashboard-mobile`、`check:phase0-import-party`、`check:phase1-data-integrity`、`check:phase3-auto-seat-groups`、`check:mobile-workspace`、`check:phase4-designer-ux`、`check:phase5-desktop-ux`、`check:taste-ui`。
- 通過：`npm run lint`、`npm run build`、`git diff --check`。
- `vite build` 僅保留既有的大 chunk 警告，沒有 build error。

### Independent Review

- Reviewer 對本次限定檔案回報：沒有 Critical、Important 或程式碼 Minor findings。
- 確認 `<=760px` 規則、`761px` 桌面契約、具名 aria-label、二次刪除 callback 與 `data-active-tab='guests'` 選擇器均正確限縮。
- 唯一 Minor 是審查當下任務文件仍待補結果；本節與上方驗證清單已在交付前補齊，finding 已關閉。
