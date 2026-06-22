# Wedding Seat 公開版 Local-first 更新執行計畫

## 文件目的

本文件是對原始「目前網站更新開發計畫」的可執行性評估與重切版本。

目標不是一次重做整個產品，而是把目前已經可用的 Wedding Seating Planner 逐步改成：

> 免費、免登入、公開部署、Local-first、本機儲存、可 Google Sheets 匯入、可完整匯入匯出、且不支援手機版的桌面排座工具。

本文件只保留目前專案條件下可落地的範圍，並依照 `.agents/agents.md` 的角色拆成多個 Phase。每個 Phase 只由一種角色負責，避免同一階段混入設計、工程與 QA 職責。

---

## 評估結論

### 可以保留並實作

以下項目與現有 React/Vite 專案、既有功能與公開版目標相容，應保留：

- 無登入入口。
- 不要求一般使用者設定 Firebase。
- Google Sheets 只作為匯入來源。
- 支援 Excel / Google Sheets 複製貼上賓客資料。
- 支援 CSV / Excel 匯入。
- IndexedDB 作為主要本機資料庫。
- 多活動管理。
- 活動建立流程。
- 賓客管理。
- 群組管理。
- 既有拖拉排座與桌位圖。
- 既有自動排座的 preview-first 模型。
- 既有 JSON / CSV / PDF / PNG / SVG / AI prompt 匯出能力。
- 完整活動備份與還原。
- 本機資料風險提示與備份提醒。
- 桌面瀏覽器驗證。
- Cloudflare Pages 公開部署。

### 必須調整後才可做

以下項目方向可行，但不能照原計畫直接做：

- **移除 Firebase**：不能只刪 `firebase.js`，必須先建立 persistence adapter，讓 UI 和狀態邏輯不再直接知道 Firebase 或 IndexedDB。
- **移除 Google Sheets 同步**：保留 `useGoogleSheets()` 匯入，但要移除 `syncToGoogleSheets()` 作為公開版產品流程。
- **多活動管理**：現有 `AppState` 是單活動模型，必須包成 `EventRecord` 後再落 IndexedDB。
- **匯出/匯入**：現有 portable snapshot 可作為基礎，但公開版需要正式 schema version、事件 metadata、相容性檢查與匯入摘要。
- **Cloudflare Pages / Workers**：Pages 適合靜態前端；若之後要 Donate，需用 Pages Functions 或 Workers 處理 server-side 邏輯。
- **綠界 Donate**：可做，但不應放進 MVP；必須依綠界官方文件在 Workers 端產生與驗證 CheckMacValue，密鑰不得進前端。

### 從本計畫移除或延後

以下項目不放入本次 MVP：

- 手機版與平板版支援。
- 多人協作。
- 雲端同步。
- 付費會員制。
- Google OAuth / Google Drive 寫回。
- Firebase 私人同步版。
- 加密備份檔。
- 進階自動排座權重與距離最佳化。
- 完整金流 Donate。
- ATM / 超商代碼 / 超商條碼等小額贊助付款方式。

---

## 重要前置衝突

`.agents/agents.md` 與 `.agents/context.md` 目前仍描述內部私人版架構：

- `@engineer` 目標仍是 Firebase Realtime Database 跨裝置同步。
- `@engineer` constraint 寫著所有 state mutation 都要 auto-save 到 Firebase。
- `@qa` constraint 要測 Firebase concurrent edit。
- `.agents/context.md` 把 Firebase 寫成 core architecture rule。

這和本文件的公開版 Local-first 目標衝突。正式開始實作前，必須先建立「公開版 local-first 分支規則」：

- 公開版以 IndexedDB 為單一持久化來源。
- Firebase 僅保留在私人版或 legacy path，不得進公開版 bundle。
- Google Sheets 只讀取匯入，不再寫回同步。
- mobile/tablet 驗證不列入本計畫。
- 每個 Phase prompt 必須明確寫出本文件優先於舊 Firebase 角色描述。

這不是單純文件問題；如果不先處理，後續 agent 會按照舊角色規則把 Firebase sync 加回來。

---

## 執行原則

