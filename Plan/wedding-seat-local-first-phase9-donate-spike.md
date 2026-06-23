# Phase 9 @engineer：Donate Spike

## 狀態

完成技術 spike。Donate 以 Cloudflare Pages Functions 實作 server-side ECPay checkout 建立與 payment notification 驗證，不讀取、不寫入排座資料，也未接入公開 UI。

## 外部依據

- Cloudflare Pages Functions：`https://developers.cloudflare.com/pages/functions/`
- ECPay AioCheckOut V5 建立訂單：`https://developers.ecpay.com.tw/2862/`
- ECPay CheckMacValue：`https://developers.ecpay.com.tw/2902/`

## 變更摘要

- 新增 `functions/api/donate/_ecpay.js`：
  - stage/prod endpoint 分流
  - server-side env 驗證：`ECPAY_MERCHANT_ID`、`ECPAY_HASH_KEY`、`ECPAY_HASH_IV`
  - 金額 bounded validation
  - `Credit` 與 `ApplePay` spike path
  - Taiwan trade date formatting
  - ECPay URL encode + SHA256 + uppercase `CheckMacValue`
  - constant-time CheckMacValue compare
- 新增 `functions/api/donate/create.js`：接收 JSON request，回傳 ECPay form action/fields；缺少 merchant secrets 時回 `503`。
- 新增 `functions/api/donate/notify.js`：解析 ECPay form notification，驗證 CheckMacValue，合法通知回 `1|OK`。
- `wrangler.jsonc` 只提交非機密 vars：`PUBLIC_BASE_URL`、`ECPAY_STAGE`。
- ECPay merchant secrets 不寫入 repo、不寫入前端、不寫入 `wrangler.jsonc`。

## 隔離要求

- Donate functions 不 import `src/`。
- Donate functions 不讀取 `indexedDB`、`localStorage`、`appState`、`guests`、`tables`、`partyRows`、`guestGroups`、`lockedAssignments` 或 `seatingRules`。
- Donate checkout response 明確標示 `safety.readsActivityData === false` 與 `safety.storesOrder === false`。
- `ReturnURL` 固定指向 server-side notify endpoint。
- `OrderResultURL` 僅允許停留在 `PUBLIC_BASE_URL` 同 origin。

## 驗證命令

- `npm run check:phase9-donate-spike`：通過
- 官方 CheckMacValue SHA256 sample：產出 `6C51C9E6888DE861FD62FB1DD17029FC742634498FD813DC43D4243B5685B840`，與文件一致
- stage checkout endpoint：`https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5`
- valid notification：回 `1|OK`
- tampered notification：CheckMacValue 驗證失敗
- ApplePay spike path：`ChoosePayment === 'ApplePay'`

## 限制

正式 Donate 上線前仍需在 Cloudflare Pages 設定真實 `ECPAY_MERCHANT_ID`、`ECPAY_HASH_KEY`、`ECPAY_HASH_IV`，並用 ECPay stage/prod merchant 做實際付款導轉驗證。本 Phase 完成的是 server-side 技術 spike 與可測合約，不把金流綁進排座資料模型。

## Review

Phase 9 gate 通過。Donate 維持獨立 server-side spike，和 IndexedDB local-first 排座資料完全隔離。
