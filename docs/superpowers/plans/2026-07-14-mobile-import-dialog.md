# Mobile Import Dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 760px 以下，讓「更多 → 匯入」開啟 App 層級選擇視窗，再由「匯入完整快照」進入既有檔案選擇與還原流程，同時保護桌機與既有匯出行為。

**Architecture:** 抽出無業務狀態的 `MobileOptionsDialog`，集中 Visual Viewport、焦點、分組與共用樣式；`ExportOptionsDialog` 與新 `ImportOptionsDialog` 只組裝各自文案、穩定 ID 與 callback。`App` 擁有互斥的行動匯入／匯出視窗狀態，單一 `Toolbar` 依 760px／761px 邊界路由到 dialog 或既有 menu。

**Tech Stack:** React 19、JavaScript／JSX、Vanilla CSS design tokens、Node source-contract gates、Vite 8、in-app Browser。

## Global Constraints

- 760px 以下使用行動對話框；761px 以上保留既有 Toolbar 下拉選單。
- 保持單一 `Toolbar` 實例，不複製工作區或資料事件流。
- 不改變完整快照格式、`.json`／`.encrypted` accept、解密、解析、確認或 IndexedDB 契約。
- 保留 `btn-import-snapshot`、`btn-import-portable-snapshot`、`btn-export-*` 與既有 onboarding targets。
- 所有互動控制至少 44×44px，相鄰選項至少 8px，使用安全區且不得產生水平溢位。
- UI 文案使用繁體中文，不新增 npm 相依套件。
- 驗證 375px、390px、430px、760px、761px 與 1440px；真實 iPhone Safari 保留為最終 WebKit smoke boundary。
- 工作樹已有使用者擁有且與 `App.jsx`、`Toolbar.jsx`、守門腳本重疊的未提交變更。不得整檔 staging 或提交 production 變更，除非先證明 staged diff 只含本任務內容並取得使用者指示。

---

### Task 1: 共用行動選項視窗與匯出回歸保護

**Files:**
- Create: `src/components/MobileOptionsDialog.jsx`
- Create: `src/components/MobileOptionsDialog.css`
- Modify: `src/components/ExportOptionsDialog.jsx`
- Delete: `src/components/ExportOptionsDialog.css`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: `useDialogFocusScope({ containerRef, initialFocusRef, onClose })`；`groups: Array<{ id, label, options: Array<{ id, label, dataTour?, onSelect? }> }>`。
- Produces: `MobileOptionsDialog({ id, title, description, groups, onClose })`；既有 `ExportOptionsDialog` props 與所有 `btn-export-*` ID 不變。

- [ ] **Step 1: 先擴充共用視窗守門條件**

在 `scripts/check-mobile-workspace.mjs` 的 source reads 加入：

```js
const mobileOptionsDialogSource = read('src/components/MobileOptionsDialog.jsx');
const mobileOptionsDialogCss = read('src/components/MobileOptionsDialog.css');
const exportDialogSource = read('src/components/ExportOptionsDialog.jsx');
```

將 `mobileModalSources` 中的 `exportDialogSource` 改為 `mobileOptionsDialogSource`，並加入：

```js
assertIncludes(mobileOptionsDialogSource, [
  "import { useDialogFocusScope } from '../hooks/useDialogFocusScope'",
  'data-mobile-modal="true"',
  'role="dialog"',
  'aria-modal="true"',
  'useDialogFocusScope({ containerRef: dialogRef, initialFocusRef: firstOptionRef, onClose })',
  'onClose();',
  'option.onSelect?.();',
], 'MobileOptionsDialog must own modal geometry, focus scope, and close-before-action behavior');

assertIncludes(exportDialogSource, [
  "import MobileOptionsDialog from './MobileOptionsDialog'",
  'id="mobile-export-options-dialog"',
  '選擇匯出格式',
  '資料檔案',
  '列印',
  '桌次圖',
  'btn-export-json',
  'btn-export-csv',
  'btn-export-pdf',
  'btn-export-floor-pdf',
  'btn-export-floor-design-png',
  'btn-export-floor-design-svg',
  'btn-export-portable-snapshot',
  "dataTour: 'floor-design-png'",
  "dataTour: 'portable-snapshot-export'",
], 'ExportOptionsDialog must preserve every export and onboarding contract through the shared shell');

assertIncludes(mobileOptionsDialogCss, [
  'z-index: var(--z-modal)',
  'overflow-x: clip',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'gap: var(--space-2)',
  'min-width: 44px',
  'min-height: 44px',
  'max-height: 100%',
  '.mobile-options-dialog__option:only-child',
  'grid-column: 1 / -1',
  'var(--color-',
], 'Shared mobile option dialogs must preserve token-based touch and overflow contracts');
```

