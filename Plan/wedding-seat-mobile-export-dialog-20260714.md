# 手機匯出選擇視窗任務

## 目標

將 Safari 手機版「更多工具」內向下溢出的匯出選單，改為獨立且可及的匯出格式選擇視窗；桌機下拉選單保持不變。

## 執行清單

- [x] 讀取 `@mobile-designer` 核准角色規格、`.agents/context.md` 與 Safari 行動畫布契約。
- [x] 確認根因、手機限定範圍與方案 A。
- [x] 建立設計規格與 inline 實作計畫。
- [x] 更新 focused gate 並確認 RED：缺少 `ExportOptionsDialog.jsx`。
- [x] 實作根層手機匯出選擇視窗。
- [x] 完成 focused gate、designer UX、lint 與 build。
- [x] 驗證 375、390、430、760、761px 的互動、焦點與水平溢位。
- [x] 完成 Reviewer 複核與 Review 證據。

## 範圍

- 新增：`src/components/ExportOptionsDialog.jsx`
- 新增：`src/components/ExportOptionsDialog.css`
- 修改：`src/App.jsx`
- 修改：`src/components/Toolbar.jsx`
- 修改：`scripts/check-mobile-workspace.mjs`

## Review

### 實作結果

- `App` 在 DnD 工作區外管理 `mobileExportDialogOpen`，手機離開 breakpoint 時同步關閉。
- 單一 `Toolbar` 在 760px 以下開啟 `ExportOptionsDialog`，761px 以上保留原本 `role="menu"` 下拉。
- 新視窗依「資料檔案／列印／桌次圖」分組，保留七個既有 callback、按鈕 ID 與 onboarding targets。
- 共用 `useDialogFocusScope()` 提供初始焦點、Tab 範圍、Escape 與焦點返回；`data-mobile-modal="true"` 沿用 Visual Viewport 與安全區契約。

### TDD 與命令證據

- RED：`npm run check:mobile-workspace` 以 `AssertionError: src/components/ExportOptionsDialog.jsx must exist` 失敗。
- GREEN：同一命令通過並輸出 `Mobile workspace smoke passed.`。
- `npm run check:phase4-designer-ux`：exit 0，輸出 `Phase 4 designer UX smoke passed.`。
- `npm run lint`：exit 0，無 ESLint 錯誤。
- `npm run build`：exit 0；只有既有大於 500 kB chunk 警告。
- `git diff --check`：exit 0；只有工作樹既有 LF／CRLF 提示。

### 瀏覽器證據

- 測試流程：`座位圖 → 更多 → 匯出 → 選擇匯出格式`。
- 375×812、390×844、430×932、760×900：皆為 mobile modal、七個選項、document overflow 0、最小選項高度 44px；初始焦點為 `btn-export-json`。
- 390×844：overlay 為 390×844，panel 左右邊界為 8px／382px；Escape 關閉後焦點回到 `btn-export`，更多工具仍保持開啟。
- 點選 `桌次圖 PNG` 後，選擇視窗關閉並出現既有 `桌次圖 PNG 預覽`；關閉預覽後焦點回到 `btn-export`。
- 761×900：維持 `aria-haspopup="menu"`、七個 menuitem、無 mobile dialog、document overflow 0。
- 1440×900：桌機下拉選單視覺與命中測試通過，無水平溢位。
- 頁面 identity 為 `婚禮作戰室`，Vite overlay 不存在，console error／warn 為 0。
- 專用 `127.0.0.1:5182` Vite server 已停止，暫存 stdout／stderr 已移除；原本由其他專案使用的 5173 listener 未動。

### Reviewer 結果與剩餘風險

- Critical：0；Important：0。
- 761–1180px 的既有桌機工具列 `overflow-x: auto` 會裁切下拉選單命中區；本次依核准範圍只修改 760px 以下，因此保留現況並以 1440px 證明一般桌機路徑未回歸。
- 執行環境無 iOS Safari；本次以 in-app Chromium 的精確 viewport、Visual Viewport 契約與使用者 Safari 截圖重現條件驗證。真實 iPhone Safari 仍需最終 smoke test。
