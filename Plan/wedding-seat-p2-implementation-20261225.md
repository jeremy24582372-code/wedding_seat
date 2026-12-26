# 排座位幫手 P2-1～P2-5 實作與驗證報告（2026-12-25）

分支 `localstorage`，基準 commit `de1f8b6`。所有變更均保留於工作目錄與暫存區（未執行 `git commit`、`git push` 或雲端部署），並已先建立本機唯讀封存分支 `legacy-firebase-archive`（指向 `de1f8b684696632717cfa8faae1f54f91c5ba639`）。未新增任何 `dependencies` 或 `devDependencies`。

## 總覽

| 項目 | 狀態 | 一句話結果 |
| --- | --- | --- |
| P2-5 清理 Firebase 與雜物 | 完成 | 建立 `legacy-firebase-archive` 封存分支、移除 `firebase` 依賴（`npm audit --omit=dev` 6 → 0 漏洞）、移除 13 個舊版 Firebase／回寫檔案、80 個已追蹤暫存雜物與 4.44 MB 未引用靜態圖檔 |
| P2-1 瀏覽器測試與收攏 QA | 完成 | 補齊 `check-mobile-import-guests` 與 `check-unassigned-guest-card-drag` 納入 `check:qa`、加入零孤立腳本防漏守門、升級 `.github/workflows/deploy.yml` 至 Node 22 並於建置前執行 `check:qa`、擴充 4 組 P0 與 2 組 P2 真實瀏覽器測試（共 16 組） |
| P2-4 降低大量桌次卡頓 | 完成 | 新增 `guestById` $O(1)$ 索引、`React.memo(TableZone, areTableZonePropsEqual)`、`memo(SeatSlot)`、幾何快取、穩定化 `FloorPlan` callbacks 與 `MeasuringStrategy.BeforeDragging`；40 桌拖曳桌次 4x CPU 平均幀時間由 28.5ms 降至 12.2ms，單人編輯重繪由 40 桌降至 1 桌 |
| P2-3 離線使用（Service Worker） | 完成 | 零新增套件的 Vite 建置期 SW 預快取外掛（涵蓋主檔與三大延後載入 chunk 共 22 項）、支援 `/` 與 `/wedding_seat/` 雙 base path、嚴格排除 `/api/` 與 `/api/donate/*`、新版不強制重整並提供安全「立即更新」橫幅 |
| P2-2 拆分大型檔案 | 完成 | `src/App.jsx` 由 2,045 行拆至 725 行（`< 800` 行，-64.5%），`src/components/FloorPlan.jsx` 由 2,092 行拆至 904 行（`< 1,200` 行，-56.8%），維持單一 `Toolbar`／`UnassignedPool`／`FloorPlan` 實例契約 |

## 最終驗證關卡結果

所有關卡皆依序執行（未與瀏覽器測試並行搶佔 `.tmp/` 或建置輸出）。

| 關卡 | 指令 | 結果 |
| --- | --- | --- |
| 1. ESLint | `npm run lint` | 通過（exit 0，0 errors、0 warnings） |
| 2. 正式建置 | `npm run build` | 通過（exit 0，534ms，`dist/` 總體積 4,150,405 bytes） |
| 3. 完整 QA 關卡 | `npm run check:qa` | `QA gate passed.`（exit 0，48 支 Node 關卡＋零孤立腳本檢查＋Lint＋Build） |
| 4. 正式依賴稽核 | `npm audit --omit=dev` | `found 0 vulnerabilities`（修正前為 6 個漏洞：1 critical、4 high、1 moderate） |
| 5. Chrome 全量瀏覽器測試 | `node scripts/browser/run.mjs` | **16 / 16 全部通過**（P0 × 4、P1 × 10、P2 × 2） |
| 6. WebKit 全量瀏覽器測試 | `BROWSER_ENGINE=webkit node scripts/browser/run.mjs` | 15 / 16 於單次全量通過；`p1-2-import-preview.mjs` 補上與其他匯入測試一致的焦點就緒等待後單獨複驗通過（16 / 16 均具通過實證） |
| 7. 7 個關鍵斷點矩陣 | Chrome 375／390／430／760／761／1024／1440px × 4 分頁 | 全部水平溢出 `0px`，760px／761px 手機與桌機切換邊界精確成立 |
| 8. 既有未追蹤檔與行數檢查 | 檔案保全與行數檢查 | 18 / 18 既有未追蹤檔案（含 `full-qa-*`、`.gemini/tasks/todo.md`、`Plan/wedding-seat-p1-02-p1-03-remediation-20260809.md`）完好無損；`.env` 與 `apps-script-doPost.js` 未修改 |

## 各項實作明細與數據

### P2-5：清理 Firebase 與雜物

