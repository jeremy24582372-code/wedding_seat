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
- [ ] 新增共用視窗守門並取得第一個 RED。
- [ ] 抽出 `MobileOptionsDialog`，確認既有匯出 GREEN。
- [ ] 新增匯入路由守門並取得第二個 RED。
- [ ] 實作 `ImportOptionsDialog`、App state 與 Toolbar breakpoint 路由。
- [ ] 驗證 375／390／430／760／761／1440px、焦點、overflow 與 file chooser。
- [ ] 執行匯入／快照 gates、Reviewer、Lint、Build 與 diff check。
- [ ] 寫入 Review 與必要的知識庫更新。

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

實作完成後在此記錄實際 RED／GREEN、命令輸出、瀏覽器尺寸與量測、截圖位置、Reviewer findings、已知風險及真實 Safari 驗證邊界。
