# Phase 8 @engineer：Cloudflare Pages Public Runtime

## 狀態

完成。Cloudflare Pages public runtime 已設定為公開版主線，canonical URL 為 `https://wedding-seat.pages.dev/`，production branch 為 `localstorage`，build command 為 `npm run build`，output directory 為 `dist`。

## 變更摘要

- 新增 `wrangler.jsonc`，記錄 Pages output、compatibility date、`nodejs_compat`、`PUBLIC_BASE_URL` 與 `ECPAY_STAGE`。
- 保留 Vite GitHub Pages fallback `/wedding_seat/`，並讓 Cloudflare production 可用 `VITE_BASE_PATH=/` 切到 root assets。
- 更新 `.github/workflows/deploy.yml`：GitHub Pages 相容流程只保留 `VITE_BASE_PATH: /wedding_seat/`，不注入 `VITE_SHEETS_URL`、舊 Firebase 或 password env。
- 更新 Cloudflare Pages project production/preview env：只保留 `VITE_BASE_PATH`、`PUBLIC_BASE_URL`、`ECPAY_STAGE`；Google Sheets URL 由使用者在瀏覽器自行輸入/儲存。
- 遠端 production/preview 已清除 `VITE_FIREBASE_*` 與 `VITE_PASSWORD_HASH`，Cloudflare API 驗證 `legacy_present: []`。
- `.agents/context.md` 已補上 Cloudflare Pages production facts 與 public env boundary。

## 遠端 Cloudflare 驗證

- Project：`wedding-seat`
- Production URL：`https://wedding-seat.pages.dev/`
- Production branch：`localstorage`
- Build command：`npm run build`
- Output directory：`dist`
- Latest observed production deployment：`2354783c`，status `success`，created `2026-06-22T08:08:15Z`，commit `76144a8f1ca2c8d6e64d78281148a56e4c3bc46b`
- Online HTTP asset check：HTML `200 text/html`，JS asset `200 application/javascript`，CSS asset `200 text/css`，logo `200 image/png`
- Online HTML scan：未偵測 Firebase config 字串

## 驗證命令

- `npm run check:phase8-cloudflare-pages`：通過
- `VITE_BASE_PATH=/ npm run build`：通過。Codex Windows sandbox 曾對 Vite/Rolldown `spawn` 回報 `EPERM`，依既有 sandbox 規則用同一命令升權重跑後通過。
- `git diff --check`：通過，只有既有 CRLF warning

## Review

Phase 8 gate 通過。Cloudflare Pages 已是公開版主線；GitHub Pages 只作相容部署流程保留。公開 runtime 不注入 Firebase/password/Sheets URL env，排座資料仍只在使用者瀏覽器 IndexedDB。