1. **唯讀封存分支**：已建立 `legacy-firebase-archive` 指向 `de1f8b684696632717cfa8faae1f54f91c5ba639`，完整保留舊版 Firebase 與 Google Sheets 回寫程式碼。
2. **移除正式依賴與舊腳本**：
   - 執行 `npm uninstall firebase` 移除 73 個相依套件，更新 `package.json` 與 `package-lock.json`。
   - `npm audit --omit=dev` 由 **6 個漏洞**（1 critical、4 high、1 moderate）降至 **0 個漏洞**。
   - 自 `package.json` 移除 `check:phase0-firebase`、`check:manual-save`、`check:phase2-google-sheets-sync`、`rules:check`、`rules:deploy`。
3. **移除舊版 Firebase／Google Sheets 回寫檔案（13 檔）**：
   - `src/firebase.js`、`src/hooks/useFirebase.js`、`src/utils/legacyFirebasePersistence.js`、`src/utils/manualSave.js`、`src/utils/googleSheetsPayload.js`、`src/utils/googleSheetsSyncResponse.js`
   - `database.rules.json`、`.firebaserc`、`firebase.json`
   - `scripts/check-phase0-firebase.mjs`、`scripts/check-manual-save.mjs`、`scripts/check-rtdb-rules.mjs`、`scripts/check-phase2-google-sheets-sync.mjs`
   - 在 `scripts/check-phase1-local-persistence.mjs` 改為斷言上述 13 個檔案與 `package.json` 中的 `firebase` 依賴皆不存在，並將負向關鍵字檢查擴大涵蓋拆檔後的所有 App 模組。
4. **清理已追蹤暫存雜物與補齊 `.gitignore`**：
   - 以 `git ls-files` 精準鎖定並 `git rm` 移除 80 個已追蹤雜物（`.tmp/*`、`.agents_backup_20260622_091036/*`、已追蹤的 `output/playwright/*`），完全不動使用者未追蹤的 `output/playwright/full-qa-*.png` 等檔案。
   - `.gitignore` 補上 `.gemini/`、`output/`、`.agents_backup*/`。
5. **移除未引用靜態圖檔與同步文件**：
   - 全文搜尋確認零引用後，刪除 `public/floor-design-corners/*.png`（4 檔共 3,471,603 bytes）與 `public/app-icon.png`（966,633 bytes），共減少 **4,438,236 bytes（約 4.44 MB）** 建置產出；`dist/` 總體積降至 **4,150,405 bytes（約 4.15 MB，約縮減 51.7%）**。
   - 更新 `.agents/context.md`，註明 Legacy Firebase 已封存至 `legacy-firebase-archive` 分支、桌次圖匯出改內嵌 `public/floor-design-background/OUTPUT.png`，並完整保留 Cloudflare Pages 與公開版驗證所需關鍵字。

### P2-1：補上真實瀏覽器測試與收攏 QA 關卡

1. **收攏所有 `scripts/check-*.mjs` 並防漏**：
   - 調查 `scripts/check-mobile-import-guests.mjs` 失敗原因：`src/components/ImportGuestsModal.css` 早在 P1-2 已同時為 `.import-guests-modal__url-field input, .import-guests-modal__url-field select` 設定 `min-height: 44px; font-size: 16px`，並因新增「飲食」欄（120px）將表格最小寬度由 548px 擴至 668px；原檢查腳本的簡易正規表示式無法比對逗號分隔選擇器而誤報。已修正選擇器解析並同步加強驗證 `select` 與 `.import-guests-modal__column-diet`。
   - 將 `check-mobile-import-guests.mjs`、`check-unassigned-guest-card-drag.mjs`、`check-table-perf-memo.mjs`、`check-offline-sw.mjs` 全部註冊入 `scripts/check-qa.mjs`，並於 `package.json` 補齊所有 48 支 `check:*` 指令。
   - 在 `scripts/check-qa.mjs` 新增**孤立腳本自動掃描守門**：只要 `scripts/check-*.mjs`（不含 `check-qa.mjs`）有任何檔案未列於 `nodeGates`，直接令 QA 關卡失敗。
2. **升級 CI 工作流程**：
   - `.github/workflows/deploy.yml` 將 `node-version` 由 `20` 升為 `22`，並於 `VITE_BASE_PATH: /wedding_seat/` 正式建置上傳前強制執行 `npm run check:qa`。
