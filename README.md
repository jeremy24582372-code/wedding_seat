# 排座位幫手

支援桌面與手機瀏覽器的公開版婚禮排座工具。這個版本是 Local-first：賓客資料與活動排座主要保存在使用者自己的瀏覽器 IndexedDB，不需要登入，也不把公開版資料同步到 Firebase。

## 目前產品範圍

- 免登入，支援桌面與手機瀏覽器完整編輯；視窗寬度 760px 以下使用手機工作區，761px 以上使用桌面工作區。
- 多活動管理：建立、切換、複製、刪除活動。
- Google Sheets / Excel 複製貼上匯入賓客資料。
- Google Sheets Web App URL 匯入；公開版不提供寫回或同步到試算表。
- 拖拉排座、群組、鎖定座位、自動排座 preview-first。
- JSON 完整備份 / 匯入還原。
- CSV、PDF、PNG、SVG 匯出。
- Cloudflare Pages production URL：`https://wedding-seat.pages.dev/`。

多裝置同步、雲端協作與會員制不在目前公開版範圍；手機版資料仍只保存在目前使用的瀏覽器中。

## 手機工作區操作

- 底部導覽提供「畫布」、「賓客」、「物件」與「更多」四個入口；畫布保持全高，其他功能以工作面板開啟。
- 在畫布空白處單指拖曳可平移，雙指縮放可調整檢視比例。
- 先點選桌位或場地物件，再從「物件」面板編輯名稱、位置、尺寸、旋轉、鎖定、圖層或刪除。
- 賓客卡片可正常上下捲動；按住拖曳把手約 250ms 後可拖動排座，也可使用批次指派作為非拖曳操作方式。
- 「更多」面板提供桌面版既有的匯入、備份、還原、復原／重做與匯出功能。

## 開發指令

```bash
npm install
npm run lint
npm run check:qa
npm run build
```

本機開發：

```bash
npm run dev
```

Cloudflare Pages production build 使用根路徑：

```powershell
$env:VITE_BASE_PATH='/'; npm run build
```

GitHub Pages 相容 build 使用 `/wedding_seat/`：

```powershell
$env:VITE_BASE_PATH='/wedding_seat/'; npm run build
```

## Cloudflare Pages

Cloudflare Pages 專案名稱：`wedding-seat`

- Production branch：`localstorage`
- Build command：`npm run build`
- Output directory：`dist`
- Production env：`VITE_BASE_PATH=/`、`PUBLIC_BASE_URL=https://wedding-seat.pages.dev`、`ECPAY_STAGE=true`
- Production env 不得包含 `VITE_FIREBASE_*` 或 `VITE_PASSWORD_HASH`

`wrangler.jsonc` 記錄 Pages Functions runtime 設定與公開 URL。金流相關密鑰不得寫入 `wrangler.jsonc` 或前端環境變數。

## Donate 技術 Spike

`functions/api/donate/` 只做 ECPay server-side 技術驗證，尚未接入公開 UI，也不讀取 IndexedDB、活動、賓客或座位資料。

需要在 Cloudflare Pages Functions 設定的 secrets：

- `ECPAY_MERCHANT_ID`
- `ECPAY_HASH_KEY`
- `ECPAY_HASH_IV`

非機密 runtime vars：

- `PUBLIC_BASE_URL=https://wedding-seat.pages.dev`
- `ECPAY_STAGE=true`

驗證：

```bash
npm run check:phase9-donate-spike
```

## Legacy Firebase

舊版 Firebase 與 Google Sheets 回寫相關檔案（`src/firebase.js`、`src/hooks/useFirebase.js`、`src/utils/legacyFirebasePersistence.js`、`src/utils/manualSave.js`、`src/utils/googleSheetsPayload.js`、`src/utils/googleSheetsSyncResponse.js`、`database.rules.json`、`.firebaserc`、`firebase.json`）已封存於唯讀分支 `legacy-firebase-archive`，並自公開分支工作樹移除。公開版 runtime 不依賴 Firebase status、Firebase autosave、Firebase env 或 Google Sheets write-back。

Google Sheets Apps Script Web App URL 由每位使用者在「匯入賓客」窗格自行貼上；若按下「儲存網址」，只會保存在該瀏覽器的 localStorage，不應放進公開建置環境變數。
