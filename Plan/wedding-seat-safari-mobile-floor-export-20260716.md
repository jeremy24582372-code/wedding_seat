# Safari 行動版桌次圖匯出介面優化任務

## 目標

依 `@mobile-designer` 規範，保留共用桌次圖 PDF／SVG／PNG 的「設定匯出版面 → 預覽與匯出」兩步驟，並將手機預覽改成可直接在圖上選取／拖移、空白平移與雙指縮放；100% 代表完整適合畫面，桌機互動、七個匯出入口、匯出資料契約與 IndexedDB 不變。

## 實作契約

- 預覽步驟的 header、步驟列、縮放列與 footer 固定可見；preview stage 取得剩餘高度，modal body 不捲動，放大後的雙向捲動只存在 preview stage。
- 所有行動控制至少 `44 × 44px`，相鄰控制至少 `8px`，沿用既有 safe-area、Visual Viewport 與設計 token。
- 手機採 selection-first：按下物件立即選取，同一手勢超過 `6px` 後開始拖移；空白處單指平移，第二指改為以中點為錨點的縮放。桌機保留既有直接拖曳與手動調整面板。
- 手機 DOM 不渲染模式／桌距／碰撞摘要、風險卡、物件選單、方向鍵或座標；保留一行「可拖移：姓名、桌子、物件」提示，並以單一「重設」按鈕展開姓名／桌子／物件三個重設動作。
- 手機 `100%` 是完整 fit，使用 ResizeObserver、頁面比例與明確像素寬高計算；縮放範圍 `100%–250%`，新預覽與「完整」均回到 fit。
- 高頻手勢只更新 refs 與暫時 DOM transform，`pointerup` 才沿用既有 override 流程重建並持久化一次；取消、stale、切換步驟、開始匯出與卸載時回滾。
- PDF 在同一次點擊內同步 `window.open()`；PNG 顯示忙碌狀態且鎖定返回／關閉／重複提交；SVG／PNG 只回報已交由瀏覽器處理。
- 保留檔名、MIME、layout signature、renderer、artifact schema、設定儲存與 override 流程。
- 不新增 npm 套件；不安裝或使用 Playwright WebKit。
- 依使用者後續範圍調整，不執行實際下載、列印或產出檔案內容 smoke；僅驗證介面狀態、純函式與既有資料契約。

## 執行清單

- [x] 讀取 `@mobile-designer`、專案 context、Safari 行動畫布契約與適用 UI／React／測試技能。
- [x] 建立任務紀錄與 Review 區段。
- [x] 將過期的背景圖／拆分新人名稱測試斷言對齊目前 canonical renderer，恢復基線綠燈。
- [x] 實作 `mobileWorkspace` 與短橫向判定、兩步驟版面、焦點與單一捲動模型。
- [x] 完成第一版行動兩步驟、狀態回饋與 focused gate，作為本輪直接操作修正的基線。
- [x] 實作 PDF popup、PNG 忙碌鎖定、SVG／PNG 狀態與錯誤重試回饋。
- [x] 延後釋放 PNG／SVG Object URL，並以 `finally` 清理失敗路徑的暫時 anchor／Object URL。
- [x] 新增 `check:mobile-floor-export` 並納入 `check:qa`。
- [x] 依使用者修正更新任務契約與 Knowledge Manager lesson。
- [x] 移除手機 nudge state／helper／DOM／dead CSS，桌機 manual-adjust 保留。
- [x] 實作 fit 幾何、明確紙張尺寸與 `100%–250%` 縮放。
- [x] 實作專用 preview gesture controller、selection overlay、單次 commit 與 rollback。
- [x] 重寫 `check:mobile-floor-export`，涵蓋 fit、hit、drag、pan、pinch、rollback、clamp 與桌機回歸。
- [x] 執行 focused gates、lint、build、`check:qa` 與 `git diff --check`；不觸發實際下載、列印或輸出檔案。
- [x] 使用 Chrome Browser 驗證行動／桌機邊界，短橫向 coarse-pointer 分支由 focused gate 補足；不安裝或使用 WebKit。
- [x] 完成獨立 Reviewer 複核並更新本 Review。

## Review

### 2026-07-20 兩模式桌子調整與精簡重設（完成）

- [x] @designer：讓 source-position 與 aligned-grid 全面共用 tableOverrides，同步桌機、手機、PDF、PNG、SVG。
- [x] @designer：桌機拖桌改用共用 stored/visible 座標解析，避免整體 Y 位移重複套用。
- [x] @mobile-designer：加入單行提示與不佔畫布配置高度的三分類重設 disclosure。
- [x] @mobile-designer：限定手機 Safari 預覽修正新人名稱基線，不改輸出 artifact。
- [x] 完成 focused gates、lint、build、760／761 邊界與 Browser 視覺驗證。