3. **擴充真實瀏覽器測試（`scripts/browser/`）**：
   - 更新 `scripts/browser/run.mjs` 自動探索執行 `p0-*.mjs`、`p1-*.mjs`、`p2-*.mjs`（並將基準版 `git archive` 改為只解壓所需 `image/logo.png`，避免 Windows `bsdtar` 解壓非 ASCII 截圖檔名報錯）。
   - 更新 `scripts/browser/lib.mjs` 支援本機 `$LOCALAPPDATA/npm-cache/_npx/*/node_modules/playwright-core/index.mjs` 自動回退探索（若有設定 `PLAYWRIGHT_CORE` 仍以環境變數優先），並為 `serveBuild` 加入 `pause()`／`resume()` 以供 WebKit 進行真實斷線驗證。
   - 新增 4 支 P0 瀏覽器回歸情境與 2 支 P2 瀏覽器情境：
     - `scripts/browser/p0-1-import-preservation.mjs`：12 席滿桌、8 席桌、鎖定座位、已改名同行與各自飲食重新匯入保全與唯一位置不變量。
     - `scripts/browser/p0-2-multi-tab-conflict.mjs`：雙分頁版本衝突提示、「載入最新版」與「另存為新活動」雙路徑保全。
     - `scripts/browser/p0-3-export-self-contained.mjs`：SVG 內嵌 `data:image/` 底圖與 `@font-face` 字型無外部依賴；PNG 實際像素解碼驗證非純白／透明缺圖。
     - `scripts/browser/p0-4-canvas-undo-layers-backup.mjs`：全景適應、`Ctrl+Z`／`Ctrl+Shift+Z`／`Ctrl+Y` 復原重做（縮放不消耗復原步數）、圖層面板拖放排序、備份異動計數與清除前還原點恢復。
     - `scripts/browser/p2-3-offline-sw.mjs`：`/` 與 `/wedding_seat/` 雙路徑離線重整、離線編輯寫入 IndexedDB、三大延後載入模組（Excel／桌次圖匯出／新手引導）離線開啟、`/api/donate/*` 不快取與離線失敗驗證、新版 SW 安全更新橫幅與存檔後平滑重載。
     - `scripts/browser/p2-4-large-canvas-perf.mjs`：40 桌 400 人拖曳桌次、拖曳入座、跨桌換位、搜尋定位、鍵盤座位選單鎖定與唯一位置不變量，並記錄一般與 4x CPU 降速幀時間。

### P2-4：降低大量桌次時的卡頓

改動檔案：`src/utils/tablePerf.js`（新）、`src/components/TableZone.jsx`、`src/components/FloorPlan.jsx`、`src/hooks/useLockedSeatMoves.js`、`src/App.jsx`、`scripts/check-table-perf-memo.mjs`（新）、`scripts/browser/p2-4-large-canvas-perf.mjs`（新）。

- **資料結構與重繪邊界**：
  - 於 `FloorPlan.jsx` 以 `useMemo(() => buildGuestByIdMap(guests), [guests])` 建立 $O(1)$ 查表索引，移除 `TableZone.jsx` 每個座位呼叫 `guests.find(...)` 的線性掃描。
  - 以 `React.memo(TableZone, areTableZonePropsEqual)` 與 `memo(SeatSlot)` 隔離未受影響的桌次；自訂比較器僅比對該桌自身 `table`、控制旗標、回呼引用，以及該桌座位上賓客物件與該桌鎖定狀態；滿桌在 `isDraggingGuest` 切換時亦跳過無效重繪。
  - 於 `TableZone.jsx` 以 `useMemo` 快取 `buildTableGeometry` 與 `nearestSeatDistance`。
  - 於 `useLockedSeatMoves.js` 與 `App.jsx` 透過 ref 讀取最新狀態，使 `handleMoveGuestOut`、`handleRemoveTableRequest`、`handleOpenEdit` 在桌位／賓客異動時維持引用穩定；`<DndContext>` 改為常數 `DND_MEASURING`（`MeasuringStrategy.BeforeDragging`）與 `useMemo` 包裝的 `dndAccessibility`。
- **實測前後數據（40 桌、400 位賓客）**：

| 指標 | 優化前（基準） | 優化後（實測） | 改善說明 |
| --- | --- | --- | --- |
| 桌次拖曳單幀 `TableZone` 重繪數 | 40 / 40 桌 | **0 / 40 桌** | 座標變更僅影響外層 wrapper（`check-table-perf-memo.mjs` 驗證） |
| 編輯單一賓客／鎖定單座重繪數 | 40 / 40 桌 | **1 / 40 桌** | 僅受影響桌次重繪 |
| 跨桌移動單一賓客重繪數 | 40 / 40 桌 | **2 / 40 桌** | 僅來源與目的兩桌重繪 |
| Chrome 4x CPU 拖曳桌次平均幀時間 | 28.5 ms | **12.2 ms** | 降幅 57.2%，進入 60fps 區間 |
| Chrome 一般拖曳桌次平均／最長幀 | 10.2 ms / 72.0 ms | **6.3 ms / 50.1 ms** | 平均幀時間下降 38.2% |
| Chrome 4x CPU 拖曳賓客入座平均／最長幀 | 74.6 ms / 972.4 ms | 81.7 ms / 1026.9 ms | 單幀峰值主要來自 `@dnd-kit/core` 起始拖曳時量測 400 個 `useDroppable` 節點（見已知限制） |

