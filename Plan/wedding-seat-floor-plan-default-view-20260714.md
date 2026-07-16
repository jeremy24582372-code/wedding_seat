# 座位圖預設視角實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 將座位圖視角歸位按鈕改成一般人容易理解的「預設」，並把新工作區與歸位縮放比例統一為 65%。

**Architecture:** 沿用現有 `workspaceSettings` 作為受控工作區預設來源，並讓 `useFloorPlanViewport` 的未受控 fallback／`resetView()` 使用相同的 0.65。`FloorPlan` 僅更新按鈕可見文字、title 與 aria-label，不新增元件、狀態或 CSS。

**Tech Stack:** React 19、JavaScript／JSX、Vite 8、現有 Node `assert` QA gate。

## Global Constraints

- 所有使用者可見文案必須為繁體中文。
- 保留 30%–200% 縮放範圍與每次 10% 的加減步進。
- 保留 65% 行動版座位編輯門檻，不把它與預設倍率拆成第二個數值。
- 保留有效的已儲存縮放偏好；只改新工作區、無效設定 fallback 與「預設」按鈕行為。
- 保留「全景」按鈕、畫布回到左上角、IndexedDB／localStorage 格式與 760px 響應式邊界。
- 不新增 npm 相依套件，不修改 CSS，不提交工作樹中既有的其他變更。

---

## File Map

- Modify: `scripts/check-phase4-designer-ux.mjs` — 以現有 Designer UX gate 鎖定 65% 預設與按鈕文案。
- Modify: `src/utils/workspaceSettings.js` — 定義新工作區與無效設定 fallback 的座位圖預設值。
- Modify: `src/hooks/useFloorPlanViewport.js` — 定義未受控視角與 `resetView()` 的共同預設倍率。
- Modify: `src/components/FloorPlan.jsx` — 呈現「預設」按鈕及完整提示／無障礙名稱。

### Task 1: 以失敗檢查鎖定預設視角契約

**Files:**
- Modify: `scripts/check-phase4-designer-ux.mjs`
- Test: `scripts/check-phase4-designer-ux.mjs`

**Interfaces:**
- Consumes: `workspaceSettingsSource`、`floorPlanSource` 與新增的 `floorPlanViewportSource` 原始碼字串。
- Produces: 一個會同時驗證 workspace 預設、viewport reset 與按鈕文案的靜態回歸契約。

- [x] **Step 1: 寫入會失敗的回歸檢查**

在來源載入區加入：

```js
const floorPlanViewportSource = read('../src/hooks/useFloorPlanViewport.js');
```

將 workspace 預設斷言由 `zoom: 0.85` 改為 `zoom: 0.65`，並加入：

```js
assertIncludes(floorPlanViewportSource, [
  'const DEFAULT_ZOOM = 0.65',
  'setZoomValue(DEFAULT_ZOOM)',
], 'Floor-plan viewport fallback and reset must use the shared 65% default');

assertIncludes(floorPlanSource, [
  'title="回到預設視角（65%）"',
  'aria-label="回到預設視角（65%）"',
  '>預設</button>',
], 'The default-view control must use plain-language visible and accessible copy');

assert.equal(
  floorPlanSource.includes('>⌂</button>'),
  false,
  'The default-view control must not rely on the ambiguous home glyph'
);
```

- [x] **Step 2: 執行檢查並確認正確失敗**

Run: `npm run check:phase4-designer-ux`

Expected: exit code 非 0，錯誤指出 workspace 尚未包含 `zoom: 0.65`；失敗原因是需求尚未實作，而不是語法錯誤。

### Task 2: 最小化實作 65% 預設與按鈕文案

**Files:**
- Modify: `src/utils/workspaceSettings.js`
- Modify: `src/hooks/useFloorPlanViewport.js`
- Modify: `src/components/FloorPlan.jsx`
- Test: `scripts/check-phase4-designer-ux.mjs`

**Interfaces:**
- Consumes: `DEFAULT_FLOOR_PLAN_SETTINGS.zoom`、`DEFAULT_ZOOM`、既有 `resetView()` 與 `FloorPlan` 視角控制按鈕。
- Produces: 新工作區／fallback／歸位皆為 0.65，按鈕可見文字為「預設」。

- [x] **Step 1: 更新工作區預設值**

```js
export const DEFAULT_FLOOR_PLAN_SETTINGS = {
  zoom: 0.65,
  snapEnabled: true,
  guidesEnabled: true,
  tablesLocked: false,
  gridSize: 40,
  canvasWidth: DEFAULT_CANVAS_WIDTH,
  canvasHeight: DEFAULT_CANVAS_HEIGHT,
};
```

- [x] **Step 2: 更新 viewport fallback 與 reset 共用常數**

