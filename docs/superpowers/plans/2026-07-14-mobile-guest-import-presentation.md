# Mobile Guest Import Presentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修正手機 Safari 開啟 `ImportGuestsModal` 時的自動鍵盤／跳轉，並在完整保留原始內容順序的前提下，建立 760px 以下的清晰、觸控友善匯入版面。

**Architecture:** 以一個新 focused source-contract gate 鎖定 `ImportGuestsModal` 的初始焦點、section 順序與手機 CSS，不修改目前已被其他工作共用的 aggregate gate。JSX 僅把 initial focus 從第一格輸入框移到關閉按鈕；CSS 追加嚴格的 `width <= 760px` presentation layer，沿用同一元件、handlers、draftRows 與 Visual Viewport/focus-scope 基礎設施。

**Tech Stack:** React 19、JavaScript／JSX、Vanilla CSS design tokens、Node `assert` source-contract gate、Vite 8、in-app Browser／Chromium viewport QA。

## Global Constraints

- DOM、視覺與鍵盤順序必須維持：`需要的資料欄位` → `Google Sheets／Excel／CSV` → `貼上資料`。
- 所有內容預設展開；不得新增重排、收合、頁籤、步驟流程或第二套 mobile component/state flow。
- 760px 以下套用新 presentation；761px 以上保留現有桌機三欄版面。
- 開啟 modal 後初始焦點必須是「關閉」，body `scrollTop=0`，不得自動喚起鍵盤。
- URL、action、row toolbar、checkbox hit area、editable cell 與 footer 控制在手機至少 44px；相鄰 actions 至少 8px。
- 保留 Visual Viewport、focus containment、Escape、return-focus、safe-area、16px input 與零頁面水平溢位契約。
- 不改 import callbacks、50-row draft、解析、validation、party model、IndexedDB、快照或資料 schema。
- 所有 UI 文案使用繁體中文，不新增 npm 相依套件。
- 工作樹已有大量使用者／其他任務未提交變更，且 `ImportGuestsModal.jsx` 已包含未提交的共用 focus-scope 整合。不得重置、覆寫或提交那些變更；本任務不 stage/commit production files，除非能證明 staged diff 完全隔離且使用者另行要求。
- 實作前基線：`node scripts/check-mobile-workspace.mjs` 與 `node scripts/check-phase4-designer-ux.mjs` 均為 exit 0；完成後兩者必須保持 GREEN。

---

### Task 1: 鎖定 section 順序並修正初始焦點

**Files:**
- Create: `scripts/check-mobile-import-guests.mjs`
- Modify: `src/components/ImportGuestsModal.jsx:159-176, 433-441, 617-628`
- Test: `scripts/check-mobile-import-guests.mjs`

**Interfaces:**
- Consumes: `useDialogFocusScope({ containerRef, initialFocusRef, onClose })`、既有 `panelRef`、`activeRowIndexRef`。
- Produces: `closeButtonRef` 作為穩定 initial-focus target；section DOM order 與每區單一實例 source contract。

- [x] **Step 1: 建立 focused gate 的 focus/order RED**

建立 `scripts/check-mobile-import-guests.mjs`：

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const modalSource = read('src/components/ImportGuestsModal.jsx');
const modalCss = read('src/components/ImportGuestsModal.css');

function assertIncludes(source, fragments, message) {
  for (const fragment of fragments) {
    assert.equal(source.includes(fragment), true, `${message}: missing ${fragment}`);
  }
}

function assertCssRuleIncludes(source, selector, fragments, message) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bodies = [...source.matchAll(new RegExp(`${escapedSelector}\\s*\\{([^{}]*)\\}`, 'g'))]
    .map(match => match[1]);
  assert.equal(
    bodies.some(body => fragments.every(fragment => body.includes(fragment))),
    true,
    message
  );
}

assertIncludes(modalSource, [
  'const closeButtonRef = useRef(null)',
  'useDialogFocusScope({ containerRef: panelRef, initialFocusRef: closeButtonRef, onClose })',
  'ref={closeButtonRef}',
], 'ImportGuestsModal must initially focus its close button');

assert.equal(
  modalSource.includes('firstCellRef'),
  false,
  'ImportGuestsModal must not retain a first-cell autofocus ref'
);