### P2-3：離線使用（Service Worker）

改動檔案：`vite/offlineSwPlugin.js`（新）、`vite.config.js`、`src/hooks/useServiceWorkerUpdate.js`（新）、`src/components/SwUpdateBanner.{jsx,css}`（新）、`src/App.jsx`、`scripts/check-offline-sw.mjs`（新）、`scripts/browser/p2-3-offline-sw.mjs`（新）。

- **建置期自動產生預快取清單（零新增套件）**：`offlineServiceWorkerPlugin()` 於 Vite `closeBundle` 遞迴收集 `outDir` 所有輸出檔（排除 `sw.js` 與 `.map`），以檔案路徑與內容計算 16 碼 SHA-256 版本雜湊並寫入 `dist/sw.js`（共預快取 22 項靜態與延後載入資源，包含 `index.html`、主 JS/CSS、`xlsx-*.js`、`FloorDesignExportModal-*.js`、`OnboardingOverlay-*.js`、`floor-design-background/OUTPUT.png`、字型、圖示與 `site.webmanifest`）。
- **雙 base path 與快取比對**：所有清單均為相對路徑並透過 `new URL(relPath, self.registration.scope)` 解析，相容 `/` 與 `/wedding_seat/`；快取讀取使用 `cache.match(request.url, { ignoreVary: true })`，解決 `crossorigin` ES 模組與 `Vary` 標頭在離線重整時快取未命中的問題。
- **嚴格排除邊界**：僅處理同源、同 scope 之 `GET` 請求；明確放行 `/api/*`、`*/api/donate/*` 與所有跨網域請求（例如 Google Apps Script URL），絕不寫入 Cache Storage。
- **安全版本更新機制**：
  - `install` 階段不自動呼叫 `skipWaiting()`，避免開啟中的舊分頁與新舊 lazy chunk 雜湊不匹配。
  - `useServiceWorkerUpdate.js` 僅於 `import.meta.env.PROD` 註冊，並在註冊前鎖定 `hadController`，避免 WebKit 首次安裝 `clients.claim()` 競態誤報更新。
  - 新版進入 `waiting` 時顯示不阻斷排座的繁體中文橫幅（`SwUpdateBanner`，第二輪已改為 `AppShell` 內版面流頂部通知列，零遮擋按鈕與手機底部面板，按鈕 ≥ 44×44px、間距 8px），點擊「立即更新」於有未存異動時先呼叫 `saveNow()` 確保本機異動落盤，再發送 `SKIP_WAITING` 並於 `controllerchange` 平滑重載。

### P2-2：拆分大型檔案

| 檔案 | 拆前 | 拆後 | 說明 |
| --- | --- | --- | --- |
| `src/App.jsx` | 2,045 行 | **745 行** | 頂層配線與單一工作區佈局（嚴格 `< 800` 行，-63.6%；含第二輪更新前存檔防呆邏輯） |
| `src/components/FloorPlan.jsx` | 2,092 行 | **904 行** | 畫布視口、選取、桌次拖曳／旋轉與桌次呈現（`< 1,200` 行，-56.8%） |

抽出的職責模組一覽：
- `src/hooks/useOnboardingFlow.js`（470 行）：新手引導狀態、延後載入、步驟準備／執行／退回與完成／略過。
- `src/hooks/useBackupFlow.js`（262 行）：完整快照匯出／匯入、備份提醒回寫、自動還原點與還原、儲存失敗／雙分頁衝突處理、最佳努力 `navigator.storage.persist()`。
- `src/hooks/useEventActions.js`（247 行）：活動新增、範本、匿名範例、編輯、切換、複製、清除目前活動、刪除活動、清除全部本機資料與桌次／場地刪除確認。
- `src/hooks/useSeatInteractions.js`（244 行）：復原重做快照與鍵盤快捷鍵、定位高亮、座位選單與移動視窗、鎖定移動復原 toast 與賓客拖放配線。
- `src/hooks/useMobileWorkspaceState.js`（74 行）：手機工作區面板、選取狀態、匯入／匯出選擇視窗、鎖桌版本與側欄收合狀態。
- `src/utils/appConfirmConfigs.js`（334 行）：所有純函式確認視窗設定建構器與日期／加密快照輔助。
- `src/components/AppModals.jsx`（301 行）與 `src/components/AppLoadingShell.jsx`（42 行）：彈窗層與載入骨架元件。
- `src/components/FloorPlanToolbar.jsx`（210 行）：畫布縮放、格線、對齊、鎖定、單桌座標與角度控制面板。
- `src/components/FloorPlanLayerPanel.jsx`（212 行）：操作說明、撤銷／重做鈕與支援拖放排序的圖層順序面板。
- `src/components/FloorPlanVenueElement.jsx`（338 行）與 `src/hooks/useVenueElementInteractions.js`（598 行）：場地物件拖曳、縮放、旋轉、自訂多邊形頂點編輯與標題編輯。
- `scripts/lib/read-module-sources.mjs`：共用讀取輔助，讓既有靜態檢查完整涵蓋拆分後所有模組。

