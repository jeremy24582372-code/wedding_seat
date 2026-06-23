# P12 @designer Donate UX

- 日期：2026-06-23
- 角色：@designer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

總覽新增自願贊助 panel，金額 preset、自訂金額、付款方式與隱私說明清楚標示，付款不影響排座功能。

## 完成內容

- 新增 `DonatePanel`，呼叫 `/api/donate/create` 後以 ECPay form 導轉。
- 支援 NT$66/168/520 preset、自訂金額、Credit/Apple Pay。
- URL 帶回 order id 時可查 `/api/donate/status`。
- 文案使用自願贊助，不宣稱公益捐款、抵稅或收據。

## 驗收與證據

- Donate UI 不要求登入，不讀排座 state。
- `npm run lint` 與 `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