```js
const DEFAULT_ZOOM = 0.65;
```

保留 `resetView()` 的既有 `setZoomValue(DEFAULT_ZOOM)` 與左上角 `scrollTo` 行為。

- [x] **Step 3: 更新按鈕可見文字與可存取名稱**

```jsx
<button
  className="floor-plan__ctrl-btn"
  onClick={resetView}
  title="回到預設視角（65%）"
  aria-label="回到預設視角（65%）"
>預設</button>
```

- [x] **Step 4: 執行聚焦檢查並確認轉綠**

Run: `npm run check:phase4-designer-ux`

Expected: exit code 0，輸出 `Phase 4 designer UX checks passed.`。

### Task 3: 完整驗證與任務記錄

**Files:**
- Modify: `Plan/wedding-seat-floor-plan-default-view-20260714.md`
- Verify: `scripts/check-phase4-designer-ux.mjs`
- Verify: `src/components/FloorPlan.jsx`
- Verify: `src/hooks/useFloorPlanViewport.js`
- Verify: `src/utils/workspaceSettings.js`

**Interfaces:**
- Consumes: Task 2 的 65% 預設與「預設」按鈕。
- Produces: 可重跑的 lint、build、靜態 gate、桌機／手機 UI 與 diff 證據。

- [x] **Step 1: 執行靜態與建置驗證**

Run:

```powershell
npm run check:phase4-designer-ux
npm run check:mobile-workspace
npm run lint
npm run build
git diff --check
```

Expected: 所有命令 exit code 0；若既有未提交工作導致無關 gate 失敗，只能如實記錄並區分本次變更，不能宣稱整體通過。

- [x] **Step 2: 執行瀏覽器 UI 驗證**

在乾淨的本機 Vite origin 檢查 390×844 與 1440×900：

```text
1. 座位圖初始縮放顯示 65%（沒有既有 workspace zoom 儲存值時）。
2. 視角控制按鈕顯示「預設」，不存在「⌂」。
3. 按鈕 title 與 accessible name 均為「回到預設視角（65%）」。
4. 先放大後按「預設」，縮放回到 65%。
5. 「全景」仍可依桌次位置自動調整，控制列無水平溢位。
```

- [x] **Step 3: 檢查最終差異**

Run:

```powershell
git diff -- scripts/check-phase4-designer-ux.mjs src/utils/workspaceSettings.js src/hooks/useFloorPlanViewport.js src/components/FloorPlan.jsx Plan/wedding-seat-floor-plan-default-view-20260714.md
```

Expected: 本次差異只包含明列的測試、兩個 0.65 預設、三處按鈕文案與本任務 Review；原有未提交變更保持不動。

- [x] **Step 4: 更新 Review**

將下方 Review 的狀態、RED／GREEN 證據、驗證命令、瀏覽器尺寸與任何既有失敗更新為實際結果。

## Review

- Status: Complete
- RED evidence: `npm run check:phase4-designer-ux` → exit code 1；`Workspace settings must own portable couple name, floor plan, and design export defaults` 缺少 `zoom: 0.65`，證明新契約在實作前正確失敗。
- GREEN evidence: `npm run check:phase4-designer-ux` → exit code 0；輸出 `Phase 4 designer UX smoke passed.`。
- Visual RED evidence: 加入綁定 `onClick={resetView}` 的 wide-class 契約後，`npm run check:phase4-designer-ux` → exit code 1；錯誤為 `The default-view control must use the existing wide control style so its visible label stays on one line`。
- Visual GREEN evidence: reset 按鈕改用既有 `floor-plan__ctrl-btn--wide` 後，`npm run check:phase4-designer-ux` → exit code 0；輸出 `Phase 4 designer UX smoke passed.`。
- Verification: `npm run check:phase4-designer-ux`、`npm run check:mobile-workspace`、`npm run lint`、`npm run build` 與 `git diff --check` 均為 exit code 0；build 僅有既有的大型 chunk 警告。
- Browser QA: Playwright CLI 在 390×844 與 1440×900 驗證初始 65%、按鈕顯示「預設」、title／aria-label 精確為「回到預設視角（65%）」；手機由 75% 按「預設」回到 65%，桌機由 75% 按「全景」回到 65%。最終視覺複驗確認桌機按鈕為 52×36、手機為 44×44，兩者的文字皆只有一個 line rect、沒有折行；兩個尺寸的 document scroll width 均等於 viewport width，console 為 0 error／0 warning；專用 4174 埠已確認清理。
- Diff audit: 本次只更動 Designer UX gate、workspace default、viewport default、FloorPlan 三處按鈕文案與本任務記錄；未新增 CSS、schema、依賴或 breakpoint 變更。獨立審查結果為「無規格缺漏」與「無品質阻塞」。
