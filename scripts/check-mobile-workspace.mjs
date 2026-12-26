import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readAppSources, readFloorPlanSources } from './lib/read-module-sources.mjs';

const projectRoot = process.cwd();

function file(path) {
  return resolve(projectRoot, path);
}

function read(path) {
  assert.equal(existsSync(file(path)), true, `${path} must exist`);
  return readFileSync(file(path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

function assertCssRuleIncludes(source, selector, fragments, message) {
  const rules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const matches = rules.some(([, prelude, body]) => (
    prelude.split(',').some(candidate => candidate.trim() === selector)
      && fragments.every(fragment => body.includes(fragment))
  ));
  assert.equal(matches, true, message);
}

const mobileSource = read('src/components/MobileWorkspace.jsx');
const mobileCss = read('src/components/MobileWorkspace.css');
const mobileModeSource = read('src/hooks/useMobileWorkspaceMode.js');
const mobileViewportHookSource = read('src/hooks/useMobileVisualViewport.js');
const dialogFocusScopeSource = read('src/hooks/useDialogFocusScope.js');
const mobileViewportUtilsSource = read('src/utils/mobileViewport.js');
const mobileWorkspaceUtilsSource = read('src/utils/mobileWorkspace.js');
const inspectorSource = read('src/components/MobileObjectInspector.jsx');
const inspectorCss = read('src/components/MobileObjectInspector.css');
const inspectorUtilsSource = read('src/utils/mobileInspector.js');
const floorPlanSource = readFloorPlanSources(projectRoot);
const floorPlanCss = read('src/components/FloorPlan.css');
const mobileVenueLabelPopoverSource = read('src/components/MobileVenueLabelPopover.jsx');
const mobileVenueLabelPopoverCss = read('src/components/MobileVenueLabelPopover.css');
const anchoredPopoverUtilsSource = read('src/utils/anchoredPopover.js');
const tableZoneSource = read('src/components/TableZone.jsx');
const tableZoneCss = read('src/components/TableZone.css');
const floorTouchSource = read('src/utils/floorPlanTouch.js');
const touchGestureSource = read('src/hooks/useFloorPlanTouchGestures.js');
const viewportSource = read('src/hooks/useFloorPlanViewport.js');
const tableDragSource = read('src/hooks/useFloorPlanTableDrag.js');
const guestDndSource = read('src/hooks/useGuestDragAndDrop.js');
const guestKeyboardSource = read('src/utils/guestKeyboardCoordinates.js');
const guestCollisionSource = read('src/utils/guestCollisionDetection.js');
const guestCardSource = read('src/components/GuestCard.jsx');
const guestCardCss = read('src/components/GuestCard.css');
const unassignedPoolSource = read('src/components/UnassignedPool.jsx');
const appSource = readAppSources(projectRoot);
const appCss = read('src/App.css');
const toolbarSource = read('src/components/Toolbar.jsx');
const mobileOptionsDialogSource = read('src/components/MobileOptionsDialog.jsx');
const mobileOptionsDialogCss = read('src/components/MobileOptionsDialog.css');
const exportDialogSource = read('src/components/ExportOptionsDialog.jsx');
const importDialogSource = read('src/components/ImportOptionsDialog.jsx');
const appShellSource = read('src/components/AppShell.jsx');
const appShellCss = read('src/components/AppShell.css');
const indexSource = read('index.html');
const mainSource = read('src/main.jsx');
const manifest = JSON.parse(read('public/site.webmanifest'));
const mobileModalSources = [
  read('src/components/AddGuestModal.jsx'),
  read('src/components/AutoSeatRulesModal.jsx'),
  read('src/components/CanvasSettingsModal.jsx'),
  mobileOptionsDialogSource,
  read('src/components/FloorDesignExportModal.jsx'),
  read('src/components/ImportGuestsModal.jsx'),
];

assertIncludes(mobileSource, [
  'useLayoutEffect',
  '畫布',
  '賓客',
  '物件',
  '更多',
  'aria-label="手機座位圖導覽"',
  'aria-current={isActive ? \'page\' : undefined}',
  "onPanelChange(isActive && item.id !== 'canvas' ? 'canvas' : item.id)",
  "event.key === 'Escape'",
  "onPanelChange('canvas')",
  'data-mobile-sheet-close',
  'event.defaultPrevented',
  'hasOpenModalAbovePanel',
], 'Mobile workspace must expose four accessible navigation destinations and close its non-modal panels');

assert.equal(mobileSource.includes("event.key !== 'Tab'"), false, 'Bottom-navigation panels must not claim modal semantics with a focus trap');

assertIncludes(mobileWorkspaceUtilsSource, [
  'export function hasOpenModalAbovePanel',
  '[role="dialog"][aria-modal="true"]',
  'document.querySelectorAll',
], 'Nested modal detection must live outside the Fast Refresh component module');

assertIncludes(mobileModeSource, [
  'export function useMobileWorkspaceMode',
  "window.matchMedia('(width <= 760px)')",
  "mediaQuery.addEventListener('change', handleChange)",
  "mediaQuery.removeEventListener('change', handleChange)",
  'onExitMobile',
  'if (!event.matches) onExitMobile?.()',
], 'Mobile breakpoint state must live in a dedicated, cleaned-up hook module');

assertIncludes(mobileViewportHookSource, [
  'export function useMobileVisualViewport',
  'window.visualViewport',
  "visualViewport?.addEventListener('resize', scheduleSync)",
  "visualViewport?.addEventListener('scroll', scheduleSync)",
  "visualViewport?.removeEventListener('resize', scheduleSync)",
  "visualViewport?.removeEventListener('scroll', scheduleSync)",
  "window.addEventListener('orientationchange', scheduleSync)",
  "window.removeEventListener('orientationchange', scheduleSync)",
  "document.addEventListener('focusin', handleFocusIn)",
  "document.removeEventListener('focusin', handleFocusIn)",
  '--mobile-visual-viewport-height',
  '--mobile-visual-viewport-width',
  '--mobile-visual-viewport-offset-top',
  '--mobile-visual-viewport-offset-left',
  '--mobile-keyboard-inset',
  'data-mobile-sheet',
  'data-mobile-modal',
  "scrollIntoView({ block: 'nearest' })",
  'cancelAnimationFrame',
], 'Safari viewport hook must track the visual viewport, keyboard, focused fields, and clean up every resource');

assertIncludes(dialogFocusScopeSource, [
  'export function useDialogFocusScope',
  '[role="dialog"][aria-modal="true"]',
  'previousActiveElement',
  'requestAnimationFrame',
  "event.key === 'Escape'",
  "event.key !== 'Tab'",
  'querySelectorAll',
  'document.addEventListener',
  'document.removeEventListener',
  'preventScroll: true',
  'isTopmostDialogScope',
], 'Top-level modals must share one cleaned-up focus, Escape, and return-focus contract');

const { isTopmostDialogScope } = await import(pathToFileURL(file('src/hooks/useDialogFocusScope.js')).href);
const originalDocument = globalThis.document;
const originalHTMLElement = globalThis.HTMLElement;
class FakeDialogElement {
  hasAttribute() { return false; }
  getAttribute() { return null; }
}
const parentDialog = new FakeDialogElement();
const childDialog = new FakeDialogElement();
try {
  globalThis.HTMLElement = FakeDialogElement;
  globalThis.document = {
    querySelectorAll(selector) {
      assert.equal(selector, '[role="dialog"][aria-modal="true"]');
      return [parentDialog, childDialog];
    },
  };
  assert.equal(
    isTopmostDialogScope(parentDialog),
    false,
    'A shared focus scope must yield Tab and Escape to any nested aria-modal dialog'
  );
  assert.equal(isTopmostDialogScope(childDialog), true, 'The actual topmost aria-modal dialog owns the focus scope');
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalHTMLElement === undefined) delete globalThis.HTMLElement;
  else globalThis.HTMLElement = originalHTMLElement;
}

for (const source of mobileModalSources) {
  assert.equal(source.includes('data-mobile-modal="true"'), true, 'Every form modal must opt into VisualViewport positioning');
}

for (const source of mobileModalSources) {
  assert.equal(source.includes('useDialogFocusScope'), true, 'Every form modal must use the shared focus scope');
}

assertIncludes(mobileViewportUtilsSource, [
  'export const MOBILE_KEYBOARD_THRESHOLD',
  'export function getMobileViewportMetrics',
  'keyboardInset',
  'keyboardOpen',
], 'Visual viewport geometry must be isolated in a directly testable pure module');

assertIncludes(`${mobileCss}\n${appCss}\n${appShellCss}`, [
  '@media (width <= 760px)',
  'min-height: 44px',
  'min-width: 44px',
  'env(safe-area-inset-bottom)',
  'env(safe-area-inset-top)',
  'env(safe-area-inset-right)',
  'env(safe-area-inset-left)',
  '100dvh',
  'gap: var(--space-2)',
  "html[data-mobile-keyboard-open='true']",
  'visibility: hidden',
  '-webkit-backdrop-filter',
], 'Mobile workspace must define touch-sized, safe-area-aware mobile layout rules');

assertIncludes(appShellSource, [
  'data-active-tab={activeTab}',
  'useMobileVisualViewport()',
], 'AppShell must expose the active tab so the seating editor can own one viewport without changing other pages');

assertIncludes(appShellCss, [
  '@media (width <= 760px)',
  ".app-shell[data-active-tab='seating'] .app-shell__main",
  ".app-shell[data-active-tab='seating'] .app-shell__content",
  ".app-shell[data-active-tab='seating'] .app-shell__legal-footer",
  'overflow: hidden',
  'height: 100%',
  'env(safe-area-inset-top)',
  'env(safe-area-inset-right)',
  'env(safe-area-inset-left)',
], 'Mobile seating AppShell must constrain canvas and bottom navigation to one dynamic viewport');

assertIncludes(appSource, [
  "from './components/MobileWorkspace'",
  "const [mobilePanel, setMobilePanel] = useState('canvas')",
  "useMobileWorkspaceMode({ onExitMobile: closeMobileWorkspace })",
  'const closeMobileWorkspace = useCallback',
  'const handlePlannerTabChange = useCallback',
  '<MobileWorkspace',
  "activePanel={isMobileWorkspace ? mobilePanel : 'canvas'}",
  'onPanelChange={setMobilePanel}',
  "role={isMobileWorkspace && mobilePanel === 'more' ? 'region' : undefined}",
  "role={isMobileWorkspace && mobilePanel === 'guests' ? 'region' : undefined}",
  "role={isMobileWorkspace && mobilePanel === 'objects' ? 'region' : undefined}",
  'seating-workspace__mobile-sheet--active',
  'inert={isMobileWorkspace',
  'const handleGuestDragStart = useCallback',
  'if (isMobileWorkspace) closeMobileWorkspace()',
  'onDragStart={handleGuestDragStart}',
  'data-mobile-sheet="true"',
], 'App must wire one mobile panel controller around existing seating surfaces');

assert.equal(appSource.includes("aria-modal={isMobileWorkspace && mobilePanel"), false, 'Mobile navigation panels must use non-modal region semantics');

assert.equal(
  /useEffect\(\(\) => \{\s*if \(activeTab !== 'seating'\) setMobilePanel/.test(appSource),
  false,
  'Tab changes must close the mobile panel at the event boundary, not from a synchronous state-setting effect'
);

assert.equal(
  mobileSource.includes("inert={activePanel !== 'canvas'"),
  false,
  'Bottom navigation must stay clickable so tapping the active item can close its sheet'
);

assert.equal((appSource.match(/<Toolbar\b/g) ?? []).length, 1, 'App must render exactly one Toolbar');
assert.equal((appSource.match(/<UnassignedPool\b/g) ?? []).length, 1, 'App must render exactly one UnassignedPool');
assert.equal((appSource.match(/<FloorPlan\b/g) ?? []).length, 1, 'App must render exactly one FloorPlan');

const appJsxSource = read('src/App.jsx');
const appModalsSource = read('src/components/AppModals.jsx');
assertIncludes(appSource, [
  "import ExportOptionsDialog from './ExportOptionsDialog'",
  'const [mobileExportDialogOpen, setMobileExportDialogOpen] = useState(false)',
  'const openMobileExportDialog = useCallback(() => {',
  '<ExportOptionsDialog',
  'mobileExportDialogOpen={mobileExportDialogOpen}',
  'onOpenMobileExportDialog={openMobileExportDialog}',
  'onCloseMobileExportDialog={() => setMobileExportDialogOpen(false)}',
  'onClose={onCloseMobileExportDialog}',
], 'App must own the mobile export chooser outside the transformed tool sheet and route the single Toolbar trigger to it');

assert.equal(
  appModalsSource.includes('<ExportOptionsDialog') && !appJsxSource.slice(appJsxSource.indexOf('<DndContext')).includes('<ExportOptionsDialog'),
  true,
  'The mobile export chooser must render at the App modal layer outside the transformed DnD workspace'
);

assertIncludes(appSource, [
  "import ImportOptionsDialog from './ImportOptionsDialog'",
  'const [mobileImportDialogOpen, setMobileImportDialogOpen] = useState(false)',
  'const openMobileImportDialog = useCallback(() => {',
  '<ImportOptionsDialog',
  'onImportPortableSnapshot={backupFlow.handleOpenSnapshotImport}',
  'mobileImportDialogOpen={mobileImportDialogOpen}',
  'onOpenMobileImportDialog={openMobileImportDialog}',
  'setMobileImportDialogOpen(false)',
], 'App must own the mobile import chooser and preserve the existing snapshot file callback');

assert.equal(
  appModalsSource.includes('<ImportOptionsDialog') && !appJsxSource.slice(appJsxSource.indexOf('<DndContext')).includes('<ImportOptionsDialog'),
  true,
  'The mobile import chooser must render at the App modal layer outside the transformed DnD workspace'
);

assertIncludes(toolbarSource, [
  'mobileWorkspace = false',
  'mobileExportDialogOpen = false',
  'onOpenMobileExportDialog',
  "if (mobileWorkspace) {",
  'onOpenMobileExportDialog?.()',
  "aria-haspopup={mobileWorkspace ? 'dialog' : 'menu'}",
  "aria-controls={mobileWorkspace ? 'mobile-export-options-dialog' : 'toolbar-export-menu'}",
  'aria-expanded={mobileWorkspace ? mobileExportDialogOpen : exportOpen}',
  '{!mobileWorkspace && exportOpen ? (',
  'id="toolbar-export-menu"',
], 'Toolbar must open a dialog on mobile and preserve its existing dropdown above 760px');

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

assertIncludes(appSource, [
  "key={isMobileWorkspace ? 'mobile-toolbar' : 'desktop-toolbar'}",
], 'Changing workspace modes must remount Toolbar so hidden desktop menu state cannot reappear later');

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
  'dataTour: \'floor-design-png\'',
  'dataTour: \'portable-snapshot-export\'',
], 'ExportOptionsDialog must preserve every export and onboarding contract through the shared shell');

assertIncludes(importDialogSource, [
  "import MobileOptionsDialog from './MobileOptionsDialog'",
  'id="mobile-import-options-dialog"',
  '選擇匯入方式',
  '支援 JSON 與加密快照',
  '活動備份',
  'btn-import-portable-snapshot',
  '匯入備份',
  'onSelect: onImportPortableSnapshot',
], 'ImportOptionsDialog must explain and route the existing restore-grade snapshot import');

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

assertIncludes(`${appCss}\n${mobileCss}`, [
  '.seating-workspace__mobile-sheet--active',
  '.seating-workspace .app-sidebar.seating-workspace__mobile-sheet--active',
  '.seating-workspace__mobile-sheet-header',
  'position: sticky',
  '--mobile-keyboard-inset',
  '--mobile-visual-viewport-height',
  '--mobile-visual-viewport-width',
  '--mobile-visual-viewport-offset-top',
  '--mobile-visual-viewport-offset-left',
  '[data-mobile-modal="true"]',
  'font-size: 16px',
  '.seating-workspace__toolbar-surface .toolbar button',
  '.seating-workspace__toolbar-surface .toolbar input',
  '.seating-workspace__toolbar-surface .toolbar select',
], 'App mobile CSS must turn the existing surfaces into sheets and avoid iOS input zoom');

assertIncludes(appShellCss, [
  'max(var(--space-6), env(safe-area-inset-right))',
  'max(var(--space-6), env(safe-area-inset-left))',
], 'Desktop-width iPhone landscape shells must still honor horizontal safe areas');

assertIncludes(appShellCss, [
  '@media (760px < width <= 1024px) and (height <= 500px)',
  ".app-shell[data-active-tab='seating'] .app-shell__main",
  ".app-shell[data-active-tab='seating'] .app-shell__legal-footer",
], 'Short landscape seating shells must reuse only the constrained-height contract without changing desktop header safe spacing or the 760px mode boundary');

assertIncludes(appCss, [
  '@media (760px < width <= 1024px) and (height <= 500px)',
  '.seating-workspace__statusbar',
  '.seating-workspace__layout',
  'flex-direction: row',
  'width: clamp(190px, 26vw, 220px)',
], 'Desktop-mode iPhone landscape must keep the sidebar beside a visible seating canvas');

assertCssRuleIncludes(
  appCss,
  '.seating-workspace__objects-surface',
  ['display: none'],
  'The mobile-only object inspector surface must not consume desktop seating-canvas height'
);

assertCssRuleIncludes(
  appCss,
  '.seating-workspace',
  ['overflow: clip'],
  'Mobile workspace must use overflow clip so focusing an opening sheet cannot programmatically scroll the canvas shell'
);

assertIncludes(indexSource, [
  '<html lang="zh-Hant">',
  'width=device-width, initial-scale=1.0, viewport-fit=cover',
  'name="theme-color"',
  'name="apple-mobile-web-app-capable" content="yes"',
  'name="apple-mobile-web-app-status-bar-style"',
  'name="apple-mobile-web-app-title"',
  'rel="apple-touch-icon"',
  'rel="manifest"',
  '%BASE_URL%site.webmanifest',
], 'Viewport and standalone metadata must support iPhone safe areas and Add to Home Screen');

assert.equal(manifest.lang, 'zh-Hant');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.equal(Array.isArray(manifest.icons) && manifest.icons.length > 0, true, 'manifest must expose a branded app icon');
assert.equal(existsSync(file('public/icons/icon-192.png')), true, 'standalone 192px app icon must exist');
assert.equal(existsSync(file('public/icons/icon-512.png')), true, 'standalone 512px app icon must exist');
assert.equal(existsSync(file('public/icons/apple-touch-icon.png')), true, 'apple touch icon must exist');
assert.equal(existsSync(file('public/app-icon.png')), false, 'unused legacy public/app-icon.png must stay removed');
assert.equal(`${appSource}\n${mainSource}`.includes('serviceWorker'), false, 'serviceWorker access must stay strictly isolated in src/hooks/useServiceWorkerUpdate.js');
const swHookSource = read('src/hooks/useServiceWorkerUpdate.js');
assertIncludes(swHookSource, [
  'import.meta.env.PROD',
  "'serviceWorker' in navigator",
  'SKIP_WAITING',
], 'Service worker registration must be production-only with explicit user-confirmed update activation');

const viewportMath = await import(pathToFileURL(file('src/utils/mobileViewport.js')).href);
assert.deepEqual(viewportMath.getMobileViewportMetrics({
  layoutHeight: 844,
  viewportHeight: 844,
  viewportOffsetTop: 0,
  viewportOffsetLeft: 0,
}), {
  height: 844,
  offsetTop: 0,
  offsetLeft: 0,
  keyboardInset: 0,
  keyboardOpen: false,
});
assert.deepEqual(viewportMath.getMobileViewportMetrics({
  layoutHeight: 844,
  viewportHeight: 480,
  viewportOffsetTop: 4,
  viewportOffsetLeft: 0,
}), {
  height: 480,
  offsetTop: 4,
  offsetLeft: 0,
  keyboardInset: 360,
  keyboardOpen: true,
});
assert.equal(viewportMath.getMobileViewportMetrics({
  layoutHeight: 844,
  viewportHeight: 420,
  viewportOffsetTop: 80,
  viewportScale: 2,
}).keyboardOpen, false, 'Pinch zoom must not be mistaken for the software keyboard');

assertIncludes(floorPlanSource, [
  '<strong>圖層順序</strong>',
  "onReorderCanvasLayer(item.ref, 'top')",
  "onReorderCanvasLayer(item.ref, 'up')",
  "onReorderCanvasLayer(item.ref, 'down')",
  "onReorderCanvasLayer(item.ref, 'bottom')",
], 'Mobile layer order must expose its heading and all four existing actions');

assert.equal(
  floorPlanSource.includes('<strong>圖層</strong>'),
  false,
  'The layer panel heading must use the complete 圖層順序 label'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-item',
  ['grid-template-columns: 26px minmax(0, 1fr) auto', 'gap: 2px'],
  'Mobile layer rows must keep the label and all actions on one row'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-actions',
  ['grid-column: auto', 'grid-template-columns: repeat(4, 44px)', 'gap: var(--space-2)'],
  'Mobile layer actions must remain in-row with four touch targets and 8px gaps'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-list',
  ['align-content: start', 'grid-auto-rows: max-content'],
  'Mobile layer lists must preserve content-sized rows and scroll instead of compressing touch targets'
);

assertIncludes(floorPlanSource, [
  'mobileWorkspace = false',
  'mobileControlsOpen',
  'floor-plan__controls-toggle',
  'aria-expanded={mobileControlsOpen}',
  'floor-plan__advanced-controls',
  'canUseMobileSeatEditing',
  'seatInteractionDisabled',
  'onSelectionChange = () => {}',
  'tables.filter(table => selectedTableIds.has(table.id))',
  'venueElements.filter(element => selectedVenueElementIds.has(element.id))',
  'onSelectionChange({',
  "'--floor-plan-touch-target'",
  '44 / zoom',
  "'--floor-plan-handle-offset'",
  '22 / zoom',
], 'FloorPlan must publish its existing selection without moving selection ownership');

for (const removedNoticeFragment of [
  'floor-plan__edit-zoom-notice',
  'mobileOverviewNoticeMode',
  'mobileOverviewNoticeRef',
  'mobileOverviewNoticeExpanded',
  '目前為全景選取模式',
  '收合全景模式提示',
]) {
  assert.equal(
    floorPlanSource.includes(removedNoticeFragment),
    false,
    `FloorPlan must not retain removed overview notice code: ${removedNoticeFragment}`
  );
}
assert.equal(
  floorPlanCss.includes('.floor-plan__edit-zoom-notice'),
  false,
  'FloorPlan CSS must not retain removed overview notice styles'
);
assert.equal(
  floorTouchSource.includes('resolveMobileOverviewNoticeMode'),
  false,
  'Touch utilities must not retain the removed overview notice state resolver'
);

assertIncludes(tableZoneSource, [
  'seatInteractionDisabled = false',
  'interactionDisabled={seatInteractionDisabled}',
  'MOBILE_FLOOR_PLAN_EDIT_ZOOM',
  'Math.round(MOBILE_FLOOR_PLAN_EDIT_ZOOM * 100)',
  'lastPointerTypeRef',
  'event.pointerType',
  "lastPointerTypeRef.current === 'touch'",
  'event.currentTarget.focus({ preventScroll: true })',
  'data-seat-action="move-out"',
], 'Touching an occupied seat must reveal explicit actions instead of immediately moving the guest out');

assert.equal(
  tableZoneSource.includes('請先放大至 85% 編輯座位'),
  false,
  'Disabled seat guidance must not retain the superseded 85% threshold'
);

assertIncludes(tableZoneCss, [
  '@media (width <= 760px) and (hover: none)',
  'var(--floor-plan-touch-target',
  '.table-zone__seat:focus-within .table-zone__seat-actions',
  '.table-zone__settings',
  'display: none',
  'var(--floor-plan-input-font-size',
], 'Mobile occupied-seat actions must be focus-driven and retain screen-space touch targets');

assertIncludes(appSource, [
  "import MobileObjectInspector from './components/MobileObjectInspector'",
  'const [mobileSelection, setMobileSelection] = useState',
  'onSelectionChange={setMobileSelection}',
  '<MobileObjectInspector',
  'selection={mobileSelection}',
  'handleRemoveVenueElementRequest',
  'buildVenueDeleteConfirmConfig',
  'onRemoveVenueElement={eventActions.handleRemoveVenueElementRequest}',
], 'App must connect FloorPlan selection to the mobile inspector and confirm venue deletion');

assertIncludes(inspectorSource, [
  'TABLE_TYPES',
  'MIN_TABLE_CAPACITY',
  'MAX_TABLE_CAPACITY',
  'normalizeTableRotation',
  'normalizeVenueLabelFontSize',
  'normalizeCanvasLayerOrder',
  'makeCanvasLayerRef',
  '請先在畫布選取桌次或場地物件',
  '桌次名稱',
  'X 座標',
  'Y 座標',
  '桌型',
  '座位數',
  '旋轉角度',
  '物件名稱',
  '寬度',
  '高度',
  '文字大小',
  'inputMode="numeric"',
  'const [draft, setDraft] = useState(value)',
  'value={draft}',
  'disabled={tablesLocked}',
  'disabled={element.locked}',
  'clampInspectorNumber',
  'onRenameTable(',
  'onUpdateTablePosition(',
  'onUpdateTableSettings(',
  'onDuplicateVenueElement(',
  'onRemoveVenueElement(',
  "onReorderCanvasLayer(layerRef, 'top')",
  "onReorderCanvasLayer(layerRef, 'up')",
  "onReorderCanvasLayer(layerRef, 'down')",
  "onReorderCanvasLayer(layerRef, 'bottom')",
  '最上層',
  '最下層',
], 'Mobile inspector must expose labeled table/venue fields and touch-safe layer actions through existing callbacks');

assert.equal(inspectorSource.includes('defaultValue='), false, 'Inspector text fields must remain controlled');

assertIncludes(inspectorUtilsSource, [
  'export function clampInspectorNumber',
  "rawValue === ''",
  'Math.max(min',
  'Math.min(max',
], 'Inspector number normalization must reject blanks and clamp before callbacks');

const { clampInspectorNumber } = await import(pathToFileURL(file('src/utils/mobileInspector.js')).href);
assert.equal(clampInspectorNumber('', { min: 0, max: 10 }), null, 'blank numeric input must not commit zero');
assert.equal(clampInspectorNumber('abc', { min: 0, max: 10 }), null, 'invalid numeric input must not commit');
assert.equal(clampInspectorNumber(-8, { min: 0 }), 0, 'numeric input must clamp to its minimum');
assert.equal(clampInspectorNumber(999, { max: 359 }), 359, 'numeric input must clamp to its maximum');
assert.equal(clampInspectorNumber(10.6, {}), 11, 'numeric input must commit whole-number geometry values');

assertIncludes(inspectorCss, [
  'min-height: 44px',
  'font-size: 16px',
  'var(--color-',
], 'Mobile inspector controls must be touch sized, iOS-safe, and token based');

assertIncludes(floorTouchSource, [
  'export const MOBILE_FLOOR_PLAN_EDIT_ZOOM',
  'export function canUseMobileSeatEditing',
  'export function clampFloorPlanZoom',
  'export function getTouchDistance',
  'export function getTouchMidpoint',
  'export function getAnchoredViewportScroll',
  'export function resolveTouchEditIntent',
  'export function resolveTouchGestureEnd',
  'export const FLOOR_PLAN_OBJECT_SELECTOR',
  'export function isFloorPlanObjectTarget',
], 'Touch geometry must be isolated as directly testable pure functions');

const touchMath = await import(pathToFileURL(file('src/utils/floorPlanTouch.js')).href);
assert.equal(touchMath.clampFloorPlanZoom(0.05), 0.1, 'fit-to-view needs zoom levels well below the default');
assert.equal(touchMath.clampFloorPlanZoom(3), 2);
assert.equal(touchMath.MOBILE_FLOOR_PLAN_EDIT_ZOOM, 0.65);
assert.equal(touchMath.canUseMobileSeatEditing(0.64), false);
assert.equal(touchMath.canUseMobileSeatEditing(0.65), true);
assert.equal(touchMath.getTouchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
assert.deepEqual(touchMath.getTouchMidpoint({ x: 10, y: 20 }, { x: 30, y: 40 }), { x: 20, y: 30 });
assert.deepEqual(touchMath.getAnchoredViewportScroll({
  anchorCanvas: { x: 300, y: 200 },
  midpoint: { x: 200, y: 160 },
  viewportRect: { left: 20, top: 10 },
  zoom: 1.5,
}), { left: 270, top: 150 });
assert.equal(touchMath.resolveTouchEditIntent({ pointerType: 'touch', isSelected: false }), 'select-only');
assert.equal(touchMath.resolveTouchEditIntent({ pointerType: 'touch', isSelected: true }), 'edit');
assert.equal(touchMath.resolveTouchEditIntent({ pointerType: 'mouse', isSelected: false }), 'edit');
assert.deepEqual(touchMath.resolveTouchGestureEnd({
  mode: 'pinch',
  cancelled: false,
  lastZoom: 1.25,
  startScroll: { left: 40, top: 60 },
}), { commitZoom: 1.25, restoreScroll: null });
assert.deepEqual(touchMath.resolveTouchGestureEnd({
  mode: 'pinch',
  cancelled: true,
  lastZoom: 1.25,
  startScroll: { left: 40, top: 60 },
}), { commitZoom: null, restoreScroll: { left: 40, top: 60 } });
assert.equal(touchMath.FLOOR_PLAN_OBJECT_SELECTOR.includes(':not('), false);
assert.equal(touchMath.isFloorPlanObjectTarget({
  closest: selector => selector === touchMath.FLOOR_PLAN_OBJECT_SELECTOR ? { className: 'floor-plan__venue-element--locked' } : null,
}), true, 'locked table and venue wrappers must remain object targets instead of starting canvas pan');

assertIncludes(touchGestureSource, [
  'pointerMapRef',
  'onPreviewZoom',
  'onCommitZoom',
  'onCancelZoom',
  'handlePointerDownCapture',
  'handlePointerMoveCapture',
  'handlePointerUpCapture',
  'handlePointerCancelCapture',
  'pendingScrollRef',
  'flushScheduledScroll',
  'restoreScroll',
], 'Touch hook must expose separate pan/pinch completion and cancellation paths');

assertIncludes(viewportSource, [
  'previewZoom',
  'useFloorPlanTouchGestures',
  'touchGestureHandlers',
  'isTouchGestureActive',
], 'Viewport hook must preview pinch locally and expose touch handlers');

assertIncludes(guestDndSource, [
  'MouseSensor',
  'TouchSensor',
  'KeyboardSensor',
  'guestKeyboardCoordinates',
  "activatorEvent?.type === 'keydown'",
  'resolveDropPointer',
  "dragInputMode === 'keyboard' ? [] : dragOverlayModifiers",
  'activationConstraint: { distance: 8 }',
  'delay: 250',
  'tolerance: 8',
], 'Guest DnD must distinguish mouse movement from touch long press');

assertIncludes(guestCollisionSource, [
  'createGuestCollisionDetection',
  'pointerWithin',
  'closestCenter',
  'args.pointerCoordinates == null',
], 'Guest collision detection must preserve pointer precision and support keyboard rectangles');

assertIncludes(guestKeyboardSource, [
  'export function resolveGuestKeyboardCoordinates',
  'export function guestKeyboardCoordinates',
  'droppableContainers.getEnabled()',
], 'Guest keyboard coordinates must target the actual seat and unassigned droppables');

const guestKeyboard = await import(pathToFileURL(file('src/utils/guestKeyboardCoordinates.js')).href);
const keyboardRects = [
  { id: 'unassigned-item:guest-a', rect: { left: 0, top: 0, width: 20, height: 20 } },
  { id: 'table-a:seat:0', rect: { left: 0, top: 100, width: 40, height: 40 } },
  { id: 'table-b:seat:0', rect: { left: 100, top: 30, width: 40, height: 40 } },
];
assert.deepEqual(guestKeyboard.resolveGuestKeyboardCoordinates({
  code: 'ArrowDown',
  currentCoordinates: { x: 0, y: 0 },
  collisionRect: { left: 0, top: 0, width: 20, height: 20 },
  droppables: keyboardRects,
  overId: 'unassigned-item:guest-a',
}), { targetId: 'table-a:seat:0', coordinates: { x: 10, y: 110 } });
assert.deepEqual(guestKeyboard.resolveGuestKeyboardCoordinates({
  code: 'ArrowRight',
  currentCoordinates: { x: 0, y: 0 },
  collisionRect: { left: 0, top: 0, width: 20, height: 20 },
  droppables: keyboardRects,
  overId: 'unassigned-item:guest-a',
}), { targetId: 'table-b:seat:0', coordinates: { x: 110, y: 40 } });
assert.equal(guestKeyboard.resolveGuestKeyboardCoordinates({
  code: 'ArrowUp',
  currentCoordinates: { x: 0, y: 0 },
  collisionRect: { left: 0, top: 0, width: 20, height: 20 },
  droppables: keyboardRects,
}), undefined);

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
  'dragDisabled={selectMode}',
  'if (e.target !== e.currentTarget) return;',
], 'Unassigned guests must use the whole card outside multi-select mode and fully disable drag during multi-select');

assertIncludes(guestCardSource, [
  'surfaceDraggable = false',
  'dragDisabled = false',
  'disabled: dragDisabled',
  'const usesCardSurface = !dragDisabled && (compact || surfaceDraggable)',
  'const gripIsDecorative = dragDisabled || usesCardSurface',
  'const rootDragProps = usesCardSurface',
  'const gripDragProps = !dragDisabled && !usesCardSurface',
  'setSurfaceDraggableNodeRef',
  'ref={surfaceDraggable && !dragDisabled ? setSurfaceDraggableNodeRef : setNodeRef}',
  'ref={gripIsDecorative ? undefined : setActivatorNodeRef}',
  "surfaceDraggable && !dragDisabled ? 'guest-card--surface-draggable' : ''",
], 'Unassigned guests must use the whole card on every device without changing other card surfaces');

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

assertIncludes(unassignedPoolSource, [
  'if (e.target !== e.currentTarget) return;',
], 'Guest-list arrow navigation must ignore every nested activator/control event without blocking the document KeyboardSensor');

assertIncludes(`${guestCardCss}\n${floorPlanCss}`, [
  'touch-action: pan-y',
  '.guest-card__grip',
  'touch-action: none',
  'overscroll-behavior: contain',
], 'Mobile guest list must scroll vertically while the canvas owns its gestures');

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

assertIncludes(tableDragSource, [
  'handleTableDragCancel',
], 'Table drag hook must expose a non-committing cancel path');

assertIncludes(floorPlanSource, [
  'onPointerDownCapture={touchGestureHandlers.handlePointerDownCapture}',
  "event.pointerType === 'touch'",
  'handleVenuePointerCancel',
  'handleVenueResizeCancel',
  'handleVenueRotateCancel',
  'handleTableRotateCancel',
  'resolveTouchEditIntent',
  'handleVenueShapePointerCancel',
  'restoreVenueShapeDrag',
  'onPointerCancel={handleTableDragCancel}',
], 'FloorPlan must route touch separately and never commit object edits from pointer cancel');

assertIncludes(floorPlanCss, [
  '@media (width <= 760px)',
  '.floor-plan__control-panel--expanded',
  '.floor-plan__advanced-controls',
  '.floor-plan__controls-toggle',
  '.floor-plan__venue-resize-handle--nw',
  '.floor-plan__venue-resize-handle--ne',
  '.floor-plan__venue-resize-handle--sw',
  'display: none',
  '.floor-plan__venue-element--selected .floor-plan__venue-resize-handle',
  '.floor-plan__venue-element--selected .floor-plan__venue-rotate-handle',
  'min-width: 44px',
  'min-height: 44px',
], 'Selected mobile objects must expose discoverable 44px resize and rotate targets');

assertIncludes(floorPlanCss, [
  '@media (width <= 760px), (760px < width <= 1024px) and (height <= 500px)',
  '@media (760px < width <= 1024px) and (height <= 500px)',
  '.floor-plan__control-panel--expanded .floor-plan__advanced-controls',
], 'Short landscape Safari viewports must collapse the full canvas control rail without enabling the mobile workspace shell');

for (const selector of [
  '.floor-plan__drag-handle',
  '.floor-plan__venue-resize-handle',
  '.floor-plan__venue-rotate-handle',
  '.floor-plan__table-rotate-handle',
]) {
  assertCssRuleIncludes(
    floorPlanCss,
    selector,
    ['min-width: var(--floor-plan-touch-target)', 'min-height: var(--floor-plan-touch-target)'],
    `${selector} must remain 44px in screen space at every canvas zoom`
  );
}

assertIncludes(floorPlanSource, [
  'floor-plan__drag-handle-visual',
], 'Table drag handles must separate their visible mobile chrome from the 44px touch target');

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__drag-handle-visual',
  ['display: contents'],
  'The internal drag-handle visual layer must not alter desktop layout'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__drag-handle',
  ['align-items: flex-end', 'padding: 0', 'border-color: transparent', 'background: transparent'],
  'Mobile drag handles must keep a transparent 44px touch box around the compact visible strip'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__drag-handle-visual',
  [
    'display: flex',
    'min-height: calc(var(--floor-plan-touch-target) - var(--floor-plan-touch-gap) - var(--floor-plan-touch-gap))',
    'font-size: var(--floor-plan-action-font-size, 12px)',
  ],
  'Mobile table labels must remain a readable 28px screen-space strip at every canvas zoom'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__table-wrapper--selected > .floor-plan__drag-handle > .floor-plan__drag-handle-visual',
  ['outline: 2px solid var(--color-accent)', 'background: var(--color-accent-dim)'],
  'Mobile selection emphasis must follow the compact visible strip instead of the full touch box'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__rename-input',
  ['min-height: var(--floor-plan-touch-target)', 'font-size: var(--floor-plan-input-font-size, 16px)'],
  'Mobile inline rename must be allowed to expand the compact strip to a full Safari-safe input target'
);

