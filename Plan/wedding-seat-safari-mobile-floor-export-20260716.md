# Safari 行動版桌次圖匯出介面優化任務

## 目標

依 `@mobile-designer` 規範，將共用的桌次圖 PDF／SVG／PNG 預覽在 `width <= 760px` 與短螢幕粗指標橫向改為「設定匯出版面 → 預覽與匯出」兩步驟；維持桌機互動、七個匯出入口、匯出資料契約與 IndexedDB 不變。

## 實作契約

- 行動流程只有一個垂直捲動區；header、步驟列、footer 固定可見，放大預覽的水平捲動只存在預覽容器。
- 所有行動控制至少 `44 × 44px`，相鄰控制至少 `8px`，沿用既有 safe-area、Visual Viewport 與設計 token。
- 手機以原生選單選取姓名、桌子或場地物件，再用方向鍵每次微調 `1mm`；桌機保留 SVG 直接拖曳。
- PDF 在同一次點擊內同步 `window.open()`；PNG 顯示忙碌狀態且鎖定返回／關閉／重複提交；SVG／PNG 只回報已交由瀏覽器處理。
- 保留檔名、MIME、layout signature、renderer、artifact schema、設定儲存與 override 流程。
- 不新增 npm 套件；不安裝或使用 Playwright WebKit。
- 依使用者後續範圍調整，不執行實際下載、列印或產出檔案內容 smoke；僅驗證介面狀態、純函式與既有資料契約。

## 執行清單

- [x] 讀取 `@mobile-designer`、專案 context、Safari 行動畫布契約與適用 UI／React／測試技能。
- [x] 建立任務紀錄與 Review 區段。
- [x] 將過期的背景圖／拆分新人名稱測試斷言對齊目前 canonical renderer，恢復基線綠燈。
- [x] 實作 `mobileWorkspace` 與短橫向判定、兩步驟版面、焦點與單一捲動模型。
- [x] 實作行動版物件選取與 `1mm` 方向微調，桌機拖曳保持不變；受既有全域偏移限制、無法實際移動 1mm 的方向會停用並顯示原因。
- [x] 實作 PDF popup、PNG 忙碌鎖定、SVG／PNG 狀態與錯誤重試回饋。
- [x] 延後釋放 PNG／SVG Object URL，並以 `finally` 清理失敗路徑的暫時 anchor／Object URL。
- [x] 新增 `check:mobile-floor-export` 並納入 `check:qa`。
- [x] 執行所有指定 focused gates、lint、build 與 `git diff --check`；`check:qa` 僅因既有且不屬本任務的 Phase 10 文件缺漏而失敗。
- [x] 以既有 Chrome 驗證行動／桌機寬度邊界、焦點、溢位、stale 與匯出狀態；不測實際產出檔案。
- [x] 完成獨立 Reviewer 複核並補齊 Review 證據。

## Review

### 實作結果

- `FloorDesignExportModal` 在 `mobileWorkspace` 或短螢幕粗指標橫向使用兩步驟流程，固定 header／步驟列／footer，內容維持單一垂直捲動；預覽放大只在預覽容器水平捲動。
- 行動版改用原生選單與 44px 方向鍵調整姓名、場地物件與 aligned-grid 桌次；桌機仍使用原本直接拖曳。
- PDF 主動作同步開啟列印畫面；PNG 產生期間鎖定導覽與關閉；SVG／PNG 以瀏覽器接手訊息回饋，錯誤可重試且視窗不自動關閉。
- 保留舊版 layout model、設定精度與 override storage key 語意。唯一限制全域偏移的最底桌若向上微調會被既有 offset 抵銷，該方向改為停用並引導降低「桌子上下偏移」，避免寫入無視覺效果的資料。

### 驗證證據

- 已通過：`check:mobile-workspace`、`check:mobile-floor-export`、`check:phase4-designer-ux`、`check:phase4-export-contract`、`check:floor-design-layout`、`check:floor-design-export`、`check:floor-pdf-layout`、`check:floor-pdf-renderer`、`check:taste-ui`、`lint`、`build`、`git diff --check`。
- `check:mobile-floor-export` 涵蓋唯一 offset limiter、差距小於 1mm 的 near tie、同高 tie、非 limiter 精確 1mm、底界停用、重開位置一致，以及設定與 storage key 不變。
- `check:qa` 內本任務與其餘執行項目皆通過，最後只因缺少既有 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` 而由 Phase 10 public final QA 回報失敗；未建立無關 release artifact。
- Chrome UI 檢查涵蓋 375／390／430／760 行動寬度與 761 桌機邊界；短橫向 coarse-pointer 分支以 media query 與 focused gate 檢查。未安裝或使用 WebKit，未執行實際下載／列印／檔案內容測試。
- 獨立 Reviewer 重抓最終檔案後重跑雙桌 repro、focused gates、lint、build 與 aggregate QA，確認變更範圍內無 P0／P1。
- 狀態：**已準備 Safari smoke**；尚未宣稱真實 iPhone Safari 已驗證。

### 剩餘風險

- 真實 iPhone Safari 的直向／橫向、分頁／主畫面模式與連續匯出仍需人工 smoke。
- 現有匯出 SVG 仍以相對 URL 參照背景 artwork；因此離線開啟 SVG，以及由該 SVG rasterize 的 Safari PNG，可能無法帶入背景。這是既有 renderer／輸出內容風險，本任務依契約與最新測試範圍不修改、不宣稱已驗證。
- `openPrintDocument()` 若已開 popup、但 `document.write()` 等初始化步驟罕見地拋錯，空白 popup 不會自動關閉；呼叫端仍會顯示可重試錯誤。Reviewer 分級為 P2，留待後續小型 cleanup。
- Production build 保留既有大於 500kB chunk 警告，與本次介面修改無直接關係。
