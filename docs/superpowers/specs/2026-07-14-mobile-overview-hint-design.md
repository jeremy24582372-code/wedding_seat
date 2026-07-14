# 手機全景模式提示移除設計

## 背景與核准決策

手機座位圖低於座位編輯門檻時，原本會顯示「目前為全景選取模式」完整提示，並在 3 秒後收合成「全景 NN%」膠囊。使用者在檢視實際畫面後明確要求不顯示這組提示。

此決策取代先前的展開／收合設計：完整橫幅、65% CTA、收合按鈕與收合膠囊都不再渲染。

## 行為契約

- 手機座位編輯門檻維持使用者指定的 65%。
- 低於 65% 時，座位層級互動仍停用；座位的無障礙說明仍由共用門檻產生「請先放大至 65% 編輯座位」。
- 不顯示全景提示、替代 Toast、膠囊、浮動 CTA 或其他畫布遮罩。
- 達到 65% 時恢復既有座位編輯行為。
- 不修改桌面工作區、畫布控制列、縮放操作或資料契約。

## 實作範圍

- `src/components/FloorPlan.jsx`：移除提示 state、timer、ref、CTA 與 JSX。
- `src/components/FloorPlan.css`：移除提示專用樣式與 reduced-motion 覆寫。
- `src/utils/floorPlanTouch.js`：保留 65% 門檻，移除不再使用的提示狀態 resolver。
- `scripts/check-mobile-workspace.mjs`：改為斷言提示文案、class、狀態與 timer 不存在，同時保留 64%／65% 邊界檢查。

## 驗證標準

- `canUseMobileSeatEditing(0.64)` 為 `false`，`canUseMobileSeatEditing(0.65)` 為 `true`。
- 55% 的手機座位圖沒有「目前為全景選取模式」、「放大至 65% 編輯座位」浮層或「全景 55%」膠囊。
- 55% 的座位 aria 說明仍為「請先放大至 65% 編輯座位」。
- 65% 時座位互動恢復；761px 桌面邊界維持不變。
- 通過 `npm run check:mobile-workspace`、`npm run lint`、`npm run build` 與 scoped `git diff --check`。

## 非目標

- 不移除 65% 編輯門檻。
- 不新增任何替代提示或通知系統。
- 不變更座位尺寸、觸控命中區或縮放步進。
- 不修改 IndexedDB、備份、匯出或 npm 相依套件。
