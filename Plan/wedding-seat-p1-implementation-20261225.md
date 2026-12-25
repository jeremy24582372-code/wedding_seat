# 排座位幫手 P1-1～P1-8 實作報告（2026-12-25）

分支 `localstorage`，基準 commit `3d1f0fa`。已完成本機提交，未 push、未部署。沒有新增 npm 相依套件。

獨立驗證的結果是「有條件通過」，列出 M1、M2、L1～L4 六項。本文件已納入第二輪修正，見「驗證後修正」一節。

## 總覽

| 項目 | 狀態 | 一句話結果 |
| --- | --- | --- |
| P1-4 各活動獨立設定 | 完成 | 名稱、畫布、匯出設定與桌次圖微調改為依活動保存，舊資料自動遷移 |
| P1-2 匯入差異預覽與格式 | 完成 | 所有匯入來源先預覽、確認後才寫入；支援 Big5、多工作表、飲食欄、引號內換行 |
| P1-1 婚宴當天輸出 | 完成 | 新增招待版、餐廳版（列印與 Excel），表頭帶活動名稱、日期、場地 |
| P1-3 搜尋、衝突、批次 | 完成 | 可搜尋已入座賓客並定位、衝突可點、三種篩選、批次安排一次撤銷 |
| P1-7 無障礙與觸控 | 完成（有幾何限制） | 鍵盤座位選單、中文播報、對比 ≥ 4.5；部分桌型容量無法達到 44px |
| P1-5 761～1180px 工作區 | 完成 | 1024×900 畫布頂端由 486px 降到 174px |
| P1-8 名稱與分享資訊 | 完成 | 統一「排座位幫手」，補齊描述、OG／Twitter、圖示 |
| P1-6 首次載入 | 完成 | 首次 JS gzip 由 435.92 kB 降到 274.71 kB |

第一輪開工前檢查的四項發現都確認仍然存在（P0 的 commit 沒有修掉）。

## 最終關卡結果

依序執行，未與瀏覽器測試並行。

| 指令 | 結果 |
| --- | --- |
| `npm run lint` | 通過（exit 0） |
| `npm run build` | 通過（exit 0）；仍有「單一 chunk 超過 500 kB」的 Vite 提示 |
| `npm run check:qa` | `QA gate passed.`（exit 0） |
| `node scripts/browser/run.mjs`（Chrome） | 10 組全部通過 |
| 同上，WebKit 引擎 | 10 組全部通過（條件見「WebKit」一節） |

## 驗證後修正（第二輪）

六項都先在修正前的程式上重現，沒有不成立的項目。

| 項目 | 狀態 | 修正前 | 修正後 |
| --- | --- | --- | --- |
| M1 還原點不含活動設定 | 已修正 | 覆蓋匯入後還原，新人名稱、畫布寬、匯出設定、微調仍是匯入的值 | 全部回到覆蓋前 |
| M2 非婚禮桌次圖印婚禮大標 | 已修正 | 公司尾牙的圖上有「WELCOME TO THE WEDDING OF」、新郎／新娘與愛心 | 改為活動名稱、日期、場地 |
| L3 飲食帶錯人 | 已修正（新活動匯入有格式限制） | 既有同行者的飲食被主賓覆蓋 | 既有同行者保留自己的飲食 |
| L2 遷移失敗期間微調消失 | 已修正 | 失敗期間讀到空值；改過設定後永遠不再遷移 | 讀得到舊值，之後補完遷移 |
| L1 兩個分頁互蓋設定 | 已修正 | 分頁一改的新郎名被分頁二寫回舊值 | 只寫入實際改動的欄位 |
| L4 版本衝突仍顯示匯入成功 | 已修正 | 顯示「已匯入 1 位座位需求」但沒有存檔 | 不顯示成功，說明原因，預覽保留 |

### M1 還原點與活動設定

