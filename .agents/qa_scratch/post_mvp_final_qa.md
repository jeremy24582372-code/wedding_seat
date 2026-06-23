# Post-MVP Final QA

- 日期：2026-06-23
- 角色：@qa
- 範圍：`Plan/wedding-seat-omitted-feasible-updates-report.md` P1-P13 本機可驗證項目。
- 執行方式：未使用子代理；主流程依 `.agents/agents.md` 角色職責檢查。

## 驗證命令

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過
- `git diff --check`：通過；僅有 Windows LF/CRLF warning。

## 覆蓋項目

- Activity schema：IndexedDB event metadata、portable snapshot、初始桌數/容量/桌型。
- Guest UX：活動欄位、賓客搜尋/篩選/新增/編輯/複製。
- Group rules：schema、stats、違規提示與 UX 控制。
- Floor model/UX：per-table 2-16 capacity、桌型、venue elements CRUD、DND 容量邊界。
- Import wizard：paste、Apps Script URL、Excel/CSV 檔、公開 Google Sheets URL，檔案/CSV 先預覽後匯入。
- Backup safety：提醒 trigger、一般/加密完整快照、加密匯入、清除全部本機資料。
- Donate：KV order lifecycle、create/notify/status、前端自願贊助 panel、secrets 不進前端。

## Release Gate

- 本機 source 與 automated smoke 已通過。
- 外部 ECPay stage 實際付款導轉與 production URL smoke 需要 Cloudflare Pages secrets、`DONATE_ORDERS` binding 與 ECPay merchant 才能在部署環境執行。