- 一個 Phase 只交給一種角色執行。
- 每個 Phase 都要有明確輸出 artifact。
- 每個 Phase 都要跑可證明的驗收。
- 不在前半段引入 Donate、Workers 或綠界，避免干擾本機資料主線。
- 不做手機版；桌面瀏覽器是唯一 UI 驗收目標。
- 不改變核心排座規則前，先加回歸測試。
- 若實作中發現 Firebase / Google Sheets 寫回仍被隱性依賴，停止該 Phase 並回到 Phase 1 重切 persistence boundary。

---

## MVP 範圍

MVP 只包含：

- 免登入。
- 公開版不連 Firebase。
- IndexedDB 本機儲存。
- 多活動管理。
- 活動建立 / 開啟 / 複製 / 刪除。
- Google Sheets 匯入。
- Excel / Google Sheets 貼上匯入。
- CSV 匯入。
- 既有賓客管理。
- 既有群組管理。
- 既有桌位圖與拖拉排座。
- 基礎自動排座。
- 基礎衝突檢查。
- 完整 JSON 專案匯出。
- 完整 JSON 專案匯入。
- 既有 PDF / PNG / SVG 匯出路徑保留。
- 本機資料與備份風險提示。
- Cloudflare Pages 部署。

---

## Phase 0：@qa 現況盤點與 Local-first 基線

### 角色

`@qa`

### 目標

先建立不可破壞的基線，並把 Firebase / Google Sheets / 匯出 / DnD / 自動排座的現況依賴列清楚。

### 工作內容

- 讀取 `.agents/context.md`。
- 盤點目前 source 中所有 Firebase 入口。
- 盤點所有 Google Sheets 匯入與同步入口。
- 盤點目前 JSON / CSV / PDF / PNG / SVG 匯出能力。
- 盤點目前 local-only 行為與 portable snapshot 行為。
- 建立 Local-first migration QA matrix。
- 明確列出本計畫不測手機版。

### 輸出 artifact

- `.agents/qa_scratch/local_first_phase0_baseline.md`
- `Plan/wedding-seat-local-first-phase0-baseline.md`

### 驗收

- `npm run lint`
- `npm run check:qa`
- `npm run check:portable-snapshot`
- `git diff --check`

### Gate

若 Phase 0 發現目前 portable snapshot 或 JSON 匯出不能完整 round-trip，Phase 1 不得開始。

---

## Phase 1：@engineer 建立 Persistence Boundary 並移除公開版 Firebase 依賴

### 角色

`@engineer`

### 目標

先把狀態持久化抽成可替換資料層，再把公開版切到 IndexedDB。不要在 UI component 裡直接呼叫 Firebase 或 IndexedDB。

### 工作內容

- 新增 persistence adapter 介面。
- 建立 IndexedDB store：
  - `events`
  - `eventSnapshots`
  - `settings`
- 將現有 Firebase save/load/subscribe 包成 legacy adapter。
- 公開版預設使用 IndexedDB adapter。
- 移除公開版 UI 的 Firebase 狀態、手動儲存到 Firebase、Firebase 儲存失敗提示。
- 移除公開版 Google Sheets 寫回同步入口。
- 保留 Google Sheets 匯入入口。
- 保留 legacy Firebase 檔案但不得進公開版執行路徑；若要保留私人版，需用明確 build flag 分流。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase1-persistence.md`

### 驗收

- 重新整理後資料保留。
- 關閉再開瀏覽器後資料保留。
- 搜尋 production build 不含 Firebase 狀態文案。
- 搜尋公開版 UI 不含「同步試算表」作為寫回流程。
- `npm run lint`
- `npm run check:qa`
- `npm run build`
- `git diff --check`

### Gate

若 IndexedDB adapter 尚未能 round-trip 完整 `AppState`，不得進 Phase 2。

---

## Phase 2：@designer 公開版入口與本機資料體驗

### 角色

`@designer`

### 目標

把目前偏內部工具的入口改成一般使用者能理解的桌面產品流程，但不改核心資料模型。

### 工作內容

- 新增公開版歡迎頁。
- 新增「建立活動 / 開啟活動 / 匯入備份」入口。
- 新增本機資料風險提示。
- 新增本機儲存狀態 UI：
  - 已儲存在本機
  - 儲存中
  - 儲存失敗
  - 上次本機儲存時間
  - 上次匯出備份時間
- 移除 Firebase 連線狀態在公開版 UI 的可見性。
- 保持桌面優先，不做手機版斷點重設。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase2-entry-ux.md`