- [ ] **Step 2: 執行守門並確認正確 RED**

Run: `npm run check:mobile-workspace`

Expected: exit 1，訊息包含 `AssertionError: src/components/MobileOptionsDialog.jsx must exist`。若先出現語法或路徑拼字錯誤，修正測試直到它只因缺少新元件而失敗。

- [ ] **Step 3: 建立共用元件**

建立 `src/components/MobileOptionsDialog.jsx`：

```jsx
import { useRef } from 'react';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import './MobileOptionsDialog.css';

export default function MobileOptionsDialog({ id, title, description, groups, onClose }) {
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const firstOptionRef = useRef(null);
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  useDialogFocusScope({ containerRef: dialogRef, initialFocusRef: firstOptionRef, onClose });

  const handleBackdropClick = (event) => {
    if (event.target === backdropRef.current) onClose();
  };

  const handleOptionClick = (option) => {
    onClose();
    option.onSelect?.();
  };

  return (
    <div
      ref={backdropRef}
      className="mobile-options-dialog"
      role="presentation"
      data-mobile-modal="true"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="mobile-options-dialog__panel"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <header className="mobile-options-dialog__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            <p id={descriptionId}>{description}</p>
          </div>
          <button type="button" className="mobile-options-dialog__close" onClick={onClose}>
            關閉
          </button>
        </header>

        <div className="mobile-options-dialog__body">
          {groups.map((group, groupIndex) => (
            <section key={group.id} className="mobile-options-dialog__group" aria-labelledby={`${id}-group-${group.id}`}>
              <h3 id={`${id}-group-${group.id}`}>{group.label}</h3>
              <div className="mobile-options-dialog__options">
                {group.options.map((option, optionIndex) => (
                  <button
                    key={option.id}
                    ref={groupIndex === 0 && optionIndex === 0 ? firstOptionRef : undefined}
                    type="button"
                    className="mobile-options-dialog__option"
                    id={option.id}
                    data-tour={option.dataTour}
                    disabled={!option.onSelect}
                    onClick={() => handleOptionClick(option)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: 將既有 CSS 改為共用語意**

將 `ExportOptionsDialog.css` 的完整規則移到 `MobileOptionsDialog.css`，所有 `.mobile-export-dialog` 前綴改為 `.mobile-options-dialog`，再加入：

```css
.mobile-options-dialog__option:only-child {
  grid-column: 1 / -1;
}
```

移除 `src/components/ExportOptionsDialog.css`；其餘 token、safe-area、blur、44px、focus-visible、hover 與 reduced-motion 規則逐字保留。

- [ ] **Step 5: 將匯出元件縮為設定 wrapper**

`ExportOptionsDialog.jsx` 保留原 props，移除 focus／backdrop JSX，改為建立下列 groups 並回傳 `MobileOptionsDialog`：

```jsx
import MobileOptionsDialog from './MobileOptionsDialog';

