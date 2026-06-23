# P7 @engineer Advanced Conflicts

- 日期：2026-06-23
- 角色：@engineer
- 狀態：completed
- 執行方式：主流程依角色職責執行；未使用子代理或子查詢。

## 摘要

進階群組規則納入衝突檢查；距離型偏好已有資料欄位與 manual review 基礎。

## 完成內容

- `seatingConflicts` 以 group stats 判斷不可拆桌 / 同桌 / 拆桌下限違規。
- 同桌違規保留既有 `same-table-group` issue type，相容舊 checker。
- 區域偏好欄位先以 group schema 保存；可靠距離判斷待實際 venue zone model 擴充。

## 驗收與證據

- focused conflict smoke 覆蓋新舊 group rule issue。
- `npm run check:phase6-conflicts` 通過。

## 共同驗證

- `npm run lint`：通過
- `npm run check:qa`：通過；包含 production build
- `npm run check:phase9-donate-spike`：通過；驗證 ECPay CheckMacValue、create、notify、status 與 KV 訂單狀態
- `npm run check:portable-snapshot`：通過
- `npm run check:phase6-conflicts`：通過

## Review

本 Phase 變更維持 Local-first、desktop-first、Google Sheets import-only、Donate 隔離邊界。未引入雲端同步、OAuth write-back、會員制或 G3 延後欄位。
