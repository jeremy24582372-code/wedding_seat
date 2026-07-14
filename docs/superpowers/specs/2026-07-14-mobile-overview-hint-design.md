# 手機全景模式提示收合設計

## 背景與目標

手機座位圖在低縮放時會停用座位層級互動，並顯示「目前為全景選取模式」提示。現有提示持續橫跨畫布底部，會遮住內容。目標是在保留模式說明與快速放大入口的前提下，讓提示在首次出現後自動縮成不干擾操作的小膠囊。

## 核准決策

- 手機座位編輯門檻由 85% 改為使用者指定的 65%。
- 低於 65% 時維持全景選取模式；達到 65% 時恢復座位編輯並完全隱藏提示。
- 每次 `FloorPlan` 元件生命週期首次進入低縮放狀態時，完整提示顯示 3 秒，之後自動收合。
- 自動收合後再次進入低縮放狀態，只顯示收合膠囊；不使用 IndexedDB、localStorage 或工作區設定保存此狀態。
- 使用者點擊收合膠囊可重新展開；手動展開後不再自動收合，直到使用者按收合或「放大至 65% 編輯座位」。

## 互動與元件狀態

`FloorPlan` 使用三種純 UI 狀態：

- `auto`：首次完整顯示，啟動 3000ms 計時器。
- `compact`：右下角顯示至少 44px 高的「全景 NN%」膠囊。
- `expanded`：顯示完整說明、65% 放大動作及明確收合按鈕；不啟動計時器。

縮放是否可編輯仍由 `canUseMobileSeatEditing(zoom)` 衍生，不另外儲存。65% 必須由 `MOBILE_FLOOR_PLAN_EDIT_ZOOM` 單一常數控制，CTA 百分比從該常數產生，避免行為與文字不同步。

## 視覺與無障礙

- 沿用 `src/design-tokens.css` 的背景、邊框、圓角、陰影、文字與 accent Token，不加入一次性色碼。
- 完整提示靠右下顯示並限制寬度；收合後取消左側延展，只保留小膠囊。
- 膠囊、放大按鈕與收合按鈕均至少 44×44px，相鄰動作至少保留 8px。
- 收合膠囊使用真實 `button`、`aria-expanded` 與 `aria-controls`；完整提示維持 `role="status"`。
- 轉場僅使用 150–300ms 的 opacity／transform；`prefers-reduced-motion: reduce` 時停用轉場。

使用者指定的 65% 是明確產品門檻，取代先前依 52px 座位尺寸推導出的 85%。本次不放大或建立重疊座位命中區；驗證需確認 65% 行為、提示一致性及既有觸控操作沒有額外回歸。

## 影響範圍

- `src/utils/floorPlanTouch.js`：65% 單一門檻。
- `src/components/FloorPlan.jsx`：提示狀態、3 秒計時器、展開／收合事件與動態 CTA。
- `src/components/FloorPlan.css`：完整與收合提示版面、觸控尺寸、轉場及 reduced-motion。
- `scripts/check-mobile-workspace.mjs`：門檻邊界與提示互動來源契約。

不修改 IndexedDB、活動資料、座位資料、備份、匯出、桌面工作區或 npm 相依套件。

## 驗證標準

- `canUseMobileSeatEditing(0.64)` 為 `false`，`canUseMobileSeatEditing(0.65)` 為 `true`。
- 低於 65% 時完整提示會自動收合，收合膠囊可重新展開，CTA 會放大至 65%。
- 65% 以上不渲染任何全景提示。
- 驗證 375、390、430、760 與 761px，沒有水平溢位，桌面工作區不出現手機提示。
- 通過 `npm run check:mobile-workspace`、`npm run lint`、`npm run build` 與 scoped `git diff --check`。

## 非目標

- 不重寫畫布控制列或座位幾何。
- 不建立新的通知／Toast 系統。
- 不保存跨重新整理的提示偏好。
- 不修改 760px／761px 工作區邊界。
