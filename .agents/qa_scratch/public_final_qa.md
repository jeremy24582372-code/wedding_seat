# Public Final QA Scratch

## Scope

- Public host: Cloudflare Pages `https://wedding-seat.pages.dev/`.
- Runtime storage: IndexedDB local-first.
- Spreadsheet scope: Google Sheets import-only; no write-back or sync.
- Donate scope: Cloudflare Pages Functions server-side spike; isolated from seating data.
- UI support scope: desktop browsers only.

## Release Status

- P0：無。
- P1：無。
- P2：bundle size warning, non-desktop viewport support, Safari manual check, and formal ECPay merchant payment verification remain follow-up items.

## Verification Notes

- Cloudflare Pages project `wedding-seat` verified by API: production branch `localstorage`, build command `npm run build`, output directory `dist`.
- Cloudflare Pages production/preview env keys verified for the public contract: `ECPAY_STAGE`, `PUBLIC_BASE_URL`, `VITE_BASE_PATH`; no `VITE_SHEETS_URL`, `VITE_FIREBASE_*`, or `VITE_PASSWORD_HASH` keys should be injected into public builds.
- Existing production deployment `2354783c` observed as `success` on `2026-06-22T08:08:15Z`.
- Online HTTP asset check passed for HTML, JS, CSS, and logo assets.
- Local Chrome CDP smoke passed after production build: create activity, add guest, reload IndexedDB persistence, export portable snapshot, verify Google Sheets import-only UI, and confirm no Firebase network requests.
- `npm run check:qa` passed after rerunning the same command with escalation for the known Vite/Rolldown sandbox `spawn EPERM` build issue.
- Node gates passed individually for Phase 8, Phase 9, portable snapshot, activity backup, conflict checks, lint, build, and diff hygiene.