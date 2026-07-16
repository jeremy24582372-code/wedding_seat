# 行動版完整快照匯入視窗任務

## 目標

在 760px 以下，讓「更多 → 匯入」開啟 App 層級選擇視窗，再由「匯入完整快照」進入既有檔案選擇與還原確認；761px 以上保留原桌機下拉。

## 核准方案

- 使用者選擇方案 B。
- 手機先顯示與匯出一致的選擇視窗，不直接跳原生選檔。
- 匯入賓客、匯入範例、快照格式、解密、確認與 IndexedDB 不變。
- 以共用 `MobileOptionsDialog` 統一匯入／匯出的視覺、焦點與安全區契約。

## 追蹤

- [x] 讀取 `@mobile-designer` 規格、專案 context、KB pattern 與現有匯入 callback。
- [x] 比較直接選檔、單選視窗與整合匯入中心三個方案。
- [x] 完成並核准 `docs/superpowers/specs/2026-07-14-mobile-import-dialog-design.md`。
- [x] 建立 `docs/superpowers/plans/2026-07-14-mobile-import-dialog.md`。
- [x] 修復既有 snapshot／state expected 漂移：在三個資料契約 gate 補上 `contentOffsetY: 0` 與 `centerAisleGap: 8`。
- [x] 新增共用視窗守門並取得第一個 RED：缺少 `src/components/MobileOptionsDialog.jsx`。
- [x] 抽出 `MobileOptionsDialog`，確認既有匯出 GREEN。
- [x] 新增匯入路由守門並取得第二個 RED：缺少 `src/components/ImportOptionsDialog.jsx`。
- [x] 實作 `ImportOptionsDialog`、App state 與 Toolbar breakpoint 路由；mobile／snapshot／activity backup gates 皆 GREEN。
- [x] 驗證 375／390／430／760／761／1440px、焦點、overflow 與 file chooser。
- [x] 執行匯入／快照 gates、Reviewer、Lint、Build 與 diff check。
- [x] 寫入 Review 與必要的知識庫更新。

## 預定檔案

- 新增：`src/components/MobileOptionsDialog.jsx`
- 新增：`src/components/MobileOptionsDialog.css`
- 新增：`src/components/ImportOptionsDialog.jsx`
- 修改：`src/components/ExportOptionsDialog.jsx`
- 移除：`src/components/ExportOptionsDialog.css`
- 修改：`src/components/Toolbar.jsx`
- 修改：`src/App.jsx`
- 修改：`scripts/check-mobile-workspace.mjs`

## 驗證矩陣

| 範圍 | 驗證 |
| --- | --- |
| 手機入口 | 760px 以下匯入按鈕開啟 `mobile-import-options-dialog` |
| 焦點 | 初始焦點、Tab、Escape、backdrop、焦點返回 |
| 選檔 | 唯一選項觸發既有 accept input；取消不修改資料 |
| 桌機 | 761px 以上維持 menu；1440px menu 命中正常 |
| 匯出回歸 | 七個匯出選項、IDs、onboarding targets 不變 |
| 資料安全 | 快照格式、解析、覆蓋確認、IndexedDB 不變 |
| 品質 | focused gates、Reviewer、Lint、Build、diff check |

## Review

### TDD 與 Reviewer

- 第一個 RED：`src/components/MobileOptionsDialog.jsx must exist`；抽出共用 shell 後 `check:mobile-workspace` GREEN。
- 第二個 RED：`src/components/ImportOptionsDialog.jsx must exist`；完成 App／Toolbar 匯入路由後 GREEN。
- Reviewer 額外發現桌面選單 state 可能跨 breakpoint 殘留；失敗契約先證實缺少模式切換重建，再以 `key={isMobileWorkspace ? 'mobile-toolbar' : 'desktop-toolbar'}` 解決。原先 effect 方案被 `react-hooks/set-state-in-effect` 擋下，已撤回。
- Reviewer 最終結果：本次變更沒有待修的高、中、低優先 finding；共用元件保留匯出七個 IDs 與 onboarding targets，匯入仍同步呼叫既有 hidden file input，未改動快照解析、解密、覆蓋確認或 IndexedDB。

### Browser 驗證

- 375／390／430／760px：`aria-haspopup="dialog"`、只存在一個 `mobile-import-options-dialog`，初始焦點在 `btn-import-portable-snapshot`，按鈕高度 44px，水平 overflow 皆為 0。
- 390px：視窗 374 × 220.7px、唯一選項 340.7 × 44px；點擊「匯入完整快照」成功啟動原生 file chooser，取消後資料未變。
- Escape 關閉後焦點回到 `btn-import-snapshot`；行動版匯出回歸仍有七個選項、初始焦點正確。
- 761px：保留 `toolbar-import-menu` 與唯一 menuitem、沒有行動 dialog；1440px menuitem hit-test 命中。761px 狹窄桌面既有 toolbar z-order 會讓 menuitem hit-test 落到下方內容，不屬本次 760px 以下 Safari 流程。
- 最終頁面 URL／標題正確，無 Vite／React error overlay，Browser console `error`／`warn` 為空。
- 截圖：`C:/Users/jerem/.codex/visualizations/2026/07/14/019f5ee8-d885-7852-b280-259cd2c9d1c0/wedding-seat-mobile-import-dialog-390.png`。

### 最終命令

- PASS：`npm run check:mobile-workspace`
- PASS：`npm run check:portable-snapshot`
- PASS：`npm run check:phase4-activity-backup`
- PASS：`npm run check:phase4-designer-ux`
- PASS：`npm run check:phase0-state-json`
- PASS：`npm run lint`
- PASS：`npm run build`（保留既有大於 500 kB chunk 警告）
- 完整 `npm run check:qa` 另揭露工作區既有且不在本任務範圍的公開 QA 文件與桌次圖輸出文案基準失敗；本次相關 gates、lint 與 production build 均以後續新鮮命令通過。

### 邊界

- 驗證使用 Codex 內建 Chromium 的 Safari 尺寸與 VisualViewport 模擬；真實 iPhone Safari 仍建議在合併整批行動版工作後做一次裝置驗收。
- 工作區原本含多項未提交的 Safari／座位圖修改；本任務只完成範圍內檔案，未覆寫或提交其他變更。
