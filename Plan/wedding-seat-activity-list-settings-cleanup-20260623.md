# 活動清單設定欄位清理任務

## 背景

使用 `.agents/agents.md` 的 `@engineer` 角色執行。使用者指出「桌數、每桌預設人數、桌型預設值、排位模式」不用寫在活動清單裡面。

## 目標

- 活動清單與編輯活動流程只呈現活動識別資訊，例如名稱、日期、場地、活動類型與預估人數。
- 建立活動仍保留初始桌數、每桌預設人數、桌型與排位模式設定，因為它們用來建立初始座位資料。
- 不變更 IndexedDB 事件資料契約、排座 state、備份或匯入/匯出 schema。

## 執行計畫

- [x] 讀取 `.agents/context.md` 與 `@engineer` 約束。
- [x] 定位活動清單與活動編輯表單來源。
- [x] 修改活動編輯與清單呈現。
- [x] 補強 focused regression 檢查。
- [x] 執行 lint 與 focused QA。

## Review

- `src/components/EventManager.jsx`：`編輯活動` 不再呈現或提交桌數、每桌預設人數、桌型預設值、排位模式；`建立活動` 仍保留這四個初始設定。
- `src/components/DashboardHome.jsx`：活動範本區說明改為一般建立活動文案，不再把桌數/容量/排位模式寫成活動清單描述。
- `scripts/check-phase3-events.mjs`：新增靜態合約檢查，防止編輯活動 payload 重新帶入四個設定欄位。
- 驗證：`npm run check:phase3-events`、`npm run lint`、`npm run check:qa` 均通過；本機瀏覽器檢查確認編輯 dialog 不含四個欄位，建立 dialog 仍含四個欄位，console error/warn 為 0。