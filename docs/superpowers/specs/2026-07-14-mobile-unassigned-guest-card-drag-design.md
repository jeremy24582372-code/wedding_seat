# 未分配賓客跨裝置整卡拖曳設計

## 目標

在手機與桌機的「未分配賓客」清單中，使用者都可從賓客卡片上除「編」與「刪」按鈕以外的任何位置啟動拖曳，不再只能命中最左側拖曳把手。桌次內已分配賓客維持原有行為。

## 互動契約

- 手機與桌機的未分配賓客一律以整張卡片作為拖曳啟動區，不再依賴 breakpoint 決定 activator 範圍。
- 保留既有 TouchSensor 的 `250ms` 長按門檻與 `8px` tolerance；長按前的垂直移動仍視為清單捲動，不啟動拖曳。
- 桌機沿用既有 MouseSensor `distance: 8` activation constraint，不增加觸控用的 250ms 延遲。
- 「編」與「刪」按鈕不論以觸控、滑鼠或鍵盤操作，都不得啟動父層拖曳。
- 兩個 action 按鈕之間及卡片其餘空白區仍屬可拖曳範圍。
- 多選模式維持既有整列點選行為，不開放單筆拖曳。

## 元件與資料流

未分配清單本身就是這項行為的範圍邊界，因此由 `UnassignedPool` 直接決定整卡 activator，不再由 `App` 傳遞手機 breakpoint 狀態：

1. `App` 不再傳遞 `dragFromCardSurface`，也不新增任何 breakpoint 或 `matchMedia` 監聽。
2. `UnassignedPool` 在非多選模式固定傳入 `surfaceDraggable`；多選模式固定關閉單筆拖曳。
3. `GuestCard` 沿用既有 `surfaceDraggable` 介面，把 dnd-kit listeners、attributes 與 activator ref 放到卡片 root。
4. compact 桌上賓客卡片沿用原本整卡拖曳行為；其他非 compact `GuestCard` 預設仍不啟用整卡拖曳，因此桌次內已分配賓客不受影響。

此變更只調整拖曳 activator 範圍，不改座位狀態、持久化、碰撞判定、Drop 流程或資料結構。

## Action 排除與無障礙

- 「編」與「刪」按鈕在 dnd-kit 使用的觸控、滑鼠與鍵盤啟動事件上停止冒泡，按鈕原有 click 行為保持不變。
- 未分配卡片 root 在手機與桌機都成為正確的 activator node，讓 dnd-kit 的焦點復原與鍵盤屬性對應實際拖曳熱區。
- 未分配清單的外層鍵盤導覽只處理 wrapper 本身發出的事件；卡片 root 或其他子控制項的按鍵事件留給各自的 dnd-kit／button 行為，避免整卡 activator 後 Arrow key 同時移動清單焦點。
- `surfaceDraggable` 同時套用專用 cursor class：非多選時整卡顯示 grab／grabbing，多選模式回到 default，讓桌機視覺提示與實際 activator 範圍一致。
- 左側 grip 在未分配卡片中只保留為跨裝置一致的視覺提示，不建立第二套拖曳事件或獨立聚焦點。
- 卡片保留 `touch-action: pan-y`，避免擴大熱區後破壞清單垂直捲動。

## 測試與驗證

採測試先行：

1. 先將 focused gate 改為跨裝置契約：`App` 不再傳 breakpoint prop、`UnassignedPool` 非多選時固定整卡拖曳、action 啟動事件隔離；確認現況因仍依賴 `isMobileWorkspace` 而失敗。
2. 實作最小元件修改後，執行 focused gate、`check:mobile-workspace` 與 `check:phase5-dnd-refactor`。
3. 執行 ESLint、production build 與 `git diff --check`。
4. 在手機 viewport 驗證：
   - 長按姓名或卡片空白區可拖曳到座位。
   - 快速上下滑動未分配清單不會誤啟動拖曳。
   - 點擊「編」只開啟編輯視窗。
   - 點擊「刪」只進入既有二次確認流程。
   - 多選模式仍可點選賓客。
5. 在桌面 viewport 驗證：
   - 從姓名、卡片空白區及左側 grip 都可啟動拖曳。
   - 非多選整卡 cursor 為 grab，多選模式恢復 default。
   - 「編」與「刪」不會誤啟動拖曳。
   - 多選模式仍優先選取。
   - 桌次內已分配賓客維持原有行為。

## 非目標

- 不調整手機 250ms 長按時間、8px tolerance 或桌機 MouseSensor `distance: 8` activation constraint。
- 不重設卡片版面、色彩、action 位置、CSS token 或手機面板版面；只讓 cursor 反映實際 activator 範圍。
- 不改桌次內已分配賓客、桌次物件或場地物件的拖曳契約。
- 不新增套件或持久化欄位。
