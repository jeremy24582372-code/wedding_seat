# P9 @engineer Backup Safety

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

完整快照匯出加入加密選項、加密快照可匯入、備份提醒 trigger utility 與清除全部本機資料流程。

## 完成內容

- `encryptedPortableSnapshot` 使用 WebCrypto PBKDF2 + AES-GCM，不保存密碼。
- `useExport` 在完整快照匯出時詢問是否加密。
- `App` 支援加密快照匯入與清除所有 IndexedDB/localStorage 相關資料。
- `backupReminder` 依未備份、7 天未備份、大量匯入、備份後修改次數產生提醒。

## 驗收與證據

- 錯誤密碼會丟解密錯誤，不改 current activity。
- `npm run check:portable-snapshot` 與 `npm run check:qa` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