- 覆蓋匯入前的還原點，另外保存該活動的新人名稱、畫布與匯出設定、桌次圖微調。還原時只動這一場活動。
- 「清除」與「大量匯入」不會改到這些設定，所以它們的還原點只含座位資料，還原時不會把之後改的設定倒退。
- 舊版只有座位資料的還原點照常可還原，設定不動。
- 覆蓋匯入與還原都是「資料和設定一起寫入，否則都不變」。失敗時提示「資料與設定沒有變更」；如果連舊設定都寫不回去，提示改為「設定可能已經改變」。
- 含設定的還原會清掉撤銷紀錄（撤銷只涵蓋座位，撤銷後會只回一半），確認視窗有寫明。
- 「名稱」指新人名稱。覆蓋匯入不會改活動名稱、日期與場地，所以還原點也不保存它們，避免還原時把後來的改名倒退。**如果任務的意思是活動名稱也要還原，需要再改。**
- 證據：`check-event-settings.mjs`（覆蓋匯入後還原；設定、微調、資料庫三種寫入失敗；舊格式還原點；版本衝突；空活動只有設定）；瀏覽器 `p1-4-restore-and-tabs.mjs`。

### M2 非婚禮活動的桌次圖

- 底圖的英文大標與愛心是圖片的一部分，非婚禮活動用一塊紙色色塊蓋住，上面印活動名稱，有日期、場地就一併顯示。「Seating Chart」與花卉保留。
- 色塊與周圍紙色相差約 1 階；放大 14 倍只看得出色塊內少了紙紋。
- 長名稱最多兩行，再長以刪節號收尾；HTML 字元照原樣顯示。
- 匯出視窗的「仍是預設名稱」提醒只在婚禮活動顯示。匯出視窗本身沒有新人名稱輸入欄；總覽的新人設定區沒有改動。
- 另外拿掉了非婚禮桌次圖圖例中沒人使用的「新郎親友／新娘親友」（驗證報告沒有提到，截圖時發現）。
- 婚禮活動：Chrome 比對四種情況（預設名稱直式、字型子集名稱、中文名稱橫式 2800×1600、中英混合），PNG 逐像素相同，SVG 與列印 HTML 字串相同。
- 證據：`check-venue-outputs.mjs`；瀏覽器 `p1-1-event-floor-chart.mjs`（預覽、PNG、列印）。
- 複驗截圖（`C:\Users\jerem\AppData\Roaming\orca\chat-scratch\b44bebacf9c9d4260c15b456b23923d2\shots`）：`event-chart-preview.png`、`event-chart-download.png`、`event-chart-print.png`。

### L3 飲食

- 既有同行者保留自己的飲食，主賓照常更新。名單上有多位同名時，匯入只會更新其中一位且飲食維持原樣，預覽有說明。
- 依使用者確認（2026-12-25）：新建立的同行者不自動套用該列飲食（預設空白，僅主賓套用），避免餐廳多備特殊餐；預覽另列「飲食僅套用到主賓（新增的同行者未套用）」與人數；欄位說明同步改寫。
- 匯出的 Excel 匯回**同一活動**，每個人的飲食與匯出前相同。第一張工作表沒有改。
- **匯入另一個新活動仍無法還原同行者各自的飲食。** 原因：匯入只用「姓名」欄辨識，不讀「來源姓名」與「同行角色」，同行者那幾列會被當成同名衝突略過，新同行者則預設空白。改過名的同行者還會被當成另一組人而多出賓客。這是匯入器既有行為；完整搬移活動請使用「完整快照」。
- 證據：`check-import-preview.mjs`；瀏覽器 `p1-2-import-diet-and-conflict.mjs`、`p1-2-import-preview.mjs`（Chrome 與 WebKit 皆通過）。

### L2、L1、L4

- L2：遷移完成與否改為每場活動自己的標記。未完成前讀得到舊的微調；之後補遷移時只補缺的鍵，不覆蓋使用者已做的調整或刪除。證據：`check-event-settings.mjs`。
- L1：寫入時先讀現值，只蓋上本分頁改過的欄位。另一個分頁的畫面不會即時更新；兩個分頁同時拖動微調位置的情況沒有處理。證據：`check-event-settings.mjs`、`p1-4-restore-and-tabs.mjs`。
- L4：成因是按下確認時沒有檢查是否能存檔。現在匯入前先把畫面上的資料存好，遇到衝突就停下並提示，不需要改動存檔流程。檢查完到自動存檔之間仍有極短的空窗。證據：`check-local-save-safety.mjs`、`p1-2-import-diet-and-conflict.mjs`（有、無 BroadcastChannel）。

修正前失敗的紀錄：上述 Node 檢查在修正前的程式上都失敗（還原／覆蓋的新介面不存在、微調讀到空值、名稱被蓋回、飲食 4 案、桌次圖 2 案、過期分頁 2 案），三支新瀏覽器情境也都失敗。

## 各項內容與證據

### P1-4 各活動獨立設定