const requirementsIndex = modalSource.indexOf('className="import-guests-modal__requirements"');
const sheetsIndex = modalSource.indexOf('className="import-guests-modal__sheets"');
const pasteIndex = modalSource.indexOf('className="import-guests-modal__paste"');
assert.equal(
  requirementsIndex >= 0 && requirementsIndex < sheetsIndex && sheetsIndex < pasteIndex,
  true,
  'ImportGuestsModal must preserve requirements -> sheets -> paste DOM order'
);

for (const className of [
  'import-guests-modal__requirements',
  'import-guests-modal__sheets',
  'import-guests-modal__paste',
]) {
  assert.equal(
    modalSource.split(`className="${className}"`).length - 1,
    1,
    `${className} must render exactly once`
  );
}

console.log('Mobile import guests presentation smoke passed.');
```

- [x] **Step 2: 執行 focused gate 並確認正確 RED**

Run: `node scripts/check-mobile-import-guests.mjs`

Expected: exit 1，第一個錯誤包含 `missing const closeButtonRef = useRef(null)`；不得因讀檔、regex 或語法錯誤失敗。

- [x] **Step 3: 實作最小 initial-focus 修正**

在 `ImportGuestsModal.jsx` 做下列精準變更：

```jsx
const panelRef = useRef(null);
const closeButtonRef = useRef(null);
const fileInputRef = useRef(null);
const activeRowIndexRef = useRef(0);
```

```jsx
useDialogFocusScope({ containerRef: panelRef, initialFocusRef: closeButtonRef, onClose });
```

```jsx
<button
  ref={closeButtonRef}
  className="btn btn-ghost"
  type="button"
  onClick={onClose}
  aria-label="關閉匯入賓客窗格"
>
  關閉
</button>
```

從第一列姓名 input 移除：

```jsx
ref={rowIndex === 0 && column.key === 'name' ? firstCellRef : undefined}
```

不得改動 `activeRowIndexRef.current = rowIndex`；直接貼上仍從預設第 0 列開始。

- [x] **Step 4: 執行 focus/order GREEN 與既有 designer gate**

Run:

```powershell
node scripts/check-mobile-import-guests.mjs
npm run check:phase4-designer-ux
```

Expected: 兩者 exit 0；輸出分別包含 `Mobile import guests presentation smoke passed.` 與 `Phase 4 designer UX smoke passed.`。

- [x] **Step 5: 記錄 checkpoint，不提交共享 production diff**

Run:

```powershell
git diff --check -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx
git diff -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx
```

Expected: 無 whitespace error；diff 只新增 focused gate，並在既有未提交 focus-scope 整合上把 first-cell initial focus 改為 close-button initial focus。

---

### Task 2: 新增保留原順序的手機 presentation layer

**Files:**
- Modify: `scripts/check-mobile-import-guests.mjs`
- Modify: `src/components/ImportGuestsModal.css:478-532`
- Test: `scripts/check-mobile-import-guests.mjs`

**Interfaces:**
- Consumes: 現有 class names、design tokens、`data-mobile-modal="true"` Visual Viewport 幾何。
- Produces: `@media (width <= 760px)` 的單一 presentation layer；`@media (560px <= width <= 760px)` 的 field-list 寬版增強。

- [x] **Step 1: 擴充 CSS 守門條件**

在 focused gate 的 order assertions 後加入：

```js
assertIncludes(modalCss, [
  '@media (width <= 760px)',
  '@media (560px <= width <= 760px)',
], 'ImportGuestsModal must define strict mobile presentation breakpoints');

assertCssRuleIncludes(modalCss, '.import-guests-modal__header', [
  'display: grid',
  'grid-template-columns: minmax(0, 1fr) auto',
  'padding: var(--space-4)',
], 'Mobile import header must stay compact with a dedicated close target');

assertCssRuleIncludes(modalCss, '.import-guests-modal__header .btn', [
  'min-width: 44px',
  'min-height: 44px',
], 'Mobile import close control must be touch sized');

assertCssRuleIncludes(modalCss, '.import-guests-modal__body', [
  'grid-template-columns: 1fr',
  'gap: var(--space-3)',
  'padding: var(--space-3)',
], 'Mobile import body must use one ordered compact column');