export default function ExportOptionsDialog({
  onClose,
  onExportJSON,
  onExportCSV,
  onExportPDF,
  onExportFloorPDF,
  onExportFloorDesignPNG,
  onExportFloorDesignSVG,
  onExportPortableSnapshot,
}) {
  const groups = [
    {
      id: 'data',
      label: '資料檔案',
      options: [
        { id: 'btn-export-json', label: '匯出 JSON', onSelect: onExportJSON },
        { id: 'btn-export-csv', label: '匯出 Excel', onSelect: onExportCSV },
        {
          id: 'btn-export-portable-snapshot',
          label: '匯出完整快照',
          onSelect: onExportPortableSnapshot,
          dataTour: 'portable-snapshot-export',
        },
      ],
    },
    {
      id: 'print',
      label: '列印',
      options: [{ id: 'btn-export-pdf', label: '座位清單 PDF', onSelect: onExportPDF }],
    },
    {
      id: 'floor-plan',
      label: '桌次圖',
      options: [
        { id: 'btn-export-floor-pdf', label: '桌次圖 PDF', onSelect: onExportFloorPDF },
        {
          id: 'btn-export-floor-design-png',
          label: '桌次圖 PNG',
          onSelect: onExportFloorDesignPNG,
          dataTour: 'floor-design-png',
        },
        { id: 'btn-export-floor-design-svg', label: '桌次圖 SVG', onSelect: onExportFloorDesignSVG },
      ],
    },
  ];

  return (
    <MobileOptionsDialog
      id="mobile-export-options-dialog"
      title="選擇匯出格式"
      description="選擇要下載、列印或備份的檔案。"
      groups={groups}
      onClose={onClose}
    />
  );
}
```

- [ ] **Step 6: 執行守門取得第一個 GREEN checkpoint**

Run: `npm run check:mobile-workspace`

Expected: exit 0，輸出 `Mobile workspace smoke passed.`。若失敗，只修復共用視窗或匯出回歸，不開始匯入功能。

---

### Task 2: 行動匯入視窗與 breakpoint 路由

**Files:**
- Create: `src/components/ImportOptionsDialog.jsx`
- Modify: `src/App.jsx:27,230-244,659-742,849-882`
- Modify: `src/components/Toolbar.jsx:5-61,185-230`
- Test: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: `MobileOptionsDialog`；既有 `handleOpenSnapshotImport()`；Toolbar 的 `mobileWorkspace`。
- Produces: `ImportOptionsDialog({ onClose, onImportPortableSnapshot })`；Toolbar props `mobileImportDialogOpen` 與 `onOpenMobileImportDialog`；App state `mobileImportDialogOpen`。

- [ ] **Step 1: 新增匯入行為守門條件**

在 source reads 加入：

```js
const importDialogSource = read('src/components/ImportOptionsDialog.jsx');
```

新增 App、Toolbar 與 wrapper assertions：

```js
assertIncludes(appSource, [
  "import ImportOptionsDialog from './components/ImportOptionsDialog'",
  'const [mobileImportDialogOpen, setMobileImportDialogOpen] = useState(false)',
  '<ImportOptionsDialog',
  'onImportPortableSnapshot={handleOpenSnapshotImport}',
  'mobileImportDialogOpen={mobileImportDialogOpen}',
  'onOpenMobileImportDialog={openMobileImportDialog}',
  'setMobileImportDialogOpen(false)',
], 'App must own the mobile import chooser and preserve the existing snapshot file callback');

assert.equal(
  appSource.indexOf('<ImportOptionsDialog') < appSource.indexOf('<DndContext'),
  true,
  'The mobile import chooser must render at the App modal layer before the transformed DnD workspace'
);

assertIncludes(toolbarSource, [
  'mobileImportDialogOpen = false',
  'onOpenMobileImportDialog',
  'const handleImportToggle = () => {',
  'onOpenMobileImportDialog?.()',
  "aria-haspopup={mobileWorkspace ? 'dialog' : 'menu'}",
  "aria-controls={mobileWorkspace ? 'mobile-import-options-dialog' : 'toolbar-import-menu'}",
  'aria-expanded={mobileWorkspace ? mobileImportDialogOpen : importOpen}',
  '{!mobileWorkspace && importOpen ? (',
  'id="toolbar-import-menu"',
], 'Toolbar must open a dialog on mobile and preserve the snapshot menu above 760px');

assertIncludes(importDialogSource, [
  "import MobileOptionsDialog from './MobileOptionsDialog'",
  'id="mobile-import-options-dialog"',
  '選擇匯入方式',
  '支援 JSON 與加密快照',
  '活動備份',
  'btn-import-portable-snapshot',
  '匯入完整快照',
  'onSelect: onImportPortableSnapshot',
], 'ImportOptionsDialog must explain and route the existing restore-grade snapshot import');
```

- [ ] **Step 2: 執行守門並確認第二個 RED**

Run: `npm run check:mobile-workspace`

Expected: exit 1，訊息包含 `AssertionError: src/components/ImportOptionsDialog.jsx must exist`。

- [ ] **Step 3: 建立匯入 wrapper**

建立 `src/components/ImportOptionsDialog.jsx`：

```jsx
import MobileOptionsDialog from './MobileOptionsDialog';