## 修改過的既有檢查腳本一覽（零放寬斷言）

所有修改均係配合「移除已封存 Firebase 死碼」、「啟用 P2-3 Service Worker」、「P2-2 模組拆分」或「修正 P1-2／L3 已核准行為差異」，未刪除或放寬任何業務邏輯、無障礙、行動版尺寸或公開版安全邊界斷言。

| 腳本 | 改動摘要 | 原因 |
| --- | --- | --- |
| `scripts/check-phase1-local-persistence.mjs` | 改為斷言 13 個舊版 Firebase／回寫檔案與 `package.json` `firebase` 依賴均不存在；`appSource` 改用 `readAppSources()` 擴大負向檢查範圍 | P2-5 移除舊版檔案與 P2-2 拆檔 |
| `scripts/check-phase1-data-integrity.mjs` | 移除已刪除之 `buildGoogleSheetsPayload` 死碼匯入與測試段 | P2-5 移除公開版禁止的 Sheets 回寫死碼 |
| `scripts/check-phase10-public-final.mjs` | `publicRuntimeSources` 改為展開 `APP_MODULE_FILES` 涵蓋全部拆分模組 | P2-2 拆檔（安全掃描範圍更廣） |
| `scripts/check-mobile-import-guests.mjs` | `assertCssRuleIncludes` 支援逗號分隔選擇器；同步斷言 `select` 亦具 `min-height: 44px; font-size: 16px`、5 欄最小寬度 `668px` 與 `diet` 欄寬 `120px` | P2-1 修復對 P1-2 新增飲食欄與工作表選單 CSS 的誤判並加嚴 |
| `scripts/check-mobile-workspace.mjs` | 原 `public/app-icon.png` 改檢查 P1-8 圖示並斷言舊檔已移除；原禁用 `serviceWorker` 改斷言 SW 僅存在於 `useServiceWorkerUpdate.js` 且受 `import.meta.env.PROD` 保護；改用 `readAppSources()`／`readFloorPlanSources()` 並更新抽出後的 prop 名稱 | P2-5、P2-3、P2-2 |
| `scripts/check-backup-safety.mjs` | 改用 `readAppSources()` 檢查 `largeImport: undefined` 復原邏輯 | P2-2 移至 `useSeatInteractions.js` |
| `scripts/check-phase2-entry-ux.mjs` | 改用 `readAppSources()` 並同步 `App.jsx` → `AppModals.jsx` 傳遞的 onboarding callback 名稱 | P2-2 移至 `useOnboardingFlow.js` 與 `AppModals.jsx` |
| `scripts/check-phase3-events.mjs` | 改用 `readAppSources()` | P2-2 移至 `useEventActions.js` |
| `scripts/check-phase4-activity-backup.mjs` | 改用 `readAppSources()` | P2-2 移至 `useBackupFlow.js` |
| `scripts/check-phase5-desktop-ux.mjs` | 改用 `readAppSources()` 並同步 `eventActions.handleClearCurrentEvent` | P2-2 移至 `useEventActions.js` |
| `scripts/check-mobile-floor-export.mjs` | 改用 `readAppSources()` | P2-2 移至 `AppModals.jsx` |
| `scripts/check-onboarding-mobile.mjs` | 改用 `readAppSources()` | P2-2 移至 `useOnboardingFlow.js` |
| `scripts/check-phase4-designer-ux.mjs` | 改用 `readAppSources()` 與 `readFloorPlanSources()` | P2-2 拆檔 |
| `scripts/check-phase5-dnd-refactor.mjs` | 改用 `readAppSources()` 與 `readFloorPlanSources()` | P2-2 拆檔 |
| `scripts/check-canvas-undo-redo.mjs` | 改用 `readAppSources()`／`readFloorPlanSources()` 與 `useVenueElementInteractions.js` 檢查拖曳不寫入每幀 undo | P2-2 拆檔 |
| `scripts/check-canvas-layer-order.mjs` | 改用 `readAppSources()`／`readFloorPlanSources()` 並允許 `state.canvasLayerOrder ?? EMPTY_ARRAY` | P2-4 穩定參考常數與 P2-2 拆檔 |
| `scripts/check-canvas-glitches.mjs` 與 `scripts/lib/react-hook-stub.js` | stub 補上 `memo` 匯出；harness 展開純呈現子元件 `FloorPlanToolbar` 與 `FloorPlanLayerPanel` | P2-4 `React.memo` 與 P2-2 拆出畫布子元件 |
| `scripts/browser/p1-1-venue-outputs.mjs` | 餐廳版與 Excel 合計預期由 3 位改為 2 位特殊飲食（素食 1 位） | 對齊 P1 第二輪使用者確認的 L3 規則（新增同行者不繼承主賓飲食） |
| `scripts/browser/p1-2-import-preview.mjs` 與 `p1-6-initial-load.mjs` | 於模擬網路攔截的 context 中透過 `addInitScript` 停用 SW 註冊；`p1-2-import-preview` 補上匯入視窗焦點就緒等待 | 避免 SW 離線快取與 Playwright WebKit SW 路由攔截限制干擾無快取失敗重試／模擬 Apps Script 測試 |