assertCssRuleIncludes(modalCss, '.import-guests-modal__url-field input', [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile import URL fields must avoid Safari input zoom and undersized targets');

assertCssRuleIncludes(modalCss, '.import-guests-modal__paste', [
  'min-height: auto',
], 'Mobile paste section must not keep the desktop 560px minimum');

assertCssRuleIncludes(modalCss, '.import-guests-modal__spreadsheet', [
  'min-height: clamp(280px, 42dvh, 420px)',
  'max-height: min(48dvh, 520px)',
  'overscroll-behavior: contain',
  '-webkit-overflow-scrolling: touch',
], 'Mobile spreadsheet must own contained two-axis scrolling');

assertCssRuleIncludes(modalCss, '.import-guests-modal__spreadsheet input', [
  'height: 44px',
  'margin: 4px',
  'width: calc(100% - 8px)',
], 'Mobile spreadsheet inputs must expose 44px targets with visible separation');

assertCssRuleIncludes(modalCss, '.import-guests-modal__checkbox-cell input[type="checkbox"]', [
  'width: 44px',
  'height: 44px',
], 'Mobile spreadsheet checkboxes must expose a 44px hit area');

assertCssRuleIncludes(modalCss, '.import-guests-modal__row-toolbar .btn', [
  'min-height: 44px',
], 'Mobile row tools must be touch sized');

assertCssRuleIncludes(modalCss, '.import-guests-modal__footer', [
  'display: grid',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'padding-bottom: max(var(--space-3), env(safe-area-inset-bottom))',
], 'Mobile footer must keep cancel then import actions visible in one row');
```

- [x] **Step 2: 執行 CSS gate 並確認正確 RED**

Run: `node scripts/check-mobile-import-guests.mjs`

Expected: exit 1，訊息包含 `missing @media (width <= 760px)`；focus/order assertions 已通過。

- [x] **Step 3: 實作完整手機 CSS block**

在 `@media (max-width: 560px)` 之後、`prefers-reduced-motion` 之前加入：

```css
@media (width <= 760px) {
  .import-guests-modal {
    align-items: stretch;
    overflow-x: clip;
    padding-top: max(var(--space-2), env(safe-area-inset-top));
    padding-right: max(var(--space-2), env(safe-area-inset-right));
    padding-bottom: max(var(--space-2), env(safe-area-inset-bottom));
    padding-left: max(var(--space-2), env(safe-area-inset-left));
  }

  .import-guests-modal__panel {
    width: 100%;
    max-height: 100%;
    border-radius: var(--radius-md);
  }

  .import-guests-modal__header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-3);
    padding: var(--space-4);
  }

  .import-guests-modal__header > div {
    min-width: 0;
  }

  .import-guests-modal__header h2 {
    font-size: var(--text-xl);
  }

  .import-guests-modal__header p {
    margin-top: var(--space-1);
    line-height: 1.45;
  }

  .import-guests-modal__header .btn {
    min-width: 44px;
    min-height: 44px;
    align-self: start;
    justify-content: center;
    padding-inline: var(--space-3);
  }

  .import-guests-modal__body {
    grid-template-columns: 1fr;
    gap: var(--space-3);
    padding: var(--space-3);
    overscroll-behavior: contain;
  }

  .import-guests-modal__requirements,
  .import-guests-modal__sheets,
  .import-guests-modal__paste {
    gap: var(--space-3);
    padding: var(--space-3);
  }

  .import-guests-modal__field-summary,
  .import-guests-modal__field-list div,
  .import-guests-modal__parse-status {
    padding: var(--space-3);
  }

  .import-guests-modal__field-list {
    gap: var(--space-2);
  }

  .import-guests-modal__url-field input {
    min-height: 44px;
    font-size: 16px;
  }

  .import-guests-modal__sheets-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }

  .import-guests-modal__sheets-actions .btn,
  .import-guests-modal__external-import > .btn {
    width: 100%;
    min-height: 44px;
    justify-content: center;
  }

  .import-guests-modal__external-import {
    gap: var(--space-3);
    padding-top: var(--space-3);
  }

  .import-guests-modal__paste {
    min-height: auto;
  }

  .import-guests-modal__row-toolbar {
    gap: var(--space-2);
  }

  .import-guests-modal__row-toolbar-left,
  .import-guests-modal__row-toolbar-right {
    width: 100%;
    gap: var(--space-2);
  }

  .import-guests-modal__row-toolbar-left .btn {
    flex: 1 1 120px;
  }

  .import-guests-modal__row-toolbar-right .btn,
  .import-guests-modal__row-toolbar .btn {
    min-height: 44px;
  }

  .import-guests-modal__spreadsheet {
    min-height: clamp(280px, 42dvh, 420px);
    max-height: min(48dvh, 520px);
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-gutter: stable;
  }

  .import-guests-modal__spreadsheet table {
    width: 624px;
  }

  .import-guests-modal__checkbox-col,
  .import-guests-modal__row-number-col {
    width: 52px;
  }

  .import-guests-modal__column-name {
    width: 160px;
  }

  .import-guests-modal__column-category {
    width: 144px;
  }

  .import-guests-modal__column-tableLabel {
    width: 120px;
  }

  .import-guests-modal__column-headcount {
    width: 96px;
  }

  .import-guests-modal__spreadsheet th {
    height: 44px;
  }

  .import-guests-modal__spreadsheet td {
    height: 52px;
  }

  .import-guests-modal__spreadsheet input {
    width: calc(100% - 8px);
    height: 44px;
    margin: 4px;
    padding-inline: var(--space-3);
    line-height: 44px;
  }

  .import-guests-modal__checkbox-cell {
    width: 52px;
  }

  .import-guests-modal__checkbox-cell input[type="checkbox"] {
    width: 44px;
    height: 44px;
    margin: 4px;
  }

  .import-guests-modal__add-cell button {
    min-height: 44px;
  }

  .import-guests-modal__footer {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: stretch;
    gap: var(--space-2);
    padding: var(--space-3);
    padding-bottom: max(var(--space-3), env(safe-area-inset-bottom));
  }

  .import-guests-modal__footer .btn {
    width: 100%;
    min-height: 44px;
    justify-content: center;
  }
}