- 兩種排列模式的 override、clamp、layout signature、獨立 storage key，以及 PDF／SVG／PNG 共用調整後 artifact 均有 focused gate 覆蓋；AppState 不會被視覺調整回寫。
- Browser 實測 375×667：提示 16px 單行、工具列約 81px、控制與重設動作皆 44px、無水平溢位；選單預設隱藏，展開不超出預覽，Escape 僅關閉選單並將焦點還給「重設」。
- Browser 實測 761×900：source-position 模式仍顯示桌子微調與拖曳提示，桌機版未進入 mobile-flow 且無水平溢位；760px 行動邊界由 focused gate 覆蓋。console 無 error／warning。
- focused gates、lint、原生 config loader production build 與 `git diff --check` 全數通過。完整 `check:qa` 的本次功能與 build 皆通過，只由既有 Phase 10 缺少 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` 回報失敗。
- 獨立 Reviewer 複核最終 diff 後確認無 P0／P1／P2；真實 iPhone Safari 仍是最後 WebKit smoke 邊界。

### 2026-07-16 直接操作修正（完成）

- 使用者以 iPhone Safari 截圖確認第一版的方向微調、說明、摘要與風險卡占用過多高度，且要求手機也能直接操作預覽圖。
- 本輪以 selection-first 圖上操作取代手機 nudge UI；100% 改為完整 fit，並讓 preview stage 成為預覽步驟唯一的溢位容器。
- 驗證範圍明確排除實際 PDF／SVG／PNG 動作、下載／列印／檔案內容，以及 WebKit 安裝或執行。
- 新增獨立 preview gesture controller：精確 SVG 命中優先、22px 容錯依姓名／場地／桌次排序，同一手勢超過 6px 才拖移；空白平移、第二指 pinch、取消回滾與 pointerup 單次持久化均走既有 override 流程。
- 手機預覽不再渲染持續提示、摘要、風險卡、選單、方向鍵、座標與重設面板；桌機原有 manual-adjust、警告、滑鼠拖曳與「仍要」文案保持不變。
- 紙張以 layout page 比例設定明確像素寬高；ResizeObserver 延後到 animation frame 並讀取穩定外框，避免 125% 產生捲軸後反向縮小 fit 基準。短橫向浮動工具列也已錨定 preview 容器。

### 第一版基線結果

- `FloorDesignExportModal` 在 `mobileWorkspace` 或短螢幕粗指標橫向使用兩步驟流程，固定 header／步驟列／footer，內容維持單一垂直捲動；預覽放大只在預覽容器水平捲動。
- 行動版改用原生選單與 44px 方向鍵調整姓名、場地物件與 aligned-grid 桌次；桌機仍使用原本直接拖曳。
- PDF 主動作同步開啟列印畫面；PNG 產生期間鎖定導覽與關閉；SVG／PNG 以瀏覽器接手訊息回饋，錯誤可重試且視窗不自動關閉。
- 保留舊版 layout model、設定精度與 override storage key 語意。唯一限制全域偏移的最底桌若向上微調會被既有 offset 抵銷，該方向改為停用並引導降低「桌子上下偏移」，避免寫入無視覺效果的資料。

### 驗證證據

- 已通過：`check:mobile-workspace`、`check:mobile-floor-export`、`check:phase4-designer-ux`、`check:phase4-export-contract`、`check:floor-design-layout`、`check:floor-design-export`、`check:floor-pdf-layout`、`check:floor-pdf-renderer`、`check:taste-ui`、`lint`、`build`、`git diff --check`。
- `check:mobile-floor-export` 涵蓋手機 DOM 精簡、fit 幾何、100%–250%、selection-first、6px 門檻、22px 命中、姓名／場地／桌次 clamp、source-position 鎖桌、capped-offset、pan、pinch、cancel rollback、單次 commit、設定與 storage key 不變，以及桌機回歸。
- `check:qa` 內本任務與其餘執行項目皆通過，最後只因缺少既有 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` 而由 Phase 10 public final QA 回報失敗；未建立無關 release artifact。
- Chrome Browser 實際渲染 375×667、390×844、760×900 與 761×900：手機 100% 紙張四邊完整、比例誤差小於 0.01px、stage 與頁面初始零溢位；125%／150% 只讓 preview stage 溢位，「完整」回到 100% 與 scroll 0；760／761 邊界正確。其餘直向尺寸由同一純 fit gate 覆蓋；短橫向 coarse-pointer 分支以 media query、定位規則與 focused gate 驗證，因 Chrome 控制介面不能偽造 coarse pointer，保留真實 Safari smoke。
- Chrome console 無 error／warning，無 Vite／framework error overlay；沒有點擊最終「開啟列印畫面／下載 PNG／下載 SVG」。
- 獨立 Reviewer 重抓最終檔案後重跑 focused gates、lint 與 `git diff --check`，確認變更範圍內無 P0／P1／P2。
- 狀態：**已準備 Safari smoke**；尚未宣稱真實 iPhone Safari 已驗證。

### 剩餘風險

- 真實 iPhone Safari 的直向／橫向、分頁／主畫面模式與連續匯出仍需人工 smoke。
- Chrome Browser 的 viewport capability 只能改尺寸，不能模擬 coarse pointer；844×390／932×430 的觸控短橫向仍需在真實 iPhone Safari 確認浮動工具列、拖移、平移與 pinch。
- 依使用者範圍，本輪未下載、列印、開啟或檢查 PDF／SVG／PNG 檔案內容；匯出 renderer 與既有檔案風險不在本輪驗證結論內。
- Production build 保留既有大於 500kB chunk 警告，與本次介面修改無直接關係。
