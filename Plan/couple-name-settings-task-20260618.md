# 新人名稱設定任務

## 需求

- 在總覽頁開放設定新郎、新娘名字。
- 預設維持 Jeremy / Yuri。
- 排座位幫手上方標題與桌次圖匯出相關文字需跟著設定更新。
- 匯出包含桌次圖 PDF、SVG、PNG 與 AI 生圖提示詞。

## 執行計畫

1. 將新人名稱加入 workspace settings，跟著完整備份快照匯出/匯入。
2. 在總覽頁新增新人設定欄位。
3. AppShell 與匯出 renderer 改讀同一組格式化名稱。
4. 更新匯出與設定 smoke tests。
5. 執行 focused checks、lint、build 與 QA。

## Review

- 已完成 `workspaceSettings.coupleNames`，預設 Jeremy / Yuri，完整備份快照會一併匯出與匯入。
- 總覽頁新增「新人設定」欄位，可設定新郎名稱與新娘名稱；AppShell 上方標題會同步顯示。
- 桌次圖 PDF / SVG / PNG 來源 SVG / AI 生圖提示詞改為讀同一組新人名稱。
- 已更新 export、portable snapshot、designer UX、PDF renderer 相關 smoke tests。
- 已執行並通過：focused export/snapshot/renderer smoke、`npm run lint`、外部權限 `npm run check:qa`。sandbox 內 `check:qa` 僅在 Vite/Rolldown production build 遇到既有 `spawn EPERM`。