### 驗收

- 桌面瀏覽器開站後不需要登入。
- 使用者能從入口建立或開啟活動。
- 無 Firebase 狀態文字。
- 無手機版驗收要求。
- `npm run lint`
- `npm run build`
- 桌面 Browser smoke：1366x768。

### Gate

若入口頁阻斷既有座位圖、匯入或匯出流程，必須在本 Phase 修復。

---

## Phase 3：@engineer 多活動資料模型

### 角色

`@engineer`

### 目標

把現有單一 `AppState` 包裝成可管理多活動的 `EventRecord`，但不要重寫 DnD、auto-seat 或 export 核心。

### 建議資料模型

```js
{
  id: string,
  schemaVersion: number,
  name: string,
  eventType: string,
  eventDate: string,
  venueName: string,
  defaultTableSize: number,
  createdAt: string,
  updatedAt: string,
  lastExportedAt: string | null,
  appState: AppState
}
```

### 工作內容

- 新增活動列表 CRUD。
- 新增建立活動流程。
- 新增複製活動。
- 新增刪除活動二次確認。
- 新增目前活動切換。
- 將現有單活動 state 寫入目前活動的 `appState`。
- 加入 schema version 與 migration helper。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase3-events.md`

### 驗收

- 可建立至少 3 個活動且資料互不污染。
- 活動切換後桌位與賓客正確切換。
- 刪除活動不影響其他活動。
- 重新整理後仍保留活動列表與目前活動。
- `npm run lint`
- `npm run check:qa`
- `npm run build`
- IndexedDB round-trip 測試。

### Gate

若活動切換會造成賓客消失、桌位重置或 unassigned pool 錯亂，不得進 Phase 4。

---

## Phase 4：@engineer 匯入、匯出與備份正式化

### 角色

`@engineer`

### 目標

把匯入匯出從「目前工具功能」提升成公開版的資料安全核心。

### 工作內容

- 正式化完整專案 JSON schema。
- 將 portable snapshot 轉成公開版活動備份格式。
- 匯出檔包含：
  - activity metadata
  - `schemaVersion`
  - `appState`
  - `tablePositions`
  - `unassignedGuestIds`
  - `partyRows`
  - `guestGroups`
  - `seatingRules`
  - `lockedAssignments`
  - 匯出時間
- 匯入時支援：
  - 建立為新活動
  - 覆蓋目前活動
  - schema 相容性檢查
  - 匯入摘要
  - 錯誤原因
- 保留 Google Sheets 匯入。
- 保留 Excel / Google Sheets 貼上匯入。
- 保留 CSV 匯入。
- 移除 Google Sheets 寫回同步。
- 新增備份提醒狀態。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase4-import-export.md`

### 驗收

- JSON export -> import -> compare 主要 state 等價。
- CSV / pasted table 匯入可建立賓客。
- Google Sheets 匯入仍可用。
- Google Sheets 寫回按鈕不存在於公開版。
- 匯入錯誤檔案有明確錯誤訊息。
- `npm run lint`
- `npm run check:portable-snapshot`
- `npm run check:phase0-import-party`
- `npm run check:qa`
- `npm run build`

### Gate

若完整備份無法還原成可繼續排座的活動，不得進 Phase 5。

---

## Phase 5：@designer 桌面排座工作區與備份提醒優化

### 角色

`@designer`

### 目標

讓公開版的核心工作區清楚表達「資料在本機」、「請定期備份」、「這是桌面工具」。

### 工作內容

- 調整總覽儀表板，移除 Firebase 語境。
- 加入本機資料安全提示。
- 加入備份提醒 banner / toast / dashboard item。
- 調整座位圖與匯出入口文案。
- 保留現有桌位圖、拖拉、群組、鎖定視覺語言。
- 強化危險操作提示：
  - 刪除活動
  - 覆蓋活動
  - 清除本機資料
