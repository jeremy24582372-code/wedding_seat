# Cross-Device Unassigned Guest Card Drag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓手機與桌機的未分配賓客卡片在非多選模式下都可從「編／刪」以外的整張卡片啟動拖曳，同時保留手機 250ms 長按、桌機 8px 滑鼠門檻及桌次內賓客既有行為。

**Architecture:** 將整卡拖曳規則收斂到唯一的 `UnassignedPool`，由它在 `!selectMode` 時固定傳入 `surfaceDraggable`，不再由 `App` 的手機 breakpoint 控制。`GuestCard` 沿用既有通用 activator 切換與 action 事件隔離；不改 sensor、collision、drop、overlay 或持久化流程。

**Tech Stack:** React 19、Vite 8、`@dnd-kit/core` 6.3、JavaScript/JSX、Node assertion gates、Codex in-app Browser。

## Global Constraints

- 僅改「未分配賓客」清單；桌次內已分配賓客、桌次物件與場地物件不變。
- 手機 TouchSensor 保留 `delay: 250`、`tolerance: 8`；桌機 MouseSensor 保留 `distance: 8`。
- 「編」與「刪」不得啟動觸控、滑鼠或鍵盤拖曳；兩按鈕之間的空白仍可拖曳。
- 多選模式維持整列選取，不開放單筆拖曳。
- 卡片版面、CSS token、collision、drop、overlay、IndexedDB 與資料 schema 不變；只讓 cursor 反映實際 activator 範圍。
- 不新增 npm dependency；所有人類可見文字維持繁體中文。
- 工作樹包含使用者既有修改，尤其 `src/App.jsx` 與 `scripts/check-mobile-workspace.mjs`；只做精確局部編輯，不 stage 或 commit source。
- Subagent 僅用於獨立唯讀審查或隔離 QA；共享 source 修改由單一執行者完成。

---

### Task 1: 將未分配卡片 activator 收斂為跨裝置契約

**Files:**
- Create: `scripts/check-unassigned-guest-card-drag.mjs`
- Delete: `scripts/check-mobile-guest-card-drag.mjs`
- Modify: `package.json:34`
- Modify: `src/App.jsx:906-919`
- Modify: `src/components/UnassignedPool.jsx:8-27, 110-130, 316-327`
- Modify: `scripts/check-mobile-workspace.mjs:683-713`
- Modify: `src/components/GuestCard.jsx:96-111`
- Modify: `src/components/GuestCard.css:20-29, 70-82`
- Read only: `src/hooks/useGuestDragAndDrop.js`
- Read only: `src/components/GuestCard.css`

**Interfaces:**
- Consumes: `GuestCard.surfaceDraggable: boolean`、`GuestCard` 既有 action 事件隔離、MouseSensor `distance: 8`、TouchSensor `delay: 250/tolerance: 8`。
- Produces: `UnassignedPool` 的不變量 `surfaceDraggable={!selectMode}`；`App` 不再傳遞 `dragFromCardSurface`。

- [ ] **Step 1: 建立會失敗的跨裝置 focused gate**

以以下完整內容新增 `scripts/check-unassigned-guest-card-drag.mjs`，並刪除舊的 `scripts/check-mobile-guest-card-drag.mjs`：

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

assert.equal(
  appSource.includes('dragFromCardSurface='),
  false,
  'App must not couple unassigned-card drag activation to a responsive breakpoint'
);

assert.equal(
  unassignedPoolSource.includes('dragFromCardSurface'),
  false,
  'UnassignedPool must own the cross-device card-surface contract directly'
);

assertIncludes(unassignedPoolSource, [
  'surfaceDraggable={!selectMode}',
  'if (e.target !== e.currentTarget) return;',
], 'Unassigned guests must use the whole card outside multi-select mode on every device');