@media (560px <= width <= 760px) {
  .import-guests-modal__body,
  .import-guests-modal__requirements,
  .import-guests-modal__sheets,
  .import-guests-modal__paste {
    padding: var(--space-4);
  }

  .import-guests-modal__field-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
```

- [x] **Step 4: 執行 CSS GREEN 與 aggregate gates**

Run:

```powershell
node scripts/check-mobile-import-guests.mjs
npm run check:phase4-designer-ux
npm run check:mobile-workspace
```

Expected: 三者 exit 0，且沒有因本任務修改其他 mobile snapshot/export contracts。

- [x] **Step 5: 記錄 checkpoint，不提交共享 production diff**

Run:

```powershell
git diff --check -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx src/components/ImportGuestsModal.css
git diff --stat -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx src/components/ImportGuestsModal.css
```

Expected: 無 whitespace error；修改範圍只包含 focused gate、初始焦點與 mobile presentation CSS。

---

### Task 3: Runtime viewport、品質守門與任務紀錄

**Files:**
- Modify: `Plan/wedding-seat-mobile-guest-import-presentation-20260714.md`
- Verify only: `src/components/ImportGuestsModal.jsx`
- Verify only: `src/components/ImportGuestsModal.css`
- Verify only: `scripts/check-mobile-import-guests.mjs`

**Interfaces:**
- Consumes: 完成後的 modal、既有 mobile workspace trigger、Visual Viewport 與 focus-return contract。
- Produces: viewport metrics、截圖、fresh command evidence 與 Plan `Review` 紀錄；不修改 product data。

- [x] **Step 1: 啟動隔離的本機 Vite server 並確認頁面 identity**

Run:

```powershell
$node = (Get-Command node -ErrorAction Stop).Source
Start-Process -FilePath $node `
  -ArgumentList @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4173', '--strictPort') `
  -WorkingDirectory 'D:\Wedding\排座位' `
  -WindowStyle Hidden `
  -RedirectStandardOutput 'D:\Wedding\排座位\.agents\qa_scratch\mobile-import-guests-vite.stdout.log' `
  -RedirectStandardError 'D:\Wedding\排座位\.agents\qa_scratch\mobile-import-guests-vite.stderr.log'
```

Open: `http://127.0.0.1:4173/wedding_seat/`

Expected: 頁面標題／主標識為 Wedding Seating Helper，沒有 framework error overlay；console 沒有新增 error/warn。

- [x] **Step 2: 驗證手機初始焦點與版面量測**

對 375×667、390×844、430×932、760×900 逐一開啟「座位圖 → 更多 → 匯入賓客」，並執行等價量測：

```js
const modal = document.querySelector('.import-guests-modal');
const body = document.querySelector('.import-guests-modal__body');
const footerButtons = [...document.querySelectorAll('.import-guests-modal__footer .btn')];
({
  activeLabel: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim(),
  bodyScrollTop: body?.scrollTop,
  keyboardOpen: document.documentElement.dataset.mobileKeyboardOpen === 'true',
  pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  sectionOrder: [...body.children].map(element => element.className),
  footerLabels: footerButtons.map(button => button.textContent.trim()),
  modalRect: modal?.getBoundingClientRect().toJSON(),
})
```

Expected:

- `activeLabel` 是 `關閉匯入賓客窗格`。
- `bodyScrollTop === 0`、`keyboardOpen === false`、`pageOverflow === 0`。
- section order 為 requirements、sheets、paste。
- footer labels 為 `取消`、`匯入全部表格資料`。

- [x] **Step 3: 驗證實際欄位焦點、觸控尺寸與內部捲動**

在 390×844 點第一列姓名欄後，驗證 active element 變成 `第 1 列姓名`；mock Visual Viewport 縮小時 focused cell 仍在 modal 可視區。量測 close、URL、Sheets actions、row toolbar、checkbox input、第一列 cell input 與 footer button 的 bounding rect：寬高契約中適用的最小尺寸不小於 44px；action gap 不小於 8px。水平捲動 spreadsheet 後，`documentElement` overflow 仍為 0。

- [x] **Step 4: 驗證 Escape／return focus 與桌機邊界**

- 390×844：Escape 關閉 modal，焦點回到實際觸發的「匯入賓客」按鈕。
- 760×900：仍使用手機 presentation。
- 761×900：退出 mobile presentation 並沿用既有 1020px 以下單欄樣式；1440×900 保持既有三欄。兩者皆無手機 footer grid／field-list override，頁面 overflow 0。
- 截圖保存到 `C:\Users\jerem\.codex\visualizations\2026\07\14\019f5fdb-c202-7ad0-a315-8d90715d3190\mobile-import-guests\mobile-import-{width}.png`。

- [x] **Step 5: 清理本機 server 並驗證 port 關閉**

Run:

```powershell
$listener = Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction Stop | Select-Object -First 1
$listenerPid = $listener.OwningProcess
$process = Get-CimInstance Win32_Process -Filter "ProcessId=$listenerPid"
if (-not $process.CommandLine.Contains('D:\Wedding\排座位\node_modules\vite')) {
  throw "Port 4173 owner is outside the target workspace: $($process.CommandLine)"
}
Stop-Process -Id $listenerPid
Start-Sleep -Milliseconds 300
if (Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue) {
  throw 'Port 4173 is still listening after cleanup.'
}
```

Expected: 只停止 command line 明確指向本 workspace Vite 的 listener，最後 port 4173 無 listener。

- [x] **Step 6: 執行 fresh completion gates**

Run:

```powershell
node scripts/check-mobile-import-guests.mjs
npm run check:phase4-designer-ux
npm run check:mobile-workspace
npm run lint
npm run build
git diff --check -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx src/components/ImportGuestsModal.css Plan/wedding-seat-mobile-guest-import-presentation-20260714.md
```

Expected: 所有命令 exit 0。若 aggregate gate 因不相關 concurrent diff 失敗，先比對本計畫記錄的 GREEN 基線與失敗檔案，不得刪除或實作不在本任務範圍的功能。

- [x] **Step 7: 更新任務 Review**

在 `Plan/wedding-seat-mobile-guest-import-presentation-20260714.md` 的 `Review` 記錄：

- focus/order RED 與 CSS RED 的實際錯誤。
- focused／aggregate／lint／build 最終輸出。
- 各 viewport 的 active element、scrollTop、keyboard flag、overflow、touch sizes。
- 三張截圖路徑與 761px 邊界結果。
- 真實 iPhone Safari 尚需實機 smoke 的限制。
- production source 未 stage/commit 的 dirty-worktree 邊界。

- [x] **Step 8: 最終 diff 與 staff-level 自我檢查**

Run:

```powershell
git diff -- scripts/check-mobile-import-guests.mjs src/components/ImportGuestsModal.jsx src/components/ImportGuestsModal.css Plan/wedding-seat-mobile-guest-import-presentation-20260714.md
git status --short
```

Expected: 不含 unrelated edits、資料流程變更、桌機重新設計或新相依套件；確認「呈現改善」沒有變成資訊架構變更。
