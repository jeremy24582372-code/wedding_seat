# Safari 手機版場地物件名稱浮卡優化

## 目標

依 `@mobile-designer` 規範，在 760px 以下將場地物件名稱編輯器改為 Safari 安全的螢幕空間浮卡；保留物件錨定感、文字大小調整、空名稱契約，以及 761px 以上既有桌面編輯器。

## 邊界

- 僅處理座位圖中的場地物件名稱與文字大小，不修改桌次改名或完整「物件編輯」面板。
- 浮卡透過 Portal 脫離縮放／旋轉畫布，使用 Visual Viewport、safe-area 與既有焦點範圍。
- 手機控制至少 44×44px、相鄰控制至少 8px、輸入字級至少 16px。
- 不修改 IndexedDB、undo/redo、備份、匯出或 `venueElements` schema，不新增 npm 套件。
- 保留工作樹內既有且無關的未提交修改。

## Checklist

- [x] 加入定位純函式與手機浮卡的 RED 回歸契約。
- [x] 實作 Portal 浮卡、Visual Viewport 定位與 safe-area 限制。
- [x] 實作 selection-first、草稿預覽、儲存／取消、IME 與焦點返回。
- [x] 驗證 375、390、430、760、761px，以及模擬 Safari 鍵盤幾何。
- [x] 執行 focused gates、lint、build 與差異審查。

## Review

- Status: Complete
- 實作：
  - 新增 `src/utils/anchoredPopover.js`，將浮卡翻轉、clamp 與箭頭偏移抽成可測純函式。
  - 新增 `src/components/MobileVenueLabelPopover.jsx` 與 `src/components/MobileVenueLabelPopover.css`，手機版透過 Portal 以螢幕空間定位，使用 `visualViewport`、`ResizeObserver`、safe-area、44px 觸控高度、16px input、焦點範圍與 IME guard。
  - 更新 `src/components/FloorPlan.jsx`：760px 以下場地物件標題改為 selection-first；第一次點擊選取物件，第二次開啟浮卡；草稿即時預覽在物件上，儲存／取消後清除 anchor 並返回焦點；761px 以上保留原 inline editor。
  - 更新 `scripts/check-mobile-workspace.mjs`，加入手機浮卡 source/CSS/geometry contract，並保留既有桌名觸控密度檢查。
- 驗證：
  - `npm.cmd run check:mobile-workspace` 通過。
  - `npm.cmd run lint -- --quiet` 通過。
  - `npm.cmd run check:canvas-layer-order` 通過。
  - `npm.cmd run check:floor-design-layout` 通過。
  - `npm.cmd run check:floor-design-export` 通過。
  - CDP browser QA 通過：390px 完整流程（新增物件、第一次點擊選取、第二次開啟浮卡、修改名稱與 18px 字級、儲存、焦點返回）；模擬 `visualViewport` 390x430、`offsetTop=100` 的 Safari 鍵盤幾何；761px 確認只出現桌面 inline editor。
  - CDP breakpoint QA 通過：375px、430px、760px 手機浮卡都在 viewport 內、無水平溢出、input 16px、按鈕高度 >=44px；761px 不渲染手機浮卡。
  - QA screenshot：`output/playwright/mobile-venue-label-popover/venue-label-popover-open-390.png`、`output/playwright/mobile-venue-label-popover/venue-label-popover-keyboard-390.png`、`output/playwright/mobile-venue-label-popover/venue-label-inline-761.png`。
  - `npm.cmd run build`：沙盒內先命中已知 Vite/Rolldown `spawn EPERM`；依 KB lesson 用同一命令升權後通過。僅保留既有 bundle size warning。
  - `npm.cmd run check:phase4-designer-ux`：仍失敗於 AppShell/Donate 舊契約 `aria-label="支持開發者"`，與本次座位圖物件命名浮卡無關。
- 限制：
  - 目前已用 headless Chrome + iPhone UA + `visualViewport` mock 覆蓋 Safari 主要風險；真 iOS Safari 軟鍵盤與 pinch 仍建議發布前實機 smoke test。