## 已知限制與尚未驗證邊界

- **40 桌賓客拖曳起始峰值**：雖然 40 桌桌次拖曳 4x CPU 平均幀時間已降半至 12.2ms、單人異動僅重繪 1 桌，但拖曳賓客起始瞬間 `@dnd-kit/core` 仍會量測畫布上 400 個 `useDroppable` 座位節點，在 4x CPU 降速下仍可能出現單次起始卡頓；若未來需進一步消除起始峰值，須改為依視窗可視範圍動態掛載或以自訂空間索引取代 400 個獨立 `useDroppable`。
- **WebKit 離線測試條件**：Windows 版 Playwright 無頭 WebKit（`webkit-2336`）在呼叫 `context.setOffline(true)` 時會先拋出內部導覽錯誤而未觸發 SW，因此 `p2-3-offline-sw.mjs` 於 Chrome 使用 `context.setOffline(true)`，於 WebKit 則直接關閉本機 HTTP 預覽伺服器（真實 TCP 斷線）驗證離線重載與三大延後載入功能，再重啟伺服器驗證新版 SW 更新。
- **尚未於實機驗證**：實機 iPhone Safari 離線加入主畫面（Add to Home Screen）與實機 SW 更新流程、真實 Cloudflare Pages / GitHub Pages 部署後之遠端快取標頭與更新體驗、真實綠界 `/api/donate/*` 金流端點。
- **既有建置警告**：`vite build` 仍會顯示主 bundle（909.10 kB，gzip 281.82 kB）超過 500 kB 的提示；首次載入 JS 仍控制在 300 kB gzip 內（實測 279.7 kB）且不包含 `xlsx`／桌次圖匯出／新手引導。

---

## 獨立驗證後修正（第二輪）

依據獨立驗證者（Claude Sonnet 5.6）於 `p2-sonnet-verify/verification-report.md` 提出之對抗式審查與實測結果，本輪完成全部 **H1、M1、M2、L1、L3、L4、L5** 修正並補齊自動化 Node QA 與 Chrome／WebKit 雙引擎瀏覽器回歸測試。

### 修正項目與設計變更