for (const zoom of [0.3, 0.65, 2]) {
  const touchTarget = 44 / zoom;
  const touchGap = 8 / zoom;
  const visibleHeight = (touchTarget - touchGap - touchGap) * zoom;
  assert.ok(
    Math.abs(visibleHeight - 28) < Number.EPSILON * 100,
    'The compact table-label strip must resolve to 28px in screen space at zoom ' + zoom
  );
}

for (const selector of [
  '.floor-plan__ctrl-btn',
  '.floor-plan__history-btn',
  '.floor-plan__layer-btn',
  '.floor-plan__help-trigger',
  '.floor-plan__layer-trigger',
]) {
  assertCssRuleIncludes(
    floorPlanCss,
    selector,
    ['min-width: 44px', 'min-height: 44px'],
    `${selector} must expose a 44px mobile touch target`
  );
}

const mobileLayerButtonRules = [...floorPlanCss.matchAll(/\.floor-plan__layer-btn\s*\{([^{}]*)\}/g)];
assert.equal(
  mobileLayerButtonRules.some(([, body]) => (
    /(?:^|\n)\s*width:\s*44px;/.test(body)
      && /(?:^|\n)\s*height:\s*44px;/.test(body)
      && /(?:^|\n)\s*min-width:\s*44px;/.test(body)
      && /(?:^|\n)\s*min-height:\s*44px;/.test(body)
  )),
  true,
  'Mobile layer buttons must use explicit 44px dimensions so grid rows contain their full touch targets'
);

assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__control-group',
  ['gap: var(--space-2)'],
  'Mobile canvas control groups must keep 8px spacing'
);
assertCssRuleIncludes(
  floorPlanCss,
  '.floor-plan__layer-actions',
  ['gap: var(--space-2)'],
  'Mobile layer actions must keep 8px spacing'
);
assertCssRuleIncludes(
  guestCardCss,
  '.guest-card:not(.guest-card--compact) .guest-card__actions',
  ['gap: var(--space-2)', 'opacity: 1', 'pointer-events: auto'],
  'Mobile guest-card actions must be visible, separated, and interactive'
);
assertCssRuleIncludes(
  guestCardCss,
  '.guest-card:not(.guest-card--compact) .guest-card__action-btn',
  ['min-width: 44px', 'min-height: 44px'],
  'Mobile guest edit and delete actions must expose 44px targets'
);
for (const selector of ['.unassigned-pool__expand-btn', '.unassigned-pool__collapse-btn']) {
  assertCssRuleIncludes(
    read('src/components/UnassignedPool.css'),
    selector,
    ['min-width: 44px', 'min-height: 44px'],
    `${selector} must expose a 44px mobile touch target`
  );
}

assertIncludes(floorPlanSource, [
  "import MobileVenueLabelPopover from './MobileVenueLabelPopover'",
  '<MobileVenueLabelPopover',
  'mobileWorkspace && !isVenueSelected',
  'selectVenueElementFromPointer(event, element.id)',
  'isVenueEditing && mobileWorkspace ? venueLabelDraft',
], 'Mobile venue labels must honor selection-first editing and render one screen-space popover with local preview');