檔案：`src/utils/eventSettings.js`（新）、`src/hooks/useWorkspaceSettings.js`（改寫）、`src/utils/{workspaceSettings,localSaveCoordinator,indexedDbPersistence,portableSnapshot,builtInExampleActivity,floorDesignSvgBuilder,weddingFloorTypography,weddingFloorPrintRenderer}.js`、`src/App.jsx`、`src/components/FloorDesignExportModal.{jsx,css}`。

- 預設名稱改為「新郎／新娘」。桌次圖匯出視窗在名稱仍是預設值時顯示提醒，仍可繼續匯出。
- 內嵌的花體字型只有 `&JYeimruy` 與空白幾個字。名稱超出這個範圍時，整組名稱改用一般字型，不會混用或缺字；檢查會比對宣告的字元集與字型實際內容一致。
- 證據：`scripts/check-event-settings.mjs`（遷移、冪等、中斷續做、複製、刪除、切換、清空目前活動、還原點、清除全部、還原為新活動、版本衝突、字型子集）。瀏覽器 `p1-4-event-settings.mjs`：用基準版建立資料後升級、還原備份為新活動、新使用者提醒。

#### 遷移設計

- 儲存位置：`localStorage` 的 `wedding-seating-event:<encodeURIComponent(活動 id)>:` 前綴。前綴內的鍵名與舊的全域鍵相同，所以備份格式不變。
- 完成標記：`wedding-seating-event-settings:migrated:v1`，全部活動都處理完才寫入。
- 每場活動：先複製桌次圖微調、再寫設定鍵，**最後**寫該活動前綴下的 `migrated:v1`。複製與寫入都只補缺的鍵，重跑不會覆蓋使用者後來的修改。
- 中斷（例如儲存空間已滿）：不寫完成標記，下次載入續做；期間尚未遷移的活動仍讀舊的全域名稱、設定與桌次圖微調。（第一輪版本在這段期間讀不到微調，已於第二輪修正。）
- 保留舊畫面：舊版存的名稱原樣保留；舊版名稱空白時畫面顯示的是 Jeremy／Yuri，遷移後仍是如此。使用者真的輸入過 Jeremy／Yuri 也照樣保留。
- 舊資料已不在、但活動有內容時，視為舊版預設，沿用 Jeremy／Yuri；全新使用者的空活動使用「新郎／新娘」。
- 遷移**不刪除**舊鍵。只有使用者主動「清除全部本機資料」時才連舊鍵一起刪。

### P1-2 匯入差異預覽與格式相容

檔案：`src/utils/{importPreview,importSources}.js`（新）、`src/components/ImportPreview.jsx`（新）、`ImportGuestsModal.{jsx,css}`、`src/utils/pastedGuestRows.js`、`src/hooks/{useGoogleSheets,useGuestImportFlow}.js`、`src/App.jsx`。

- 預覽直接執行實際套用匯入的 `applyGuestImport`，列出新增、更新、移除、換桌、新建桌次、同名與衝突。資料在預覽後有變動時會重新計算並提示。
- 證據：`scripts/check-import-preview.mjs`；瀏覽器 `p1-2-import-preview.mjs`（取消不寫入、多工作表、Big5、Apps Script 以模擬回應測試、分享網址中文指引、手機版面）。既有的匯入保留座位檢查照常通過。

### P1-1 婚宴當天輸出

檔案：`src/utils/{venueReports,venuePrintHTMLBuilder}.js`（新）、`printHTMLBuilder.js`、`src/hooks/useExport.js`、`Toolbar.jsx`、`ExportOptionsDialog.jsx`、`DashboardHome.jsx`、`weddingFloorPrintLayout.js`、`weddingFloorPrintRenderer.js`、`floorDesignSvgBuilder.js`、`floorDesignImageExport.js`、`FloorDesignExportModal.jsx`、`App.jsx`。

- 招待版依姓名排序附桌次；餐廳版每桌人數與特殊飲食份數加總計；未分配賓客明確標示。
- 非婚禮活動的標題不出現「婚禮」。飲食註記改為 9pt、`#111`、粗體。
- Excel：原本的「賓客座位表」保持第一個且欄位不變，後面加「招待版」「餐廳版」。
- 證據：`scripts/check-venue-outputs.mjs`（合計與 state 一致、排序、跳脫、字級、Excel 順序）；瀏覽器 `p1-1-venue-outputs.mjs`（桌機與手機）。

### P1-3 搜尋、衝突與批次