- 不做手機版版面重排。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase5-desktop-ux.md`

### 驗收

- 桌面 1366x768 可完成：建立活動 -> 匯入 -> 排座 -> 匯出備份。
- 使用者可看見備份提醒。
- 危險操作有二次確認。
- 沒有 Firebase / 雲端同步誤導文案。
- `npm run lint`
- `npm run build`
- 桌面 Browser smoke。

### Gate

若使用者無法理解資料只存在本機，需先修正文案與 UI。

---

## Phase 6：@engineer 衝突檢查與自動排座保留強化

### 角色

`@engineer`

### 目標

保留現有 preview-first auto-seat，補齊公開版最需要的衝突檢查，不做進階最佳化。

### 工作內容

- 建立 conflict checker pure utility。
- 檢查：
  - 未安排賓客
  - 重複安排
  - 桌位超過容量
  - 空桌
  - 主桌未完成
  - same-table 群組被拆
  - locked assignment 被違反
  - 特殊餐食 / 備註提示
- 總覽頁與座位圖側邊欄顯示問題摘要。
- 問題可定位到賓客或桌位。
- 不做行動不便與場地距離自動判斷，除非 Phase 3 已有可靠場地元素座標。

### 輸出 artifact

- `Plan/wedding-seat-local-first-phase6-conflicts.md`

### 驗收

- conflict checker 有 focused smoke tests。
- auto-seat preview 仍不會直接改 state。
- 10-seat hard limit 仍生效。
- lockedAssignments 仍被 auto-seat 尊重。
- `npm run lint`
- `npm run check:phase1-data-integrity`
- `npm run check:phase3-auto-seat-groups`
- `npm run check:qa`
- `npm run build`

### Gate

若衝突檢查與實際座位 state 不一致，不得進 Phase 7。

---

## Phase 7：@qa MVP Release Gate

### 角色

`@qa`

### 目標

驗證公開版 MVP 可以給一般桌面使用者試用。

### 工作內容

- 執行 source review，不一次讀完整專案。
- 執行桌面 runtime smoke。
- 驗證資料不送 Firebase。
- 驗證 Google Sheets 只匯入不寫回。
- 驗證 IndexedDB reload persistence。
- 驗證 export/import round-trip。
- 驗證 DnD 基本流程。
- 驗證 auto-seat preview-first。
- 驗證 PDF / PNG / SVG 匯出入口仍可用。
- 驗證 build output 不含 Firebase config 或敏感 env。

### 輸出 artifact

- `.agents/qa_scratch/local_first_release_gate.md`
- `Plan/wedding-seat-local-first-phase7-qa-release.md`

### 驗收

- `npm run lint`
- `npm run check:qa`
- `npm run check:portable-snapshot`
- `npm run rules:check` 只在 legacy Firebase 檔案仍存在時作為非公開版檢查，不得作為公開版必要條件。
- `npm run build`
- `git diff --check`
- 桌面 Browser smoke。

### Gate

Release Gate 必須明確列出：

- 可公開測試。
- 不可公開測試。
- 剩餘 P0 / P1 / P2。

---

## Post-MVP Phase 8：@engineer Cloudflare Pages 部署

### 角色

`@engineer`

### 目標

把前端部署從 GitHub Pages 遷移到 Cloudflare Pages，但不加入 Donate。

### 工作內容

- 調整 Vite base path，避免 GitHub Pages subpath 假設殘留。
- 建立 Cloudflare Pages build 設定。
- 確認 production env 不含 Firebase secrets。
- 確認靜態 assets、PDF/PNG/SVG export path 正常。
- 保留 GitHub Pages 直到 Cloudflare Pages 驗證完成。

### 驗收

- Cloudflare Pages preview 可開。
- production build 可開。
- 主要匯入 / 排座 / 匯出流程可用。
- 前端 bundle 不含 Firebase config。

---

## Post-MVP Phase 9：@engineer Donate 技術 spike

### 角色

`@engineer`

### 目標

只做 Donate 技術驗證，不併入排座資料模型。

### 外部依據

- Cloudflare Pages Functions 可在 Pages 上執行 server-side code，適合處理表單、驗證與不應放在前端的動態邏輯。
  - https://developers.cloudflare.com/pages/functions/
- 綠界全方位金流是導轉式付款，需要導到綠界付款頁。
  - https://developers.ecpay.com.tw/2509/
- 綠界建立訂單使用 POST 到測試或正式 AioCheckOut V5 URL，且需以表單方式導轉。
  - https://developers.ecpay.com.tw/2862/
- 綠界 CheckMacValue 必須把 HashKey / HashIV 放在 server-side，且付款通知回來也必須驗證檢查碼。
  - https://developers.ecpay.com.tw/2902/

### 工作內容

- 建立 Cloudflare Pages Functions 或 Workers donate API。
- Workers secrets 保存：
  - MerchantID
  - HashKey
  - HashIV
  - stage/prod endpoint
- 前端只送金額與回傳 URL 所需資料。
- server-side 建立訂單與 CheckMacValue。
- server-side 接收 ReturnURL / payment notification。
- server-side 驗證 CheckMacValue。
- Donate 訂單不得讀取 IndexedDB 或排座資料。
- 第一版只驗證信用卡與 Apple Pay 可行性。

### 不做

- 不做公益捐款文案。
- 不做捐款收據。
- 不做會員系統。
- 不做與活動資料綁定。
- 不做 ATM / 超商代碼 / 超商條碼。

### 驗收

- stage 環境能建立訂單。
- stage payment notification 能驗證。
- HashKey / HashIV 不在前端 bundle。
- Donate API 不讀取活動資料。

---

## Post-MVP Phase 10：@qa 公開版最終 QA

### 角色

`@qa`

### 目標

在 Cloudflare Pages 上做最終公開版檢查。

### 工作內容

- 桌面 Chrome / Edge smoke。
- Safari 手動檢查列為建議，不納入阻斷 Gate。
- IndexedDB reload persistence。
- JSON export/import round-trip。
- Google Sheets import only。
- 確認無 Firebase network request。
- 確認無 Firebase config。
- 確認 no mobile support 文案或使用限制清楚。
- 若 Donate 已進入公開版，驗證 stage/prod 分流與 secrets 不外洩。

### 驗收

- 無 P0 / P1。
- P2 必須列入 release note。
- 可公開測試。

---

## 建議執行順序

1. Phase 0：`@qa` 現況盤點。
2. Phase 1：`@engineer` Persistence Boundary。
3. Phase 2：`@designer` 公開版入口與本機資料體驗。
4. Phase 3：`@engineer` 多活動資料模型。
5. Phase 4：`@engineer` 匯入、匯出與備份正式化。
6. Phase 5：`@designer` 桌面 UX 與備份提醒。
7. Phase 6：`@engineer` 衝突檢查與 auto-seat 強化。
8. Phase 7：`@qa` MVP Release Gate。
9. Phase 8：`@engineer` Cloudflare Pages。
10. Phase 9：`@engineer` Donate spike。
11. Phase 10：`@qa` 公開版最終 QA。

---

## 第一個可執行 Prompt

```text
請以 @qa 角色執行 Phase 0。

必讀：
- D:\Wedding\排座位\.agents\agents.md
- D:\Wedding\排座位\.agents\context.md
- D:\Wedding\排座位\Plan\wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md

注意：
- 本 Phase 以本計畫為準；舊 `.agents/context.md` 的 Firebase-first 描述是現況盤點對象，不是本次目標。
- 不做手機版驗證。
- 不改 src 程式碼。

輸出：
- D:\Wedding\排座位\.agents\qa_scratch\local_first_phase0_baseline.md
- D:\Wedding\排座位\Plan\wedding-seat-local-first-phase0-baseline.md

驗收：
- npm run lint
- npm run check:qa
- npm run check:portable-snapshot
- git diff --check
```

---

## 最終目標

Wedding Seat 公開版的目標是：

> 讓使用者不用登入、不連開發者雲端資料庫、不上傳賓客資料，也能在桌面瀏覽器完成活動排座、定期備份、並輸出給新人、會館、招待與印刷使用。

本次計畫的最重要排序是：

1. 先建立 Local-first persistence boundary。
2. 再建立多活動與備份還原。
3. 保留既有排座、群組、自動排座與匯出能力。
4. 最後才處理 Cloudflare Pages 與 Donate。
