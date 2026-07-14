# Mobile Unassigned Guest Card Drag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓手機版未分配賓客卡片除「編／刪」外的整個表面都能以 250ms 長按啟動拖曳，同時保留清單捲動、多選與桌面 grip 行為。

**Architecture:** 沿用 `App` 已計算的 `isMobileWorkspace`，透過唯一的 `UnassignedPool` 將手機整卡拖曳旗標傳到 `GuestCard`。`GuestCard` 只切換 dnd-kit listeners、attributes 與 activator ref 的掛載位置，不改 sensor、collision、drop 或持久化流程；action 按鈕明確攔截 dnd-kit 的各種啟動事件。

**Tech Stack:** React 19、Vite 8、`@dnd-kit/core` 6.3、JavaScript/JSX、Node assertion gates、Codex in-app Browser。

## Global Constraints

- 手機工作區邊界固定為 `width <= 760px`；`761px` 起維持桌面行為。
- 保留 TouchSensor `delay: 250`、`tolerance: 8`，不得縮短或移除。
- 「編」與「刪」按鈕不得啟動觸控、滑鼠或鍵盤拖曳；按鈕間空白仍可拖曳。
- 多選模式維持整列選取，不新增單筆拖曳入口。
- 不改 IndexedDB、座位資料、collision、drop、overlay、卡片版面或 CSS token。
- 不新增 npm dependency；所有使用者介面文字維持繁體中文。
- 保留工作樹既有修改。`src/App.jsx` 與 `scripts/check-mobile-workspace.mjs` 在本任務前已是 dirty；不得把既有差異一併 stage 或 commit。
- 實作前先依 `ui-ux-pro-max` 取得 touch interaction 與 React 指引，確認本次不需要視覺重設。

---

### Task 1: 手機整卡 activator 與 action 隔離

**Files:**
- Create: `scripts/check-mobile-guest-card-drag.mjs`
- Modify: `scripts/check-mobile-workspace.mjs:666-699`
- Modify: `package.json`
- Modify: `src/App.jsx:886-898`
- Modify: `src/components/UnassignedPool.jsx:10-28, 316-322`
- Modify: `src/components/GuestCard.jsx:8-38, 78-105, 143-166`

**Execution adjustment (2026-07-14):** `scripts/check-mobile-workspace.mjs` 在本任務 RED 階段被另一個工作流程加入尚未完成的 `ExportOptionsDialog` 契約，導致共享 gate 先因無關檔案缺失而失敗。為保留對方 test-first 工作且隔離本功能，拖曳契約改放在新的 focused gate；共享檔中的本任務區塊已移除，其他並行差異保持原樣。

**Interfaces:**
- Consumes: `App` 的 `isMobileWorkspace: boolean`、既有 dnd-kit `listeners`、`attributes`、`setNodeRef`、`setActivatorNodeRef`。
- Produces: `UnassignedPool.dragFromCardSurface: boolean` 與 `GuestCard.surfaceDraggable: boolean`；兩者只控制 activator 掛載位置，不改 callback 或 state shape。

- [x] **Step 1: 讀取實作技能並執行 UI/UX preflight**

完整讀取 `superpowers:systematic-debugging`、`superpowers:test-driven-development`、`build-web-apps:react-best-practices` 與 `ui-ux-pro-max` 後，執行：

```powershell
python "C:\Users\jerem\.codex\skills\ui-ux-pro-max\scripts\search.py" "touch-first wedding seating productivity drag and drop" --design-system -p "Wedding Seating Helper"
python "C:\Users\jerem\.codex\skills\ui-ux-pro-max\scripts\search.py" "touch drag activator accessibility scrolling" --stack react
```

Expected: 指引支持保留清楚的 touch target、鍵盤可操作性與垂直捲動；不得因此導入新視覺系統或套件。

- [x] **Step 2: 建立隔離的手機整卡拖曳契約**

新增 `scripts/check-mobile-guest-card-drag.mjs`：

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