export default function ImportOptionsDialog({ onClose, onImportPortableSnapshot }) {
  const groups = [
    {
      id: 'backup',
      label: '活動備份',
      options: [
        {
          id: 'btn-import-portable-snapshot',
          label: '匯入完整快照',
          onSelect: onImportPortableSnapshot,
        },
      ],
    },
  ];

  return (
    <MobileOptionsDialog
      id="mobile-import-options-dialog"
      title="選擇匯入方式"
      description="從完整快照還原排座資料，支援 JSON 與加密快照。選擇檔案後，系統會再確認要建立新活動或覆蓋目前活動。"
      groups={groups}
      onClose={onClose}
    />
  );
}
```

- [ ] **Step 4: 由 App 擁有互斥視窗狀態**

在 `App.jsx` import `ImportOptionsDialog`。於 `mobileExportDialogOpen` 旁新增：

```jsx
const [mobileImportDialogOpen, setMobileImportDialogOpen] = useState(false);
const closeMobileWorkspace = useCallback(() => {
  setMobilePanel('canvas');
  setMobileImportDialogOpen(false);
  setMobileExportDialogOpen(false);
}, []);
const openMobileImportDialog = useCallback(() => {
  setMobileExportDialogOpen(false);
  setMobileImportDialogOpen(true);
}, []);
const openMobileExportDialog = useCallback(() => {
  setMobileImportDialogOpen(false);
  setMobileExportDialogOpen(true);
}, []);
```

在 `<ExportOptionsDialog>` 之前加入：

```jsx
{isMobileWorkspace && mobileImportDialogOpen && (
  <ImportOptionsDialog
    onClose={() => setMobileImportDialogOpen(false)}
    onImportPortableSnapshot={handleOpenSnapshotImport}
  />
)}
```

將 Toolbar props 改為：

```jsx
mobileWorkspace={isMobileWorkspace}
mobileImportDialogOpen={mobileImportDialogOpen}
mobileExportDialogOpen={mobileExportDialogOpen}
onOpenMobileImportDialog={openMobileImportDialog}
onOpenMobileExportDialog={openMobileExportDialog}
```

- [ ] **Step 5: 讓單一 Toolbar 在 breakpoint 兩側路由不同表面**

在 `Toolbar.jsx` props 加入：

```jsx
mobileImportDialogOpen = false,
onOpenMobileImportDialog,
```

新增：

```jsx
const handleImportToggle = () => {
  setExportOpen(false);
  setObjectOpen(false);
  if (mobileWorkspace) {
    setImportOpen(false);
    onOpenMobileImportDialog?.();
    return;
  }
  setImportOpen(value => !value);
};
```

將 `btn-import-snapshot` 改為：

```jsx
<button
  className="btn btn-secondary toolbar__btn"
  onClick={handleImportToggle}
  id="btn-import-snapshot"
  aria-haspopup={mobileWorkspace ? 'dialog' : 'menu'}
  aria-controls={mobileWorkspace ? 'mobile-import-options-dialog' : 'toolbar-import-menu'}
  aria-expanded={mobileWorkspace ? mobileImportDialogOpen : importOpen}
>
  匯入