檔案：`src/utils/batchAssignment.js`、`src/components/ConflictList.jsx`（新）、`UnassignedPool.{jsx,css}`、`FloorPlan.{jsx,css}`、`TableZone.{jsx,css}`、`GuestDashboard.{jsx,css}`、`GuestTable.jsx`、`DashboardHome.{jsx,css}`、`useSeatingState.js`、`App.jsx`。

- 批次安排改為全有或全無：放不下就停用按鈕並說明剩幾位、要放幾位；鎖定賓客不移動並列出姓名。
- 證據：`scripts/check-find-and-batch.mjs`；瀏覽器 `p1-3-find-resolve-batch.mjs`（桌機與手機：定位後座位在畫面中且未被遮住、衝突跳轉、篩選、超量不寫入、一次 Ctrl+Z 全部還原）。

### P1-7 無障礙與觸控

檔案：`src/components/{SeatMenu.jsx,SeatMoveDialog.jsx,SeatMenu.css}`（新）、`src/utils/dndAnnouncements.js`（新）、`TableZone.{jsx,css}`、`GuestCard.jsx`、`FloorPlan.jsx`、`useToast.js`、`Toast.{jsx,css}`、`design-tokens.css`、`App.jsx`。

- `--color-text-muted`：`oklch(58%…)` 改為 `oklch(52%…)`。

| 底色 | 改前 | 改後（瀏覽器實測） |
| --- | --- | --- |
| base | 4.02 | 5.16 |
| card | 4.27 | 5.50 |
| surface／panel | 4.20 | 5.35 |
| card hover | 3.98 | 5.11 |

- Enter／空白鍵開啟座位選單（移動、移回、編輯、鎖定、刪除），Escape 關閉並回到原座位；「移動到其他座位…」是鍵盤搬移路徑，可移到空位或交換。
- 每一種移除座位的方式（選單、滑鼠點擊、觸控、拖到名單）都有「復原」。
- 修掉一個實作中發現的錯誤：座位選單的鎖定切換原本只會解鎖，由瀏覽器測試抓到後修正。
- 證據：`scripts/check-accessibility.mjs`；瀏覽器 `p1-7-accessibility.mjs`。

#### 手機座位實際點擊直徑（65% 縮放，px）

座位可見直徑固定 33.8px。點擊區放大到「44px 與相鄰座位中心距離取較小者」，所以不會搶到隔壁座位。

| 桌型 | 能達到 44px 的容量 | 無法達到時的實際大小 |
| --- | --- | --- |
| 圓桌 | 2～9 人 | 10 人 42.9、11 人 39.0、12 人 35.8、13～16 人 33.8 |
| 長桌 | 2～8 人 | 9 人 38.4、10～16 人 33.8 |
| 方桌 | 2～10 人 | 11 人 37.1、12～15 人 33.8、16 人 35.1 |
| 橢圓桌、主桌 | 2～8 人 | 9 人 41.0、10 人 36.4、11～16 人 33.8 |
| 自訂形 | 2～8 人 | 9 人 38.4、10 人 35.1、11～16 人 33.8 |

**預設的 10 人圓桌在 65% 縮放下幾何上做不到 44px**（實測 42.9px）；放大到約 67% 以上即可。圓桌 10 人與 8 人的數值是瀏覽器實測，其餘依同一套座位幾何公式計算。

### P1-5 761～1180px 工作區

檔案：`src/hooks/useMediaQuery.js`（新）、`Toolbar.{jsx,css}`、`App.css`、`App.jsx`。

- 工具列改為單列，「畫布大小設定」與「新增物件」收進「更多」；「匯入」「匯出」維持分開。「匯入範例」留在列上，因為新手引導指向它。
- 未分配名單改放在畫布左側（原本疊在畫布上方）。

`.floor-plan` 頂端位置（視窗高 900px）：

| 寬度 | 本項實作前 | 實作後 |
| --- | --- | --- |
| 761 | 602 | 228 |
| 820 | 548 | 174 |
| 1024 | 486 | 174 |
| 1180 | 246 | 174 |

1181 與 1440 為 195px，工具列維持原本樣式。四種寬度的頁面與工具列水平溢出都是 0。手機橫向也套用到這個版面：844×390 的畫布高度由 181px 增為 253px。
證據：瀏覽器 `p1-5-mid-widths.mjs`。

### P1-8 名稱與分享資訊