const appSource = read('src/App.jsx');
const unassignedPoolSource = read('src/components/UnassignedPool.jsx');
const guestCardSource = read('src/components/GuestCard.jsx');
const guestDndSource = read('src/hooks/useGuestDragAndDrop.js');
const guestCardCss = read('src/components/GuestCard.css');

assertIncludes(appSource, [
  'dragFromCardSurface={isMobileWorkspace}',
], 'App must pass its canonical mobile breakpoint state to the unassigned guest surface');

assertIncludes(unassignedPoolSource, [
  'dragFromCardSurface = false',
  'surfaceDraggable={dragFromCardSurface && !selectMode}',
], 'Unassigned guests must enable the card surface only in mobile non-select mode');

assertIncludes(guestCardSource, [
  'surfaceDraggable = false',
  'const usesCardSurface = compact || surfaceDraggable',
  'const rootDragProps = usesCardSurface',
  'const gripDragProps = usesCardSurface',
  'setSurfaceDraggableNodeRef',
  'ref={surfaceDraggable ? setSurfaceDraggableNodeRef : setNodeRef}',
  'ref={usesCardSurface ? undefined : setActivatorNodeRef}',
], 'Mobile unassigned guests must use the whole card while desktop keeps the grip activator');

for (const eventProp of [
  'onPointerDown={stopDragActivation}',
  'onMouseDown={stopDragActivation}',
  'onTouchStart={stopDragActivation}',
  'onKeyDown={stopDragActivation}',
]) {
  assert.equal(
    guestCardSource.split(eventProp).length - 1,
    2,
    `Both guest action buttons must isolate ${eventProp}`
  );
}

assertIncludes(guestDndSource, [
  'TouchSensor',
  'delay: 250',
  'tolerance: 8',
], 'Whole-card mobile drag must retain the established long-press scroll guard');

assertIncludes(guestCardCss, [
  'touch-action: pan-y',
  '.guest-card__grip',
  'touch-action: none',
], 'The expanded mobile activator must preserve vertical list scrolling');

console.log('Mobile unassigned guest card drag checks passed.');
```

在 `package.json` scripts 加入：

```json
"check:mobile-guest-card-drag": "node scripts/check-mobile-guest-card-drag.mjs"
```

- [x] **Step 3: 執行 gate 並確認 RED**

Run:

```powershell
npm run check:mobile-guest-card-drag
```

Expected: FAIL，第一個新契約指出缺少 `dragFromCardSurface={isMobileWorkspace}`；既有程式碼不應意外通過。

- [x] **Step 4: 從 App 傳遞唯一的手機模式狀態**

在 `src/App.jsx` 的 `<UnassignedPool>` props 加入：

```jsx
<UnassignedPool
  guests={state.guests}
  unassignedIds={state.unassignedGuestIds}
  guestGroups={state.guestGroups ?? []}
  lockedAssignments={state.lockedAssignments ?? {}}
  dragFromCardSurface={isMobileWorkspace}
  tables={state.tables}
  onEdit={handleOpenEdit}
  onDelete={removeGuest}
  onBatchMove={batchMoveGuests}
  toast={toast}
  collapsed={poolCollapsed}
  onToggleCollapse={() => setPoolCollapsed(v => !v)}
/>
```

不得在 `GuestCard` 或 `UnassignedPool` 新增第二個 `matchMedia` 監聽。

- [x] **Step 5: 由 UnassignedPool 排除多選模式**

在 `src/components/UnassignedPool.jsx` 的 JSDoc 與 props 加入旗標：

```jsx
 *   dragFromCardSurface — bool (mobile non-action card surface starts drag)
 */
