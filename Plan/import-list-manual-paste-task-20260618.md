# 匯入清單手動貼上窗格任務

日期：2026-06-18
更新：2026-06-22

## 目標

將「匯入清單」調整為先開啟匯入窗格，讓使用者能清楚知道需要準備的欄位，並可直接貼上表格資料完成匯入；「貼上資料」區塊本身就是類 Excel 的可編輯資料格線，支援數百筆賓客在同一個捲動表格中檢查。既有 Google Sheets 匯入能力保留在同一窗格內，並允許使用者直接填入 Apps Script Web App URL。

## 欄位合約

必要欄位：
- `姓名`：必填，用來識別來源列與更新既有資料。
- `關係分類`：可填內建分類或自訂分類，空白時使用既有安全預設。

建議欄位：
- `桌次`：可填 `1桌`、`第1桌`、`1`，空白代表先放未分配。
- `人數`：空白時以 1 位處理，超過每桌上限時沿用既有安全截斷規則。

貼上格式：
- 支援從 Excel / Google Sheets 複製出的 tab 分隔資料。
- 支援第一列有標題；若沒有標題，依序視為 `姓名 / 關係分類 / 桌次 / 人數`。
- 支援逗號分隔的簡單 CSV。
- 貼上資料區直接接收 Excel / Google Sheets 複製內容，不再使用 textarea 或「轉成表格」步驟。
- 大量資料在同一個捲動表格中承載，列元素使用 `content-visibility: auto` 降低離屏渲染負擔。
- Google Sheets 匯入接受使用者在窗格中填入的 Apps Script Web App URL，並可儲存在瀏覽器 `localStorage` 供下次使用。

## 實作計畫

- [x] 讀取既有匯入流程與資料合約。
- [x] 新增純函式解析貼上資料，重用既有 `normalizeSheetGuestRows()`。
- [x] 新增匯入窗格 UI：欄位說明、Google Sheets URL 匯入入口、直接貼上的表格區。
- [x] 將「貼上資料」改成類 Excel 資料格線，支援直接貼上、逐格編輯與表頭 `+` 補列。
- [x] 將 Dashboard、賓客頁、座位圖工具列的「匯入清單」都導向新窗格。
- [x] 補上焦點 smoke 測試，涵蓋手動貼上解析與 UI 合約。
- [x] 執行 lint、匯入 smoke、designer UX smoke、build 或同等驗證。

## 驗收標準

- 使用者點「匯入清單」後不會直接送出匯入，而是看到窗格。
- 窗格明確列出 `姓名 / 關係分類 / 桌次 / 人數`，並說明必填與可空白欄位。
- 貼上含標題資料可匯入；貼上無標題資料也可依預設順序匯入。
- 貼上大量資料後可在同一個捲動格線中檢查，編輯後再統一匯入。
- 空白姓名列不匯入，完全沒有可匯入資料時顯示錯誤。
- Google Sheets 匯入仍可從窗格內執行，使用者可填入網址，並沿用既有 loading 與 toast 摘要。

## Review

完成：
- `parsePastedGuestRows()` 支援 tab 貼上、簡單 CSV、標題列辨識、無標題預設順序與空白姓名列略過。
- `parsePastedGuestRows()` 會回傳 draft rows，`normalizePastedGuestDraftRows()` 可將格線編輯後的資料重新正規化匯入。
- `ImportGuestsModal` 會列出 `姓名 / 關係分類 / 桌次 / 人數`，提供錯誤訊息、Google Sheets URL 匯入入口與可直接貼上的 spreadsheet 格線。
- 匯入窗格主體只保留三個主要 section：`需要的資料欄位`、`Google Sheets 匯入`、`貼上資料`。
- `貼上資料` 不再有 textarea、`轉成表格`、分頁控制；使用者直接在第一格貼上整段 Excel / Google Sheets 資料。
- 資料格線左側固定欄位與列號，右側保留灰色工作區，表頭最右側以 `+` 補 10 列，列元素使用 `content-visibility: auto`。
- `useGoogleSheets()` 可接受匯入窗格傳入的 URL override；窗格可將 URL 儲存在 `localStorage`。
- `DashboardHome`、`GuestDashboard`、`Toolbar` 的匯入入口已改為開啟窗格。

驗證：
- `npm run check:phase0-import-party` 通過。
- `npm run check:phase4-designer-ux` 通過。
- `npm run lint` 通過。
- `git diff --check` 通過，僅有既有 LF/CRLF 提示。
- `npm run build` 在 sandbox 內遇到既有 Vite/Rolldown `spawn EPERM`；依 KB lesson 043 判定為環境型態，已嘗試提升權限重跑但平台用量限制拒絕，因此此輪 production build 未完成。
- Browser QA 本輪未完成：Browser 安全策略拒絕操作 `http://127.0.0.1:5173`，因此未用瀏覽器證明新 spreadsheet 版畫面。

限制：
- Google Sheets URL 仍需是已部署的 Apps Script Web App URL；一般 Google Sheet 分享網址無法直接被前端讀取。
- RTDB 雙客戶端衝突恢復仍是既有 QA 腳本標記的 live integration 驗證缺口，這次匯入窗格沒有擴大該範圍。
- 此輪仍需在可操作瀏覽器與可提升權限 build 的環境補做 rendered QA / production build。
