---
title: "桌上賓客編輯按鈕誤移回未分配修正"
date: 2026-07-01
role: "@engineer"
status: complete
---

## 問題

使用者在座位圖上點選桌上賓客旁的「編」要編輯賓客資料時，偶爾會把該賓客移回「未分配座位」。

## 約束

- 使用 `.agents/agents.md` 的 `@engineer` 角色。
- 維持 Local-first 路徑，不觸碰 Firebase / Google Sheets write-back。
- 不改 persistence schema、不改座位資料模型。
- 保留既有行為：直接點擊已安排座位仍可移回未分配。
- 編輯 / 刪除 action 區域不得觸發父層座位 click。

## 根因假設

`TableZone` 中已安排座位整個 seat root 綁定 `onClick -> onMoveOut()`。右側「編 / 刪」action 膠囊內只有個別文字按鈕攔截事件，外層膠囊空白區沒有攔截，因此使用者點在膠囊內但未命中小按鈕時，click 會冒泡到 seat root，觸發移回未分配。

## 實作計畫

1. 在 `SeatSlot` 中讓 seat action container 本身攔截 pointer/mouse/touch/click/double-click。
2. 讓 filled-seat click handler 明確忽略來自 `[data-seat-action]` 的事件。
3. 將 action control 補成 `button type="button"`，降低 span role button 的事件不確定性。
4. 補 focused smoke 來源檢查，鎖住 action container 事件防護與 click guard。

## 驗證

- [x] `npm run check:phase5-dnd-refactor`
- [x] `npm run lint`
- [x] rendered interaction QA：點「編」開啟編輯視窗且賓客仍留在原桌

## Review

- `TableZone.jsx` 已讓 seat action container 攔截 pointer/mouse/touch/click/double-click。
- filled-seat click handler 現在會忽略 `[data-seat-action]` 來源，避免「編 / 刪」冒泡成移回未分配。
- 「編 / 刪」控制改為 `button type="button"`，並保留直接點擊座位移回未分配的既有行為。
- 驗證：`npm run check:phase5-dnd-refactor`、`npm run lint`、提升權限後 `npm run build` 通過；Browser 在 `http://localhost:5173/wedding_seat/` 驗證點「編」開啟 `編輯賓客`，桌上仍保留 `測試編輯賓客`，未分配維持 `0 位`，console 無 error/warn。