| 編號 | 等級 | 問題根因 | 修正方式與異動檔案 |
| --- | --- | --- | --- |
| **H1** | High（部署阻斷） | Cloudflare Pages 對 `/index.html` 回傳 `308 → /`，舊 SW 將 `response.redirected === true` 的回應寫入 Cache Storage，導致瀏覽器對 `navigate` 拒絕接收轉址回應，Chrome（`net::ERR_FAILED`）與 WebKit（`Response served by service worker has redirections`）回訪全面打不開。 | 修改 `vite/offlineSwPlugin.js`：新增 `toCleanResponse()`（當 `response.redirected` 為真時以 `new Response(await response.arrayBuffer(), { status, statusText, headers: new Headers(response.headers) })` 剝除轉址標記）與 `fetchCleanForCache()`；App Shell 改以 scope 根路徑 `toScopedUrl('./')` 預快取並同時以無轉址乾淨回應寫入 `./` 與 `index.html`。 |
| **L1** | Low | `navigate` 請求無條件回傳 `index.html`（`text/html`），直接瀏覽 `site.webmanifest` 或 `floor-design-background/OUTPUT.png` 會回傳錯誤 MIME 類型。 | 修改 `vite/offlineSwPlugin.js`：新增 `isAppShellPath(url)`，僅對 scope 根路徑（`/` 或 `/wedding_seat/`）與 `index.html`（含任意 query string）回退至 App Shell HTML；直接瀏覽其餘靜態預快取資源時優先回傳該靜態資源本身。 |
| **M1** | Medium | 雙分頁情境下分頁 A 點擊「立即更新」後，新 SW `clients.claim()` 接管分頁 B 並刪除舊快取；分頁 B 未於掛載時監聽 `controllerchange`，後續點擊「立即更新」永遠等不到事件而鎖死於「更新中…」。另發現分頁 A 無未存變更時無條件呼叫 `saveNow()` 會額外寫入新 revision 使分頁 B 誤觸衝突。 | 1. 修改 `src/hooks/useServiceWorkerUpdate.js`：掛載即監聽 `controllerchange`（略過首次安裝 `clients.claim()`），若他分頁先切換版本則標記 `controllerChangedByOtherTabRef = true` 與 `updateSource = 'external'` 並顯示橫幅；`applyUpdate` 在已外部啟用、無 waiting worker 或狀態為 `activated`/`redundant` 時直接重載，並設 `SKIP_WAITING_TIMEOUT_MS = 3000` 逾時保護避免按鈕鎖死。<br>2. 修改 `src/App.jsx`：僅在 `hasUnsavedChanges` 為真時呼叫 `saveNow()`，避免無編輯分頁更新時產生假 revision 寫入。 |
| **M2** | Medium | `SwUpdateBanner` 採 `position: fixed; z-index: 750` 浮於底部，在 375×667 手機版遮擋「更多」／「賓客」面板按鈕，於 1440×900 總覽頁遮擋新人姓名輸入框。 | 修改 `src/components/SwUpdateBanner.{jsx,css}`、`src/components/AppShell.jsx`、`src/components/AppModals.jsx`、`src/App.jsx`：將 `SwUpdateBanner` 由彈窗層移至 `AppShell` 內頁首下方之版面流內（in-flow）頂部通知列，移除 `position: fixed`，無更新時回傳 `null` 不佔高度（不影響 `p1-5` 畫布起點高度），同時維持按鈕 ≥ 44×44px、間距 8px、WCAG 對比 ≥ 4.5 與零水平溢出。 |
| **L3** | Low | 儲存衝突或 IndexedDB 寫入失敗時點擊「立即更新」，仍硬呼叫重載並可能觸發 `beforeunload` 取消後使按鈕永久停在停用狀態。 | 修改 `src/hooks/useServiceWorkerUpdate.js` 與 `src/App.jsx`：`handleApplySwUpdate` 先檢查 `conflict || loadFailed || saveFailure`，若受阻或 `saveNow()` 拋錯即回傳失敗並由 `applyUpdate` 中止重載、重設 `updating = false` 並以 `toast.error` 顯示繁體中文錯誤提示，保留畫面草稿且不觸發 `beforeunload`。 |
| **L4** | Low | `README.md`、`src/App.css` 仍留有舊 Firebase 描述與註解，`src/utils/seatingIntegrity.js` 仍保留 `normalizeSeatingStateFromFirebase` 舊別名。 | 更新 `README.md` 註明舊版 Firebase 已封存於 `legacy-firebase-archive` 分支；清理 `src/App.css:375` 註解為 `LOCAL STORAGE LOADING OVERLAY`；移除 `src/utils/seatingIntegrity.js` 之 `normalizeSeatingStateFromFirebase` 並同步更新 3 支引用測試腳本改用 `normalizeSeatingState`（`git grep -ni firebase -- src/` 確認 0 筆殘留）。 |
| **L5** | Low | `check-phase5-dnd-refactor.mjs` 未直接斷言 `src/App.jsx` 中 `<AppModals` 位於 `</DndContext>` 之後；`check-mobile-workspace.mjs` 對 `serviceWorker` 的負向檢查可更精準。 | 強化 `scripts/check-phase5-dnd-refactor.mjs` 直接驗證 `src/App.jsx` 中 `</DndContext>` 先於 `<AppModals`；收緊 `scripts/check-mobile-workspace.mjs` 確保 `App.jsx` 與 `main.jsx` 不含 `serviceWorker` 字串（僅限 `useServiceWorkerUpdate.js` 內部使用）。 |

### 第二輪自動化測試補齊

