# 手機版未分配賓客整列拖曳設計

## 目標

在手機座位圖的「未分配賓客」面板中，使用者可從賓客卡片上除「編」與「刪」按鈕以外的任何位置長按拖曳，不再只能命中最左側拖曳把手。

## 互動契約

- 僅在手機工作區（寬度 `<= 760px`）啟用整張未分配賓客卡片作為拖曳啟動區。
- 保留既有 TouchSensor 的 `250ms` 長按門檻與 `8px` tolerance；長按前的垂直移動仍視為清單捲動，不啟動拖曳。
- 「編」與「刪」按鈕不論以觸控、滑鼠或鍵盤操作，都不得啟動父層拖曳。
- 兩個 action 按鈕之間及卡片其餘空白區仍屬可拖曳範圍。
- 多選模式維持既有整列點選行為，不開放單筆拖曳。
- 桌面工作區維持既有行為：未分配賓客只能從左側拖曳把手啟動拖曳。

## 元件與資料流

`App` 已持有 `isMobileWorkspace`，因此由同一個響應式狀態向下傳遞手機拖曳能力，避免每張 `GuestCard` 各自建立 `matchMedia` 監聽：

1. `App` 將手機工作區狀態傳給唯一的 `UnassignedPool`。
2. `UnassignedPool` 將整列拖曳旗標傳給每張非 compact `GuestCard`。
3. `GuestCard` 在手機模式把 dnd-kit listeners、attributes 與 activator ref 放到卡片 root；桌面模式仍放在 grip。
4. compact 桌上賓客卡片沿用原本整卡拖曳行為，不受本次修改影響。

此變更只調整拖曳 activator 範圍，不改座位狀態、持久化、碰撞判定、Drop 流程或資料結構。

## Action 排除與無障礙

- 「編」與「刪」按鈕在 dnd-kit 使用的觸控、滑鼠與鍵盤啟動事件上停止冒泡，按鈕原有 click 行為保持不變。
- 手機卡片 root 成為正確的 activator node，讓 dnd-kit 的焦點復原與鍵盤屬性對應實際拖曳熱區。
- 左側 grip 在手機模式保留為視覺提示，但不建立第二套拖曳事件；桌面模式仍是可聚焦的拖曳控制。
- 卡片保留 `touch-action: pan-y`，避免擴大熱區後破壞清單垂直捲動。

## 測試與驗證

採測試先行：

1. 先更新 `check:mobile-workspace` 契約，使其要求手機整卡 activator、桌面 grip 保留及 action 啟動事件隔離，並確認舊實作會失敗。
2. 實作最小元件修改後，執行 `check:mobile-workspace` 與 `check:phase5-dnd-refactor`。
3. 執行 ESLint、production build 與 `git diff --check`。
4. 在手機 viewport 驗證：
   - 長按姓名或卡片空白區可拖曳到座位。
   - 快速上下滑動未分配清單不會誤啟動拖曳。
   - 點擊「編」只開啟編輯視窗。
   - 點擊「刪」只進入既有二次確認流程。
   - 多選模式仍可點選賓客。
5. 在桌面 viewport 驗證卡片內容區不啟動拖曳，左側 grip 仍可拖曳。

## 非目標

- 不調整 250ms 長按時間或 8px tolerance。
- 不重設卡片外觀、action 位置或手機面板版面。
- 不改桌上已分配賓客、桌次物件或場地物件的拖曳契約。
- 不新增套件或持久化欄位。