assertIncludes(guestCardSource, [
  'surfaceDraggable = false',
  'const usesCardSurface = compact || surfaceDraggable',
  'const rootDragProps = usesCardSurface',
  'const gripDragProps = usesCardSurface',
  'setSurfaceDraggableNodeRef',
  'ref={surfaceDraggable ? setSurfaceDraggableNodeRef : setNodeRef}',
  'ref={usesCardSurface ? undefined : setActivatorNodeRef}',
  "surfaceDraggable ? 'guest-card--surface-draggable' : ''",
], 'GuestCard must keep the reusable whole-card activator without changing other card surfaces');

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
  'MouseSensor',
  'activationConstraint: { distance: 8 }',
  'TouchSensor',
  'activationConstraint: { delay: 250, tolerance: 8 }',
], 'Cross-device whole-card drag must retain the established mouse and touch activation guards');

assertIncludes(guestCardCss, [
  'touch-action: pan-y',
  '.guest-card__grip',
  'touch-action: none',
  '.guest-card.guest-card--surface-draggable',
  'cursor: grab',
  'cursor: grabbing',
], 'The expanded card activator must preserve vertical touch scrolling');

assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable\s*\{[^}]*cursor:\s*grab/,
  'Whole-card draggable guests must expose a matching grab cursor'
);

assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable:active\s*\{[^}]*cursor:\s*grabbing/,
  'Active whole-card draggable guests must expose a matching grabbing cursor'
);

console.log('Cross-device unassigned guest card drag checks passed.');
```

將 `package.json` 的舊 script：

```json
"check:mobile-guest-card-drag": "node scripts/check-mobile-guest-card-drag.mjs"
```

完整取代為：

```json
"check:unassigned-guest-card-drag": "node scripts/check-unassigned-guest-card-drag.mjs"
```

- [ ] **Step 2: 執行 focused gate 並確認 RED**

Run:

```powershell
npm run check:unassigned-guest-card-drag
```

Expected: FAIL，訊息為 `App must not couple unassigned-card drag activation to a responsive breakpoint`；現況仍有 `dragFromCardSurface={isMobileWorkspace}`，不得意外通過。

- [ ] **Step 3: 實作最小跨裝置 wiring**

在 `src/App.jsx` 的唯一 `<UnassignedPool>` 移除：

```jsx
dragFromCardSurface={isMobileWorkspace}
```

在 `src/components/UnassignedPool.jsx` 移除 JSDoc：

```js
 *   dragFromCardSurface — bool (mobile non-action card surface starts drag)
```

並從 props 移除：

```js
dragFromCardSurface = false,
```

將唯一未分配 `GuestCard` 的：

```jsx
surfaceDraggable={dragFromCardSurface && !selectMode}
```

完整取代為：

```jsx
surfaceDraggable={!selectMode}
```

將 `handleGuestKeyDown` 開頭的 grip-specific guard：

```js
if (e.target?.closest?.('.guest-card__grip')) return;
```

完整取代為 wrapper boundary：

```js
if (e.target !== e.currentTarget) return;
```

這讓外層 list Arrow-key 導覽只在 `UnassignedGuestItem` 自身聚焦時執行；整卡 dnd activator 的鍵盤事件不會同時移動 sibling focus。

不得修改 `GuestCard` 預設值；`surfaceDraggable = false` 必須繼續保護其他非 compact 卡片。

在 `src/components/GuestCard.jsx` 的 root class list 中，緊接 compact class 加入：

```jsx
surfaceDraggable ? 'guest-card--surface-draggable' : '',
```

在 `src/components/GuestCard.css` 保留非 compact 的 default cursor，並在該區塊後新增：

```css
.guest-card.guest-card--surface-draggable {
  cursor: grab;
}