檔案：`index.html`、`public/site.webmanifest`、`public/icons/*`（新）、`public/og-image.png`（新）、`README.md`（標題）、`scripts/check-site-metadata.mjs`（新）。

- 標題、Apple 標題、manifest 名稱統一為「排座位幫手」；新增 description、canonical、OG、Twitter 標籤。
- 圖示取自現有 logo 的圖樣部分（下方文字是舊名稱，所以裁掉）：48、180（apple-touch）、192、512、maskable 512。
- canonical 與 OG 圖片用 `https://wedding-seat.pages.dev/` 絕對網址，檢查會與 `wrangler.jsonc` 的 `PUBLIC_BASE_URL` 比對。
- storage key、IndexedDB 名稱、備份格式都沒有改名。
- 證據：`check-site-metadata.mjs` 在 `/` 與 `/wedding_seat/` 兩種 base 各建置一次驗證。

### P1-6 首次載入

檔案：`src/utils/lazyModule.js`、`src/components/LazyStatus.{jsx,css}`（新）、`useExport.js`、`ImportGuestsModal.jsx`、`App.jsx`、`Toolbar.jsx`、`onboardingCoordinator.js`、`OnboardingOverlay.jsx`、`FloorDesignExportModal.jsx`。

| 檔案 | 改前 | 改後 |
| --- | --- | --- |
| 首次載入 JS | 1,388.99 kB（gzip 435.92） | 888.96 kB（gzip 274.71） |
| 延後載入：xlsx | — | 493.25 kB（gzip 160.67） |
| 延後載入：桌次圖匯出視窗 | — | 45.20 kB（gzip 13.66） |
| 延後載入：新手引導 | — | 18.31 kB（gzip 6.42） |
| CSS | 270.21 kB（gzip 37.18） | 280.79 kB（gzip 38.49） |
| 首次下載的 logo | 966.63 kB | 約 2 kB 的 favicon |

- 「匯出視窗」指桌次圖匯出視窗。手機的匯出選單很小，維持直接載入。
- 列印視窗仍在點擊當下開啟（三種清單都以 popup 事件驗證）。
- Safari（WebKit）會記住失敗的動態載入，單純「重試」無效；第二次失敗後畫面改為引導重新整理頁面。這是 WebKit 測試抓到的。
- 證據：瀏覽器 `p1-6-initial-load.mjs`，在 `/` 與 `/wedding_seat/` 各跑一次：首次載入不含延後區塊、下載失敗與重試、Excel 匯入匯出、桌次圖、新手引導走完（`/` 另含 390、761、1024 寬）。

## 修改過的既有斷言

只在行為是刻意改變時更新，沒有放寬任何檢查。

| 檔案 | 改動 | 原因 |
| --- | --- | --- |
| `check-phase4-export-contract.mjs` | 預設名稱 Jeremy／Yuri → 新郎／新娘；SVG 比對改為比對 `tspan` 內容 | P1-4 中性預設；一般字型的名稱包在 `tspan` 裡 |
| `check-floor-design-export.mjs` | 同上 | 同上 |
| `check-wedding-floor-print-renderer.mjs` | 同上；自訂名稱的排除條件同時排除兩組預設（更嚴） | 同上 |
| `check-portable-snapshot.mjs` | 舊 JSON 的預設名稱改為新郎／新娘；另加 `includesWorkspaceSettings === false` | 同上 |
| `check-phase4-designer-ux.mjs` | 預設名稱；`readFloorDesignTableOverrides` 多一個儲存參數 | P1-4 |
| 同上 | `onImportSheets={handleImport}` → `onFetchSheets={fetchGuests}` | P1-2：Apps Script 匯入改為先預覽 |
| 同上、`check-phase2-entry-ux.mjs` | 引導的儲存鍵改在 `onboardingCoordinator.js` 檢查 | P1-6：鍵名移出延後載入的元件；鍵值本身沒變 |
| `check-onboarding-mobile.mjs` | `replaceWorkspaceSettings(...)` → `workspaceBundle: {...}` | P1-4：範例活動的設定隨活動一起寫入 |

第二輪另外改了這些：

