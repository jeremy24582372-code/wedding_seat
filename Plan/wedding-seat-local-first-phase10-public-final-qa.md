# Phase 10 @qa：Public Final QA

## 狀態

完成公開版 final QA gate。公開版可進行桌面瀏覽器公開測試；手機、平板、多裝置同步、雲端協作與 Google Sheets write-back 不在本次範圍。

## Release Verdict

可公開測試：是，限桌面瀏覽器公開版。

不可公開測試：手機 / 平板版、多裝置同步、雲端協作、Google Sheets write-back、雲端儲存排座資料、正式 Donate 金流收款。

## 覆蓋範圍

- Cloudflare Pages：canonical URL `https://wedding-seat.pages.dev/`，build output `dist`，production/preview env 無 Firebase/password/Sheets URL legacy keys。
- IndexedDB：活動、賓客、桌次與座位仍採 local-first browser storage。
- Google Sheets import-only：保留匯入能力，Apps Script URL 由各使用者自行輸入/儲存在本機瀏覽器，不提供同步或寫回試算表流程。
- Donate：Cloudflare Pages Functions server-side spike 已驗證 ECPay CheckMacValue、stage checkout fields 與 notification handler，不讀取排座資料。
- Public runtime：不暴露 Firebase config、password gate 或 legacy sync flow。
- Desktop smoke：本機 production build 以 Chrome CDP 驗證建立活動、建立賓客、reload persistence、portable snapshot 匯出、Google Sheets import-only UI、無 Firebase network request。

## 驗證紀錄

- `npm run lint`：通過
- `npm run check:portable-snapshot`：通過
- `npm run check:phase4-activity-backup`：通過
- `npm run check:phase6-conflicts`：通過
- `npm run check:phase8-cloudflare-pages`：通過
- `npm run check:phase9-donate-spike`：通過
- `VITE_BASE_PATH=/ npm run build`：通過
- `npm run check:qa`：通過。sandbox 內第一次在 Vite/Rolldown production build 遇到已知 `spawn EPERM`；依 lessons 以同一命令升權重跑後完整通過。
- `git diff --check`：通過，只有既有 CRLF warning
- Online Cloudflare HTTP asset check：HTML/JS/CSS/logo 都為 `200`
- Browser smoke result：`ok: true`，snapshot guest count `1`，network request count `43`，無 Firebase request、無 console/page error

## P0 / P1 / P2

- P0：無。
- P1：無。
- P2：
  - Vite bundle 大於 500 kB 警告仍存在；目前 JS 約 839 kB、CSS 約 139 kB，不阻斷桌面公開測試。
  - 手機與平板仍不在本次公開版範圍。
  - Donate 為 server-side spike；正式金流上線前仍需 Cloudflare secrets、ECPay stage/prod merchant 與實際付款導轉驗證。
  - Safari 手動檢查列為建議項，不納入阻斷 gate。

## Review

Phase 10 gate 通過。公開版主線是 Cloudflare Pages + IndexedDB local-first + Google Sheets import-only。不得宣稱支援雲端協作、多裝置同步、手機版或 Google Sheets write-back。