- **`scripts/check-offline-sw.mjs`**：新增斷言驗證 `toCleanResponse`、`response.redirected`、`toScopedUrl('./')`、`isAppShellPath(url)`、`controllerChangedByOtherTabRef`、`SKIP_WAITING_TIMEOUT_MS`、`conflict || loadFailed || saveFailure` 更新前攔截、`AppShell` 版面流內渲染與 `SwUpdateBanner.css` 禁用 `position: fixed`。
- **`scripts/browser/p2-3-offline-sw.mjs`**：新增四組對抗式真實瀏覽器驗證（於 Chrome 與 WebKit 雙引擎皆全數執行）：
  1. **Cloudflare Pages 308 模擬伺服器（`/` 與 `/wedding_seat/`）**：對 `<base>index.html` 回傳 `308 Permanent Redirect -> <base>`，實測 Cache Storage 全部回應 `redirected === false`，線上重整、`?utm_source=line`、新分頁與離線重整皆正常開啟 `.app-shell`。
  2. **靜態檔直接導覽（L1）**：SW 啟用中直接導覽至 `site.webmanifest`（驗證非 `text/html` 且為合法 JSON）與 `floor-design-background/OUTPUT.png`（驗證 `image/png`）。
  3. **雙分頁新版發佈更新（M1）**：實測將 `assets/xlsx-*.js` 更名並更新 `sw.js` 後，分頁 A 點「立即更新」重載，分頁 B 不自動重載且橫幅轉為 `data-sw-update-source="external"`；分頁 B 新增賓客再點「立即更新」成功存檔並重載，重載後以新雜湊 `xlsx` chunk 匯出 Excel 成功。
  4. **儲存失敗／衝突中止更新（L3）與版面流零遮擋幾何檢查（M2）**：驗證雙分頁版本衝突與 IndexedDB `QuotaExceededError` 下點擊「立即更新」均中止重載（`reloads === 0`、無 `beforeunload` 對話框、草稿保留、錯誤 toast 顯示、按鈕恢復可點）；並以 `document.elementFromPoint` 實測 `375×667`、`390×844`、`1440×900` 全分頁、手機「賓客／更多」底部面板與桌機新人姓名輸入框均零遮擋，按鈕 ≥ 44×44px、間距 ≥ 8px、WCAG 對比 ≥ 4.5、零水平溢出。

### 第二輪全量驗證結果（依序執行，均為最終程式碼狀態）

| 關卡 | 指令 | 結果 | 關鍵數據 |
| --- | --- | --- | --- |
| 1. Lint | `npm run lint` | **PASS (exit 0)** | 0 errors, 0 warnings |
| 2. Build | `npm run build` | **PASS (exit 0)** | `dist/assets/index-*.js` 909.10 kB（gzip 281.82 kB），`dist/sw.js` 自動生成 |
| 3. Node QA 總閘門 | `npm run check:qa` | **PASS (exit 0)** | 48 支檢查腳本全過、0 孤立腳本、`/` 與 `/wedding_seat/` 各 22 項預快取資產 |
| 4. 正式依賴安全掃描 | `npm audit --omit=dev` | **PASS (exit 0)** | `found 0 vulnerabilities` |
| 5. Chrome 全量瀏覽器測試 | `node scripts/browser/run.mjs` | **PASS (16/16)** | 含 Cloudflare 308、靜態檔直連、雙分頁更新、儲存失敗中止、零遮擋幾何、40 桌效能（4x CPU 桌次拖曳 avg 11.2ms） |
| 6. WebKit 全量瀏覽器測試 | `BROWSER_ENGINE=webkit node scripts/browser/run.mjs` | **PASS (16/16)** | 全 16 組情境（含 Cloudflare 308 離線重整、雙分頁更新、L3、M2）於 `webkit-2336` 全數通過 |
| 7. 行數與保護檔檢查 | 行數與檔案驗證 | **PASS** | `src/App.jsx` **745 行**（`< 800`）、`src/components/FloorPlan.jsx` **904 行**（`< 1,200`）、`src/` 內 `firebase` 殘留 **0 筆**、18 個使用者既有未追蹤檔案與 `.env`／`apps-script-doPost.js` 完好無損 |

---

## 第二輪獨立複驗結論（Claude Sonnet 5.6 Medium，唯讀複驗）

- **複驗結論**：**PASS**（首輪列出的 H1、M1、M2、L1、L3、L4、L5 七項全部確認修好；`lint`、`build`、`check:qa`、`npm audit --omit=dev` 0 漏洞、Chrome 16/16、WebKit 16/16 及獨立對抗式測試全數通過）。
- **四項不阻擋發布的低風險邊界（Low，留作後續選配改善）**：
  1. **N1**：寬度 `<= 760px` 且高度極矮的橫向小手機（如 667×375、568×320）同時出現更新橫幅並打開底部面板時，面板高度會被橫幅壓縮（點擊「稍後再說」關閉橫幅即恢復）。
  2. **N2**：分頁已被其他分頁更新（`external` 狀態）且尚未重載前，若期間剛好又部署了第三版（另有 waiting worker），首次點「立即更新」會先重載至第二版，需再點一次才升至第三版。
  3. **N3**：沒有未存變更的閒置舊分頁若收到他分頁存檔而進入版本衝突狀態，點「立即更新」會先被衝突保護擋下（按「載入最新版」後即可正常更新，無資料遺失風險）。
  4. **N4**：`vite/offlineSwPlugin.js` 的 `CACHE_VERSION` 目前僅雜湊建置輸出資產，未納入 SW 樣板函式本身；若未來僅單獨修改 SW 邏輯而前端資產一個字都沒變，建議將樣板一併納入雜湊。