assertIncludes(mobileVenueLabelPopoverSource, [
  "import { createPortal } from 'react-dom'",
  "import { useDialogFocusScope } from '../hooks/useDialogFocusScope'",
  "import { resolveAnchoredPopoverLayout } from '../utils/anchoredPopover'",
  'data-mobile-modal="true"',
  'role="dialog"',
  'aria-modal="true"',
  '修改物件名稱',
  '物件名稱',
  '文字大小',
  'enterKeyHint="done"',
  'inputMode="numeric"',
  'maxLength={24}',
  'event.nativeEvent?.isComposing',
  'window.visualViewport',
  "visualViewport?.addEventListener('resize', scheduleMeasure)",
  "visualViewport?.addEventListener('scroll', scheduleMeasure)",
  "viewportElement?.addEventListener('scroll', scheduleMeasure)",
  'ResizeObserver',
  '取消',
  '儲存',
  'createPortal(',
], 'The mobile venue label editor must be a Safari-aware, accessible portal with explicit draft actions');

assertIncludes(anchoredPopoverUtilsSource, [
  'export function resolveAnchoredPopoverLayout',
  "placement = 'above'",
  "placement = 'below'",
  'arrowOffset',
], 'Anchored popover geometry must live in a directly testable pure utility');

assertIncludes(mobileVenueLabelPopoverCss, [
  'var(--mobile-visual-viewport-height, 100dvh)',
  'env(safe-area-inset-top)',
  'max-width: 336px',
  'min-height: 44px',
  'font-size: 16px',
  'gap: var(--space-2)',
  'overscroll-behavior: contain',
  'prefers-reduced-motion: reduce',
], 'The mobile venue label popover must remain viewport-fit, touch-safe, and token based');

