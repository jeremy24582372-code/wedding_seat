# Wedding Seating Helper

桌面瀏覽器用的公開版婚禮排座工具。這個版本是 Local-first：賓客資料與活動排座主要保存在使用者自己的瀏覽器 IndexedDB，不需要登入，也不把公開版資料同步到 Firebase。

## 目前產品範圍

- 免登入、桌面瀏覽器優先。
- 多活動管理：建立、切換、複製、刪除活動。
- Google Sheets / Excel 複製貼上匯入賓客資料。
- Google Sheets Web App URL 匯入；公開版不提供寫回或同步到試算表。
- 拖拉排座、群組、鎖定座位、自動排座 preview-first。
- JSON 完整備份 / 匯入還原。
- CSV、PDF、PNG、SVG、AI prompt 匯出。
- Cloudflare Pages production URL：`https://wedding-seat.pages.dev/`。

手機、平板、多裝置同步、雲端協作與會員制不在目前公開版範圍。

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

`src/firebase.js`、`src/hooks/useFirebase.js`、`src/utils/legacyFirebasePersistence.js`、`database.rules.json`、`firebase.json` 只保留作為 legacy/private sync 參考。公開版 runtime 不應依賴 Firebase status、Firebase autosave、Firebase env 或 Google Sheets write-back。

Google Sheets Apps Script Web App URL 由每位使用者在「匯入清單」窗格自行貼上；若按下「儲存網址」，只會保存在該瀏覽器的 localStorage，不應放進公開建置環境變數。
