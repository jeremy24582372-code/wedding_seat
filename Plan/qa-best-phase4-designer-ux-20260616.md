# QA Best Execution Plan Phase 4 Designer UX

日期：2026-06-16
唯一角色：`@designer`

## Design Read

這是桌機優先的婚禮排座 spatial editor，不是行銷頁。Phase 4 採用高可讀、低干擾的產品 UI：維持現有設計 token、深色/暖中性色語言與 8px radius 系統，只把風險狀態提升為可理解、可取消、可確認的 React UI。

## Scope

1. 將 Phase 3 floor export warning result 從阻斷式 `window.confirm` 升級為 React confirm dialog。
2. 匯出風險介面必須顯示 warning message、姓名碰撞、實際桌距、需求桌距與目前 `source-position` 模式說明。
3. 提供「返回調整」與「仍要匯出」兩條明確路徑。
4. 鎖定座位手動覆蓋改走同一個非阻斷式 confirm UI。
5. ErrorBoundary 增加不假設 Firebase 一定成功的恢復操作。
6. 建立 Firebase 儲存失敗的 header-level visual spec，供 Phase 5 接 autosave failure。

## Non-goals

- 不修改資料模型。
- 不修改 floor design geometry / source-position / aligned-grid 演算法。
- 不修改 Firebase autosave/retry/conflict 策略。
- 不新增 npm dependency。
- 不做 mobile/tablet 驗證；本專案預設 desktop-only。

## UX Contract

- `source-position` 是預設匯出模式：保留互動畫布桌位比例，只做 uniform scale/translate。
- `aligned-grid` 是明確 opt-in 的重排語意，UI 不得在 warning 時自動切換。
- Warning dialog 預設 focus 在取消/返回調整，Escape 取消。
- Confirm button 文案必須包含「仍要」語意，避免誤觸。
- 鎖定座位覆蓋確認不阻塞 DnD thread；使用者取消時保留原座位。
- 儲存失敗提示需要包含問題、目前資料風險、重試入口與 dismiss。

## Verification Plan

| Gate | 目的 |
| --- | --- |
| `npm run check:phase4-designer-ux` | 靜態 contract：無 `window.confirm`、有 warning dialog、lock confirm、save failure spec、ErrorBoundary recovery |
| `npm run check:floor-design-export` | 匯出 warning geometry parity 與 official export guard 仍成立 |
| `npm run check:phase5-dnd-refactor` | 鎖定覆蓋修改不破壞 DnD smoke contract |
| `npm run check:manual-save` | 手動儲存 toast/結果契約仍成立 |
| `npm run lint` | React/hooks/CSS import 無 lint 問題 |
| Browser desktop local-mode | 檢查 dialog 可見、focus/取消/確認可操作、console 無未處理錯誤 |

## Review

### Implemented

- 新增共用 `ConfirmDialog` / `useConfirmDialog`，把 floor export warning 與鎖定座位覆蓋確認改為非阻斷式 React UI，不再使用 `window.confirm`。
- `FloorDesignExportModal` 新增風險區塊：顯示 warning message、`source-position` 模式、姓名碰撞、最小桌距與 `aligned-grid` 不會自動切換的說明。
- 匯出 warning footer 改成「返回調整」與「仍要列印 / 存成 PDF」或「仍要下載提示詞」，返回調整會把焦點帶回設定控制。
- 鎖定座位手動移動改走同一套 confirm UI，取消時保留原座位與鎖定標記；確認文案明確說明手動覆蓋不會解除鎖定。
- ErrorBoundary 改為可重試畫面與重新整理兩條恢復路徑，不再假設 Firebase 一定已保存。
- App header 增加儲存失敗 visual surface：說明風險、提供重試儲存與 dismiss，供 Phase 5 接 autosave failure。

### Files Changed

- `src/components/ConfirmDialog.jsx`
- `src/components/ConfirmDialog.css`
- `src/hooks/useConfirmDialog.js`
- `src/hooks/useExport.js`
- `src/hooks/useLockedSeatMoves.js`
- `src/utils/dndDrop.js`
- `src/hooks/useGuestDragAndDrop.js`
- `src/App.jsx`
- `src/App.css`
- `src/components/AppShell.jsx`
- `src/components/AppShell.css`
- `src/components/FloorDesignExportModal.jsx`
- `src/components/FloorDesignExportModal.css`
- `src/components/ErrorBoundary.jsx`
- `scripts/check-phase4-designer-ux.mjs`
- `scripts/check-phase5-dnd-refactor.mjs`
- `scripts/check-qa.mjs`
- `package.json`

### Verification

| Gate | Result |
| --- | --- |
| `npm run check:phase4-designer-ux` | Passed |
| `npm run check:floor-design-export` | Passed |
| `npm run check:phase5-dnd-refactor` | Passed |
| `npm run check:manual-save` | Passed |
| `npm run check:phase4-export-contract` | Passed |
| `npm run lint` | Passed |
| `git diff --check` | Passed；僅既有 LF/CRLF warning |
| `npm run check:qa`（沙箱內） | Node/lint gates 通過；production build 因既有 Vite/Rolldown `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | Passed；production build 通過，僅既有 chunk size warning |

### Browser Desktop Evidence

- 使用隔離 Vite config 啟動 `http://127.0.0.1:5184/wedding_seat/`，envDir 只有 `VITE_PASSWORD_HASH`，Firebase secrets 未載入；頁面進入本機模式。
- 桌次圖 PDF preview 產生 warning 後，畫面顯示「匯出前請確認」、`source-position`、姓名碰撞、最小桌距、`aligned-grid` 不會自動切換，footer 顯示「返回調整」與「仍要列印 / 存成 PDF」。
- 點「返回調整」後，焦點回到 `floor-preview-min-gap-x`，modal 保持開啟。
- AI 生圖提示詞 preview 同樣顯示 warning 決策與「仍要下載提示詞」路徑。
- 建立 `Phase4測試` 賓客，透過自動排座排到 10 桌第 1 席，建立群組並鎖定後，以座位鍵盤 Enter 觸發「鎖定座位覆蓋」React dialog；dialog 顯示「保留鎖定」與「仍要移動」，焦點落在取消路徑。
- 點「保留鎖定」後 dialog 關閉，`Phase4測試` 仍在 10 桌且鎖定標記保留。
- Console 只有 Vite debug、React DevTools info 與預期 Firebase 本機模式 warning，沒有 app error。
- 測試分頁已關閉；5173 / 5184 dev server ports 已釋放。

### Gate Conclusion

- Phase 4 `@designer` scope 已完成。
- 使用者現在可在 UI 內理解匯出版面風險、選擇返回調整或仍要匯出，且 UI 不會把 `source-position` 自動切換成 `aligned-grid`。
- 鎖定座位覆蓋不再使用阻斷式 confirm，取消路徑已驗證不改動座位。
- Firebase autosave strategy 未在本 Phase 修改；Phase 5 只需要接入已存在的 header-level save failure surface。