export default function UnassignedPool({
  guests,
  unassignedIds,
  guestGroups = [],
  lockedAssignments = {},
  dragFromCardSurface = false,
  tables = [],
  onEdit,
  onDelete,
  onBatchMove,
  toast,
  collapsed = false,
  onToggleCollapse,
}) {
```

在唯一的未分配 `GuestCard` 加入：

```jsx
<GuestCard
  guest={guest}
  onRemove={undefined}
  onEdit={selectMode ? undefined : onEdit}
  onDelete={selectMode ? undefined : onDelete}
  locked={Boolean(lockedAssignments?.[guest.id])}
  surfaceDraggable={dragFromCardSurface && !selectMode}
/>
```

`selectMode` 為 `true` 時不把 listeners 搬到卡片 root，維持既有整列選取優先權。

- [x] **Step 6: 切換 GuestCard activator 並隔離 action 事件**

在 `src/components/GuestCard.jsx` 的 imports 之後加入共用 handler：

```js
function stopDragActivation(event) {
  event.stopPropagation();
}
```

將 component signature 改為以下完整 props 清單；既有 `useDraggable` 呼叫內容不變：

```jsx
export default function GuestCard({
  guest,
  onRemove,
  onEdit,
  onDelete,
  compact = false,
  className = '',
  locked = false,
  surfaceDraggable = false,
}) {
```

緊接現有 `useDraggable({ ... })` 呼叫之後插入：

```jsx
  const setSurfaceDraggableNodeRef = useCallback((node) => {
    setNodeRef(node);
    setActivatorNodeRef(node);
  }, [setActivatorNodeRef, setNodeRef]);
```

以以下三行完整取代目前的 `rootDragProps` 與 `gripDragProps` 兩行：

```jsx
  const usesCardSurface = compact || surfaceDraggable;
  const rootDragProps = usesCardSurface ? { ...listeners, ...attributes } : {};
  const gripDragProps = usesCardSurface ? {} : { ...listeners, ...attributes };
```

只將 card root 的 ref：

```jsx
ref={setNodeRef}
```

取代為：

```jsx
ref={surfaceDraggable ? setSurfaceDraggableNodeRef : setNodeRef}
```

以以下完整區塊取代目前的 grip `<span>`：

```jsx
<span
  ref={usesCardSurface ? undefined : setActivatorNodeRef}
  className="guest-card__grip"
  aria-hidden={usesCardSurface ? 'true' : undefined}
  aria-label={usesCardSurface ? undefined : `拖曳 ${guest.name}`}
  {...gripDragProps}
>⠿</span>
```

在「編」與「刪」兩個 button 上各自加入完整事件隔離：

```jsx
onPointerDown={stopDragActivation}
onMouseDown={stopDragActivation}
onTouchStart={stopDragActivation}
onKeyDown={stopDragActivation}
```

保留兩個按鈕各自既有的 `onClick`；不要把 stop handler 掛在 `.guest-card__actions` 容器，否則按鈕之間的空白會被錯誤排除在拖曳範圍外。

- [x] **Step 7: 執行 focused GREEN 驗證**

Run:

```powershell
npm run check:mobile-guest-card-drag
npm run check:phase5-dnd-refactor
```

Expected:

```text
Mobile unassigned guest card drag checks passed.
Phase 5 DnD refactor smoke passed
```

另執行 `npm run check:mobile-workspace`。若並行的 `ExportOptionsDialog.jsx` 尚未完成，保留其精確錯誤為外部 RED，不修改或移除該契約；若對方工作已完成，則要求 gate 通過。

- [x] **Step 8: 執行靜態與 production 驗證**

Run:

```powershell
npm run lint
npm run build
git diff --check
```

Expected: ESLint 0 errors、Vite build exit 0、`git diff --check` 無 whitespace error；既有 chunk-size warning 可記錄但不視為本次失敗。

- [x] **Step 9: 複核變更範圍，不提交既有 dirty source**

Run:

```powershell
git diff -- src/App.jsx src/components/UnassignedPool.jsx src/components/GuestCard.jsx package.json scripts/check-mobile-guest-card-drag.mjs
git status --short
```

Expected: 本任務差異只有 breakpoint prop、activator 切換、action 事件隔離、新 focused gate 與 npm script。由於 `src/App.jsx` 的既有修改是此功能的未提交基礎，不執行 `git add` 或 source commit；不得製造缺少手機基礎程式碼的部分提交。

---

### Task 2: 手機與桌面 rendered interaction QA

**Files:**
- Modify: `docs/superpowers/plans/2026-07-14-mobile-unassigned-guest-card-drag.md`（只更新 checkboxes 與 Review Evidence）
- Runtime only: no source or persisted guest deletion

**Interfaces:**
- Consumes: Task 1 的 `surfaceDraggable` 行為與既有 `TouchSensor` 250ms/8px 契約。
- Produces: 手機整卡拖曳、action 排除、清單捲動與桌面 grip-only 的瀏覽器證據。

- [x] **Step 1: 讀取 Browser 技能並定義 target flow**

完整讀取 `browser:control-in-app-browser` 與 `build-web-apps:frontend-testing-debugging`。本次 Browser availability 分類為 `Available`，不得先改用一般 Playwright。

記錄 target flow：

```text
The flow under test is: 座位圖 → 手機「賓客」面板 → 從姓名／卡片空白區啟動拖曳並取消 → 編／刪與清單捲動仍維持原行為。
```

- [x] **Step 2: 啟動隔離的 Vite dev server**

使用 `127.0.0.1:4173` 與 repo 既有 base path：

```powershell
$stdout = Join-Path $env:TEMP 'wedding-seat-mobile-card-drag-vite.out.log'
$stderr = Join-Path $env:TEMP 'wedding-seat-mobile-card-drag-vite.err.log'
$server = Start-Process -FilePath 'npm.cmd' `
  -ArgumentList 'run','dev','--','--host','127.0.0.1','--port','4173' `
  -WorkingDirectory 'D:\Wedding\排座位' `
  -RedirectStandardOutput $stdout `
  -RedirectStandardError $stderr `
  -WindowStyle Hidden `
  -PassThru
$server.Id
```

Expected: `http://127.0.0.1:4173/wedding_seat/` 回應 200。若 4173 已被占用，先驗證 listener 的 command line 與 workspace；不可停止不屬於本 workspace 的程序。

- [x] **Step 3: 執行 Browser 基礎健康檢查**

依 Browser 技能建立命名 session、取得同一 tab、前往 `http://127.0.0.1:4173/wedding_seat/`，並驗證：

- URL 與 title 是 Wedding Seating Helper。
- DOM snapshot 有「排座位幫手」與座位圖內容，不是空白頁。
- 無 Vite/React error overlay。
- console 沒有與本次流程相關的 error 或 warning。
- 擷取 390×844 手機 viewport 的初始 screenshot 到 `$env:TEMP` 或 Browser runtime，不寫入 repo。

- [x] **Step 4: 驗證手機卡片表面、action 與捲動**

在 390×844：

1. 切到「座位圖」，開啟「賓客」面板。
2. 在第一張未分配卡片的姓名或 body 按下並移動超過 8px，確認 DragOverlay 出現；按 Escape 取消，確認名單順序未改。
3. 在卡片非按鈕空白區重做一次，確認同樣可啟動並取消。
4. 點「編」，確認只開啟「編輯賓客」視窗且沒有 DragOverlay；關閉視窗。
5. 點「刪」一次，確認按鈕進入「確認」狀態、沒有 DragOverlay，也未刪除資料。
6. 對 `.unassigned-pool__body` 執行垂直捲動，確認 `scrollTop` 增加且沒有啟動拖曳。
7. 進入「多選」，點一張卡片，確認選取數變為 1 且沒有 DragOverlay；取消多選。
8. 擷取整卡拖曳中與編輯視窗兩張 screenshot。

若 Browser runtime 無法產生 trusted multi-touch/touch-hold，明確記錄限制；250ms/8px 由 `TouchSensor` source gate 證明，runtime 仍以同一 mobile root activator 的 mouse path 證明熱區與 action 邊界。

- [x] **Step 5: 驗證桌面 grip-only 未回歸**

切到 1440×900：

1. 在未分配賓客姓名/body 按下並移動超過 8px，確認沒有 DragOverlay。
2. 從左側 grip 按下並移動超過 8px，確認 DragOverlay 出現；按 Escape 取消。
3. 點「編」確認仍只開啟編輯視窗。
4. 檢查 console 仍無相關 error/warning。

- [x] **Step 6: 安全清理 dev server**

查詢 4173 listener，確認 command line 同時包含 `D:\Wedding\排座位` 與 `vite` 後才停止該 owning PID；若不符合，保留程序並回報，不得依 port 盲目終止。

- [x] **Step 7: 寫回 Review Evidence 並提交文件證據**

將本文件所有已完成步驟勾選，並以實際輸出更新下方 Review Evidence。只提交這份 task artifact：

```powershell
git add -- docs/superpowers/plans/2026-07-14-mobile-unassigned-guest-card-drag.md
git diff --cached --check -- docs/superpowers/plans/2026-07-14-mobile-unassigned-guest-card-drag.md
git commit -m "docs: record mobile guest drag verification"
```

Expected: commit 僅包含本計畫文件；source changes 與既有 dirty worktree 保持未暫存。

## Review Evidence

### Automated verification (2026-07-14)

- TDD RED：新增 focused gate 後，`npm run check:mobile-guest-card-drag` 先因缺少 `dragFromCardSurface={isMobileWorkspace}` 精確失敗；完成實作後轉為 GREEN。
- Fresh GREEN：`check:mobile-guest-card-drag`、`check:phase5-dnd-refactor`、`check:mobile-workspace` 全部 exit 0。
- Static/production：`npm run lint` 與 `npm run build` exit 0；build 僅回報既有的 500 kB chunk-size warning。`git diff --check` 無 whitespace error，只有 Git 的 LF→CRLF 提示。
- 契約確認保留 `TouchSensor` 的 `delay: 250`、`tolerance: 8`，卡片維持 `touch-action: pan-y`，grip 維持 `touch-action: none`。

### Rendered Browser QA

- 使用 fresh `localhost:4173/wedding_seat/` origin 驗證 Wedding Seating Helper；`127.0.0.1` origin 有既存 service worker 快取舊頁面，因此未用它判定本次結果。
- 390×844：從賓客姓名／卡片本體以及「編／刪」之間的空白啟動拖曳，dnd-kit live status 均回報 dropped；名單筆數與順序未改。
- 390×844：「編」只開啟「編輯賓客」視窗；「刪」只進入「確認刪除」，兩者皆無 DragOverlay、未誤拖或刪除資料。
- 390×844：多選模式點選一張卡片後，選取數為 1、`aria-selected=true` 且無 DragOverlay；取消多選正常。
- Browser CUA 無法穩定模擬真實行動裝置的 250ms touch-hold 與清單觸控捲動；此部分由 source gate、`touch-action: pan-y` 與 250ms/8px sensor 契約證明，仍保留真機 Safari 最終抽查風險。
- 1440×900：卡片 root 沒有 dnd role/tabindex/aria-pressed，從姓名/body 拖移後 live status 仍為空、無 overlay；左側 grip 維持 `role=button`、`tabindex=0`，從 grip 拖移後 live status 回報賓客已 dropped。
- 最終 console 僅有 Vite connect 與 React DevTools info，沒有 error/warning；未發現 Vite/React/DnD overlay。
- Screenshots：`C:\Users\jerem\AppData\Local\Temp\wedding-seat-mobile-guest-sheet-390x844.png`、`C:\Users\jerem\AppData\Local\Temp\wedding-seat-mobile-edit-no-drag-390x844.png`。

### Cleanup and scope review

- 已核對 4173 listener 的命令列為 `D:\Wedding\排座位\node_modules\...\vite` 後停止 PID 44192；停止後 listener 數為 0。
- 本功能只新增 mobile breakpoint prop、整卡 activator 切換、action 啟動事件隔離、focused gate 與 npm script；未變更 sensor、collision、drop、資料或 CSS token。
- 工作樹含本任務前既有且仍持續中的 mobile source 修改；依計畫不 stage/commit source，避免產生不完整部分提交。
