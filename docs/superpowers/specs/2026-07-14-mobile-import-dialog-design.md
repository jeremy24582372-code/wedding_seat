# 行動版完整快照匯入選擇視窗設計

## 目標

在 760px 以下，使用者從「座位圖 → 更多 → 匯入」進入 App 層級的選擇視窗，再點選「匯入完整快照」開啟既有系統檔案選擇器。761px 以上保留目前的 Toolbar 下拉選單。

本次只改善入口層級與 Safari 行動操作直覺性，不改變完整快照格式、檔案驗證、建立新活動／覆蓋目前活動確認流程、IndexedDB 或任何排座資料契約。

## 已核准方案

採用方案 B：手機先顯示與匯出一致的 App 層級對話框，再由唯一選項開啟系統選檔。這比直接開啟原生選檔多一次點擊，但能在進入可能覆蓋資料的還原流程前，清楚說明來源格式與後續確認步驟。

## 架構

### 共用行動選項視窗

抽出小型 `MobileOptionsDialog` 作為純呈現元件，統一處理：

- App 層級 backdrop、Visual Viewport、安全區與水平溢位。
- `role="dialog"`、`aria-modal="true"`、標題與說明關聯。
- 初始焦點、Tab 範圍、Escape、backdrop 關閉與焦點返回。
- 分組標題、44×44px 以上選項與既有設計 Token。
- 選項點擊時先要求關閉對話框，再同步執行原有 callback。

`ExportOptionsDialog` 改為只提供匯出分組與 callback；新增 `ImportOptionsDialog` 提供完整快照匯入文案與 callback。共用元件不讀寫 App 狀態，也不理解匯入／匯出資料格式。

### App 狀態

`App` 新增 `mobileImportDialogOpen`，並在 DnD 工作區之外、與匯出視窗同一 modal layer 條件渲染 `ImportOptionsDialog`。

- 開啟匯入視窗時關閉行動匯出視窗。
- 開啟匯出視窗時關閉行動匯入視窗。
- 離開 760px 以下模式、切換工作區或關閉更多工具時，同時清除兩個行動視窗狀態。
- 匯入選項沿用 `handleOpenSnapshotImport`，繼續觸發既有隱藏檔案 input。

### Toolbar 路由

維持單一 `Toolbar` 實例：

- 760px 以下：「匯入」使用 `aria-haspopup="dialog"`，控制 `mobile-import-options-dialog`，不渲染內嵌下拉。
- 761px 以上：「匯入」使用 `aria-haspopup="menu"`，保留既有單項下拉與 `btn-import-portable-snapshot`。
- 行動視窗中的選項也保留 `btn-import-portable-snapshot`；因兩種 viewport 不會同時渲染，不會產生重複 ID。
- `匯入賓客`、`匯入範例` 與 onboarding targets 保持不變。

## 視覺與文案

- 標題：`選擇匯入方式`
- 說明：`從完整快照還原排座資料。選擇檔案後，系統會再確認要建立新活動或覆蓋目前活動。`
- 分組：`活動備份`
- 選項：`匯入完整快照`
- 補充格式：在說明中標示支援 JSON 與加密快照，不新增額外說明卡或警告色。

視窗沿用現有匯出視窗的尺寸、間距、背景與關閉按鈕；單一選項仍維持雙欄系統中的完整可用寬度，避免看起來像殘缺的半格按鈕。

## 操作流程

1. 使用者在 760px 以下開啟「更多」。
2. 點選「匯入」。
3. App 層級視窗出現，初始焦點落在「匯入完整快照」。
4. 點選該選項後視窗關閉，既有 `handleOpenSnapshotImport()` 同步開啟系統檔案選擇器。
5. 取消選檔時不改變資料；焦點回到 Toolbar 的「匯入」。
6. 選擇檔案時沿用既有解析、錯誤 toast 與建立新活動／覆蓋目前活動確認流程。

Escape 或 backdrop 只關閉選擇視窗，保留「更多工具」sheet，並將焦點返回「匯入」。

## 錯誤與安全邊界

- 取消原生選檔視為正常路徑，不顯示錯誤。
- 無效、無法解析或不支援的檔案繼續由 `handleSnapshotFileChange` 處理。
- 不提前解析檔案、不繞過覆蓋確認、不改變 `.json`／`.encrypted` accept 契約。
- 對話框不持有檔案內容，也不新增 persistence 或網路行為。

## 驗證標準

### 自動守門

- 先擴充 `scripts/check-mobile-workspace.mjs`，並確認因缺少行動匯入視窗契約而 RED。
- 守門必須檢查 App 層級掛載、760／761 路由、共用 focus scope、穩定 ID、檔案 callback 與單一 Toolbar。
- 執行 `npm run check:mobile-workspace`、相關匯入／快照 gate、`npm run lint` 與 `npm run build`。

### 瀏覽器互動

- 375px、390px、430px、760px：視窗位於 App modal layer，無水平溢位，初始焦點正確，控制至少 44×44px。
- Escape、關閉按鈕與 backdrop：只關閉視窗，更多工具保持開啟，焦點回到「匯入」。
- 點選「匯入完整快照」：視窗關閉並觸發既有檔案選擇流程；取消不修改資料。
- 761px：維持桌機 `role="menu"` 與單一 menuitem，沒有行動匯入視窗。
- 1440px：既有桌機下拉的視覺與命中行為不回歸。
- 頁面 identity、framework overlay 與 console error／warn 必須檢查。

真實 iPhone Safari 仍是最終 WebKit smoke boundary；Chromium 驗證不能宣稱涵蓋 Safari 原生檔案選擇器實作。

## 非目標

- 不把「匯入賓客」或「匯入範例」移入此視窗。
- 不修改快照格式、解密、解析或覆蓋確認。
- 不修正 761–1180px 既有 Toolbar overflow 裁切問題。
- 不新增 npm 相依套件。