</button>
{!mobileWorkspace && importOpen ? (
  <div className="toolbar__export-menu" role="menu" id="toolbar-import-menu">
    <ExportItem id="btn-import-portable-snapshot" onClick={() => handleImportClick(onImportPortableSnapshot)}>
      匯入完整快照
    </ExportItem>
  </div>
) : null}
```

- [ ] **Step 6: 執行第二個 GREEN checkpoint 與匯入契約 gates**

Run:

```powershell
npm run check:mobile-workspace
npm run check:portable-snapshot
npm run check:phase4-activity-backup
```

Expected: 三個命令皆 exit 0；第一個輸出 `Mobile workspace smoke passed.`。

---

### Task 3: 響應式互動與完成驗證

**Files:**
- Modify: `Plan/wedding-seat-mobile-import-dialog-20260714.md`
- Verify: `src/components/MobileOptionsDialog.jsx`
- Verify: `src/components/ImportOptionsDialog.jsx`
- Verify: `src/components/ExportOptionsDialog.jsx`
- Verify: `src/App.jsx`
- Verify: `src/components/Toolbar.jsx`
- Verify: `scripts/check-mobile-workspace.mjs`

**Interfaces:**
- Consumes: 完成後的 App 與 Browser runtime。
- Produces: 可重跑的命令證據、viewport／焦點／選檔證據、Review 結論與剩餘風險。

- [ ] **Step 1: 使用正確 workspace 啟動專用 Vite server**

先檢查預定 port owner；若已有 listener，確認 command line 與 `D:\Wedding\排座位` 相符後才重用或停止。建議使用未占用的 `127.0.0.1:5182`：

```powershell
npm run dev -- --host 127.0.0.1 --port 5182
```

Target flow: `座位圖 → 更多 → 匯入 → 選擇匯入方式 → 匯入完整快照 → 系統選檔／取消`。

- [ ] **Step 2: 依 Browser skill 驗證手機行為**

在 375×812、390×844、430×932、760×900 驗證：

- `btn-import-snapshot` 為 `aria-haspopup="dialog"` 且控制 `mobile-import-options-dialog`。
- 對話框位於 App overlay，初始焦點是 `btn-import-portable-snapshot`。
- option 實測高度與寬度至少 44px、document 水平 overflow 為 0。
- Escape、關閉按鈕與 backdrop 只關閉匯入視窗；更多工具仍開啟且焦點回到 `btn-import-snapshot`。
- 使用 Browser／Playwright file chooser event 證明點擊唯一選項觸發 accept `application/json,.json,.encrypted` 的 input；取消後 App state、活動數與賓客數不變。
- page URL／title 正確、DOM 非空、無 Vite overlay、console error／warn 為 0，並保存一張 390px 對話框截圖到 workspace 外的 visualization 目錄。

- [ ] **Step 3: 驗證 breakpoint 與桌機回歸**

在 761×900 驗證：`aria-haspopup="menu"`、`toolbar-import-menu`、一個 `role="menuitem"`、沒有 mobile import dialog。

在 1440×900 驗證：既有匯入下拉可見且 `elementFromPoint` 命中 menuitem；既有匯出下拉仍有七個選項。記錄 761–1180px 既有 Toolbar overflow 風險，不把它混入本次修正。

- [ ] **Step 4: 執行 Reviewer source checklist**

逐項確認：

- 只有一個 Toolbar；760／761 邊界互斥。
- Import／Export dialog 共用 focus 與 CSS，不共用業務 callback。
- 先關閉 dialog 再同步呼叫原 callback，沒有 effect 驅動操作。
- `btn-import-portable-snapshot` 只會在當前 viewport 表面出現一次。
- 隱藏 file input 的 accept、onChange 與 `handleSnapshotFileChange` 未改。
- 沒有資料 schema、IndexedDB、網路或新相依套件變更。

- [ ] **Step 5: 執行全套完成驗證**

Run:

```powershell
npm run check:mobile-workspace
npm run check:portable-snapshot
npm run check:phase4-activity-backup
npm run check:phase4-designer-ux
npm run lint
npm run build
git diff --check -- src/App.jsx src/components/Toolbar.jsx src/components/MobileOptionsDialog.jsx src/components/MobileOptionsDialog.css src/components/ExportOptionsDialog.jsx src/components/ImportOptionsDialog.jsx scripts/check-mobile-workspace.mjs Plan/wedding-seat-mobile-import-dialog-20260714.md
```

Expected: 所有命令 exit 0；Vite 可保留既有大於 500kB chunk warning，但不得有 build error。

- [ ] **Step 6: 完成任務 Review 並安全清理測試 server**

在 `Plan/wedding-seat-mobile-import-dialog-20260714.md` 填入：RED／GREEN、命令結果、viewport measurements、焦點／file chooser 證據、Reviewer severity 與真實 iPhone Safari 邊界。停止 server 前再次驗證 listener command line 屬於本 workspace，只移除本次建立的暫存檔。

不要 staging 或 commit production files；先以 `git status --short` 與 task-only diff 向使用者交付，保留工作樹內其他變更。