| 檔案 | 改動 | 原因 |
| --- | --- | --- |
| `check-phase4-activity-backup.mjs` | `restoreState(portableSnapshot.appState)` → `await replaceContent({` 與 `appState: portableSnapshot.appState,` | M1：覆蓋匯入改為資料與設定一起寫入 |
| `check-phase4-designer-ux.mjs` | 三個 `replaceAllFloorDesign*Overrides` 字串 → `portableSnapshot.localStorage.floorDesign*Overrides` | M1：寫入移進 `replaceEventBundle`，行為由 `check-event-settings` 測 |
| `check-import-preserves-seating.mjs` | 「有提供的值照常更新」案例：同行者的飲食改為保留「不吃牛」（分類照常更新），整筆 `deepEqual` | L3 |
| `check-event-settings.mjs` | 「還原點只含座位」一段改寫，補上覆蓋匯入的案例 | M1 |

`check-qa.mjs` 新增註冊六支檢查：Per-activity settings、Import preview and formats、Venue outputs、Find and batch、Accessibility、Site metadata。

## 瀏覽器測試的跑法

Playwright 不是專案相依套件，`check:qa` 不會用到它。需要本機已安裝 Chrome 與 git（P1-4 會從 `3d1f0fa` 取出舊版來測升級）。PowerShell：

```powershell
$env:PLAYWRIGHT_CORE = "$env:LOCALAPPDATA/npm-cache/_npx/31e32ef8478fbf80/node_modules/playwright-core/index.mjs"
node scripts/browser/run.mjs          # 全部
node scripts/browser/run.mjs p1-4     # 只跑名稱含 p1-4 的
```

另有兩個選用的環境變數：`APP_ROOT` 指向另一份程式（用來確認情境在舊版會失敗）；`SCREENSHOT_DIR` 讓 `p1-1-event-floor-chart.mjs` 存下三張截圖。兩個 `run.mjs` 不要同時執行，它們共用 `.tmp/` 裡的基準版資料夾。

測試使用全新的瀏覽器 context 與虛構資料，不碰使用者的瀏覽器設定檔。

### WebKit

```powershell
$env:BROWSER_ENGINE = "webkit"
$env:WEBKIT_EXECUTABLE = "$env:LOCALAPPDATA/ms-playwright/webkit-2336/Playwright.exe"
node scripts/browser/run.mjs
```

本機的 WebKit 版本（2336）比這版 Playwright 預期的（2405）舊，所以要指定執行檔。這是 Windows 上的無頭 WebKit，**不等於 iPhone Safari**。它偶爾會掉到每秒約一幀（改版前的版本也會），因此測試有三處配合調整：定位改為等條件成立、匯入視窗等焦點到位再輸入、手機觸控步驟使用「減少動態效果」。

## 已知限制

- 貼上表格的「飲食」僅套用到該列主賓，新增同行者預設空白，既有同行者保留各自飲食。匯出的 Excel 匯入**新**活動時，同行者各自的飲食無法還原（見 L3）。
- 匯入預覽畫面按 Escape 會關閉整個匯入視窗（不寫入），不是退回上一步。
- 非婚禮活動的桌次圖沿用同一張底圖：花卉與「Seating Chart」保留，婚禮大標與愛心以色塊蓋住。（第一輪版本的英文婚禮大標完全沒有移除，已於第二輪修正。）
- 含設定的還原做到一半時關閉頁面的情況沒有測試。
- 桌次圖微調的拖曳沒有在瀏覽器情境中實際操作，是直接寫入儲存值後驗證還原。
- 畫布邊緣的桌次定位後無法完全置中（捲動到底），但仍可見且未被遮住。
- 遷移期間若同時開著舊版分頁，舊版分頁新建的活動會拿到中性預設名稱。
- 舊版 JSON 覆蓋還原到目前活動時，保留目前活動的設定（該格式本來就不含設定）。
- 頁首副標仍是「Wedding Seating」（非婚禮活動也是）；綠界付款品名仍是英文 `Wedding Seating Helper`，因為無法驗證實際金流所以沒動。
- `public/app-icon.png`（967 kB）仍會複製到建置輸出，但已沒有任何頁面引用。
- 新手引導最後一步按「完成引導」只結束引導、不會自動匯出備份。這是基準版既有行為（`App.jsx` 裡匯出的分支執行不到），沒有在本次修改。

## 尚未驗證

- 實機 iPhone Safari（含 Excel 延後載入後的下載、加到主畫面的圖示）。
- 螢幕閱讀器實際朗讀。
- 紙本列印效果。
- 真實的 Google 試算表／Apps Script 端點（只用模擬回應）。
- 部署到 Cloudflare Pages／GitHub Pages 後的實際行為與社群平台的分享預覽抓取。
