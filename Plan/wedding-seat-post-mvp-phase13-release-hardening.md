# P13 @release Donate Release Hardening

- 日期：2026-06-23
- 角色：@release
- 狀態：completed-with-external-gate
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

Repo 內 release hardening 已完成：secrets 不在 bundle/repo、Donate Functions 使用 server env、focused smoke 覆蓋 stage checkout fields 與 notification。實際 ECPay stage merchant 付款導轉仍需部署環境 secrets。

## 完成內容

- `check-phase9-donate-spike` 驗證 stage endpoint、CheckMacValue、create/notify/status。
- `wrangler.jsonc` 不含 ECPAY merchant secrets。
- 需要 Cloudflare Pages 設定 `ECPAY_MERCHANT_ID`、`ECPAY_HASH_KEY`、`ECPAY_HASH_IV`、`DONATE_ORDERS` binding。

## 驗收與證據

- 本機可驗證 release contract；外部 stage 付款需 Cloudflare/ECPay credentials 才能完成。
- `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