.guest-card.guest-card--surface-draggable:active {
  cursor: grabbing;
}
```

不得直接刪除 `.guest-card:not(.guest-card--compact)` 的 default 規則，否則多選模式會顯示錯誤的 grab cursor。selector 必須同時包含 `.guest-card` 與 `.guest-card--surface-draggable`，使 specificity 足以覆蓋既有 non-compact default／active 規則。

- [ ] **Step 4: 同步共享 mobile workspace gate**

在 `scripts/check-mobile-workspace.mjs` 以以下區塊取代舊的 `dragFromCardSurface` 三組斷言；只動這個契約區塊：

```js
assert.equal(
  appSource.includes('dragFromCardSurface='),
  false,
  'App must not couple unassigned-card drag activation to a responsive breakpoint'
);

assert.equal(
  unassignedPoolSource.includes('dragFromCardSurface'),
  false,
  'UnassignedPool must own the cross-device card-surface contract directly'
);

assertIncludes(unassignedPoolSource, [
  'surfaceDraggable={!selectMode}',
  'if (e.target !== e.currentTarget) return;',
], 'Unassigned guests must use the whole card outside multi-select mode on every device');

assertIncludes(guestCardSource, [
  'surfaceDraggable = false',
  'const usesCardSurface = compact || surfaceDraggable',
  'const rootDragProps = usesCardSurface',
  'const gripDragProps = usesCardSurface',
  'setSurfaceDraggableNodeRef',
  'ref={surfaceDraggable ? setSurfaceDraggableNodeRef : setNodeRef}',
  'ref={usesCardSurface ? undefined : setActivatorNodeRef}',
  "surfaceDraggable ? 'guest-card--surface-draggable' : ''",
], 'Unassigned guests must use the whole card on every device without changing other card surfaces');
```

保留緊接其後的 action isolation 斷言，並將舊的 grip-specific keyboard navigation 斷言：

```js
assertIncludes(unassignedPoolSource, [
  "e.target?.closest?.('.guest-card__grip')",
], 'Guest-list arrow navigation must ignore grip events without blocking the document KeyboardSensor');
```

完整取代為：

```js
assertIncludes(unassignedPoolSource, [
  'if (e.target !== e.currentTarget) return;',
], 'Guest-list arrow navigation must ignore every nested activator/control event without blocking the document KeyboardSensor');
```

將共享 gate 的舊 cursor 斷言：

```js
assert.match(
  guestCardCss,
  /\.guest-card:not\(\.guest-card--compact\)\s*\{[^}]*cursor:\s*default/,
  'Non-compact guest cards must reserve the grab cursor for the actual grip'
);
```

完整取代為：

```js
assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable\s*\{[^}]*cursor:\s*grab/,
  'Whole-card draggable guests must expose a matching grab cursor'
);

assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable:active\s*\{[^}]*cursor:\s*grabbing/,
  'Active whole-card draggable guests must expose a matching grabbing cursor'
);
```

- [ ] **Step 5: 執行 focused GREEN 與鄰近回歸 gates**

Run:

```powershell
npm run check:unassigned-guest-card-drag
npm run check:mobile-workspace
npm run check:phase5-dnd-refactor
```

Expected:

```text
Cross-device unassigned guest card drag checks passed.
Mobile workspace smoke passed.
Phase 5 DnD refactor smoke passed
```

- [ ] **Step 6: 執行 static 與 production 驗證**

Run:

```powershell
npm run lint
npm run build
git diff --check
```

Expected: ESLint 0 errors、Vite build exit 0、`git diff --check` 無 whitespace error；既有 chunk-size warning 可記錄但不視為失敗。

- [ ] **Step 7: 複核變更範圍且不提交 shared source**

Run:

```powershell
git diff -- package.json src/App.jsx src/components/UnassignedPool.jsx src/components/GuestCard.jsx src/components/GuestCard.css scripts/check-mobile-workspace.mjs
Get-Content -Raw scripts/check-unassigned-guest-card-drag.mjs
git status --short
```

Expected: 本任務只移除 breakpoint prop、把未分配卡片改成 `surfaceDraggable={!selectMode}`、加入 surface cursor class、更新 keyboard guard、focused/shared gates 與 npm script。不得 stage 或 commit source，避免把使用者既有 mobile 修改混入部分提交。

---

### Task 2: 跨裝置 rendered interaction QA 與證據

**Files:**
- Modify: `docs/superpowers/plans/2026-07-14-cross-device-unassigned-guest-card-drag.md`（只更新 checkboxes 與 Review Evidence）
- Runtime only: isolated local origin and temporary guests

**Interfaces:**
- Consumes: Task 1 的 `surfaceDraggable={!selectMode}`、既有 action isolation、MouseSensor 8px 與 TouchSensor 250ms/8px。
- Produces: 手機／桌機未分配整卡拖曳、action 排除、多選優先及桌次內卡片不變的 rendered evidence。

- [ ] **Step 1: 啟動隔離的 Vite server 並確認 fresh origin**

在隱藏視窗啟動 `127.0.0.1:4173`；若該 origin 命中既有 Service Worker 舊頁面，改用同一 listener 的 `localhost:4173/wedding_seat/` fresh origin。啟動前若 4173 已被占用，先驗證 PID command line 屬於 `D:\Wedding\排座位` 與 Vite；不得依 port 盲目終止程序。

- [ ] **Step 2: 驗證 390×844 手機契約**

在獨立 local storage 建立至少兩位暫存未分配賓客，驗證：

1. 姓名/body、卡片空白區與「編／刪」間隙皆可啟動拖曳。
2. 「編」只開啟編輯視窗；「刪」只進入二次確認，兩者皆無 DragOverlay。
3. 多選模式點一張卡片只增加選取數，不啟動拖曳。
4. console 無 error/warning，無 Vite/React/DnD error overlay。
5. 若 runtime 無法產生 trusted touch-hold，明確記錄限制；250ms/8px 以 source gate 證明。

- [ ] **Step 3: 驗證 1440×900 桌機契約**

驗證：

1. 未分配賓客 root 有 dnd activator attributes；從姓名/body、空白區與左側 grip 移動超過 8px 均啟動 dnd-kit live announcement。
2. 非多選時整卡 computed cursor 為 `grab`，按下時為 `grabbing`；多選模式恢復 `default`。
3. 以卡片 root 執行 Space → ArrowUp／ArrowDown → Escape，外層清單不得把焦點移到相鄰 option；「編／刪」按 Enter 不啟動拖曳。
4. 「編」與「刪」不啟動滑鼠拖曳。
5. 多選模式仍只選取。
6. 將一位暫存賓客分配到桌次後，驗證實際 `TableZone` 座位的拖曳與 action 行為維持既有契約；不得誤以 compact `GuestCard` 代替 `TableZone` 驗證。
7. console 仍無相關 error/warning。

- [ ] **Step 4: 安全清理 Browser 與 Vite server**

先 reset viewport，再 finalize Browser tabs。查詢 4173 listener 並核對 command line 同時包含 `D:\Wedding\排座位` 與 `vite` 後才停止 owning PID；停止後確認 listener 數為 0。

- [ ] **Step 5: 寫回 Review Evidence 並只提交計畫證據**

將本文件已完成步驟勾選，記錄 RED/GREEN、lint/build、Browser matrix、console、runtime 限制與 server cleanup。只提交本計畫文件：

```powershell
git add -- docs/superpowers/plans/2026-07-14-cross-device-unassigned-guest-card-drag.md
git diff --cached --check -- docs/superpowers/plans/2026-07-14-cross-device-unassigned-guest-card-drag.md
git commit -m "docs: record cross-device guest drag verification"
```

Expected: commit 僅包含本計畫文件；source 與既有 dirty worktree 保持未暫存。

## Review Evidence

Execution has not started. Task 2 Step 5 records the observed RED failure, GREEN outputs, lint/build results, mobile/desktop interaction evidence, console health, Browser limitations, safe server cleanup, and final scope review here.
