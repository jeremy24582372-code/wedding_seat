# Safari 行動版贊助頁全螢幕改版

**角色：** `@mobile-designer`

**目標：** 修正 iPhone Safari 贊助面板的半透明穿透與 viewport 裁切，並將 `<= 760px` 改為實心全螢幕付款介面；`>= 761px` 保留桌面 popover。

## 已確認設計

- 手機使用全螢幕 modal，QR Code 不渲染，直接付款為主要操作。
- 桌面保留四組 ECPay QR Code、固定金額與 header popover。
- 不修改 ECPay API、付款網址、QR 資產、IndexedDB、排座資料或共享透明 surface token。
- 不新增 npm dependency，並保留工作區現有未提交變更。
- 本次執行未使用子代理。

## 執行清單

- [x] 建立現況 focused gate 基準。
- [x] 實作 AppShell 手機 modal／桌面 popover 雙模式。
- [x] 優化 DonatePanel 資訊層級、狀態、CTA 與可及性。
- [x] 新增 Donate focused gate 並更新既有 UI 契約。
- [x] 驗證 375、390、430、760、761 與桌面 viewport。
- [x] 通過 focused gates、lint、build 與 scoped diff 檢查。

## Review Evidence

- Static gates passed:
  - `npm run check:donate-mobile`
  - `npm run check:overview-mobile`
  - `npm run check:phase4-designer-ux`
  - `npm run check:mobile-workspace`
  - `npm run check:phase9-donate-spike`
  - `npm run lint`
- Production build:
  - Sandboxed `npm run build` hit the known Vite/Rolldown Windows `spawn EPERM` boundary while loading `vite.config.js`.
  - Escalated `npm run build` completed successfully.
  - `npm run check:qa` also reached and completed its internal production build.
- Browser QA via system Chrome CDP passed:
  - Mobile: `375x667`, `390x844`, `430x932`, `760x900` all rendered `.donate-dialog[data-mobile-modal="true"]` full-screen, opaque, no desktop popover, no QR DOM, 2-column amount grid, 44px close target, 52px CTA, separate ECPay tab target, and focus returned to the Donate button after close.
  - Desktop: `761x900` and `1024x768` rendered the header popover, kept QR visible, and used an opaque background.
  - Artifacts: `output/playwright/donate-safari-mobile-20260720/qa-donate-cdp-results.json`, `mobile-390x844-donate.png`, `desktop-761x900-donate.png`.
- Scoped `git diff --check` passed for this task's source, script, and plan files with only existing LF/CRLF warnings.
- Aggregate QA status:
  - `npm run check:qa` passed this task's new Donate gate and all subsequent source/build gates it reached.
  - It remains red only at the known unrelated Phase 10 baseline blocker: missing `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md`.