const { resolveAnchoredPopoverLayout } = await import(pathToFileURL(file('src/utils/anchoredPopover.js')).href);
const centeredPopover = resolveAnchoredPopoverLayout({
  anchorRect: { left: 160, top: 420, right: 230, bottom: 470, width: 70, height: 50 },
  popoverSize: { width: 336, height: 220 },
  viewportRect: { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 },
});
assert.deepEqual(centeredPopover, { left: 27, top: 188, placement: 'above', arrowOffset: 168 });

const flippedPopover = resolveAnchoredPopoverLayout({
  anchorRect: { left: 8, top: 20, right: 68, bottom: 70, width: 60, height: 50 },
  popoverSize: { width: 336, height: 220 },
  viewportRect: { left: 0, top: 0, right: 390, bottom: 480, width: 390, height: 480 },
});
assert.deepEqual(flippedPopover, { left: 12, top: 82, placement: 'below', arrowOffset: 26 });

const keyboardClampedPopover = resolveAnchoredPopoverLayout({
  anchorRect: { left: 330, top: 510, right: 390, bottom: 560, width: 60, height: 50 },
  popoverSize: { width: 336, height: 300 },
  viewportRect: { left: 0, top: 80, right: 390, bottom: 560, width: 390, height: 480 },
});
assert.deepEqual(keyboardClampedPopover, { left: 42, top: 198, placement: 'above', arrowOffset: 312 });

console.log('Mobile workspace smoke passed.');
