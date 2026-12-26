import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSources, readFloorPlanSources } from './lib/read-module-sources.mjs';
import {
  MAX_VENUE_LABEL_FONT_SIZE,
  VENUE_CUSTOM_SHAPE_POINTS,
  normalizeVenueLabelFontSize,
} from '../src/utils/constants.js';
import {
  createDefaultVenueCustomShape,
  insertVenueCustomShapePoint,
  moveVenueCustomShape,
  removeVenueCustomShapePoint,
  updateVenueCustomShapePoint,
} from '../src/utils/venueCustomShape.js';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function assertIncludes(source, needles, message) {
  const missing = needles.filter(needle => !source.includes(needle));
  assert.deepEqual(missing, [], message);
}

function assertExcludes(source, needles, message) {
  const present = needles.filter(needle => source.includes(needle));
  assert.deepEqual(present, [], message);
}

const appSource = readAppSources();
const constantsSource = read('../src/utils/constants.js');
const useExportSource = read('../src/hooks/useExport.js');
const lockedMovesSource = read('../src/hooks/useLockedSeatMoves.js');
const toolbarSource = read('../src/components/Toolbar.jsx');
const floorPlanSource = readFloorPlanSources();
const floorPlanViewportSource = read('../src/hooks/useFloorPlanViewport.js');
const floorPlanCss = read('../src/components/FloorPlan.css');
const venueCustomShapeSource = read('../src/utils/venueCustomShape.js');
const dashboardHomeSource = read('../src/components/DashboardHome.jsx');
const importGuestsModalSource = read('../src/components/ImportGuestsModal.jsx');
const dialogFocusScopeSource = read('../src/hooks/useDialogFocusScope.js');
const importGuestsModalCss = read('../src/components/ImportGuestsModal.css');
const pastedGuestRowsSource = read('../src/utils/pastedGuestRows.js');
const useGoogleSheetsSource = read('../src/hooks/useGoogleSheets.js');
const confirmDialogSource = read('../src/components/ConfirmDialog.jsx');
const confirmDialogCss = read('../src/components/ConfirmDialog.css');
const floorModalSource = read('../src/components/FloorDesignExportModal.jsx');
const floorExportUiSource = read('../src/utils/floorDesignExportUi.js');
const floorModalCss = read('../src/components/FloorDesignExportModal.css');
const workspaceSettingsSource = read('../src/utils/workspaceSettings.js');
const appShellSource = read('../src/components/AppShell.jsx');
const appShellCss = read('../src/components/AppShell.css');
const donateDialogSource = read('../src/components/DonateDialog.jsx');
const donatePanelSource = read('../src/components/DonatePanel.jsx');
const donatePanelCss = read('../src/components/DonatePanel.css');
const errorBoundarySource = read('../src/components/ErrorBoundary.jsx');
const appCss = read('../src/App.css');
const onboardingSource = read('../src/components/OnboardingOverlay.jsx');
const onboardingCoordinatorSource = read('../src/utils/onboardingCoordinator.js');
const onboardingCss = read('../src/components/OnboardingOverlay.css');
const plannerTabsSource = read('../src/components/PlannerTabs.jsx');
const eventManagerSource = read('../src/components/EventManager.jsx');

assert.equal(
  /window\.confirm\s*\(/.test(`${useExportSource}\n${lockedMovesSource}`),
  false,
  'Phase 4 confirm UX must not use blocking window.confirm in export or locked-seat override flows'
);

assertIncludes(useExportSource, [
  'requestConfirm',
  'confirmFloorDesignWarnings',
  'buildFloorDesignWarningConfirm',
  '返回調整',
  '仍要匯出',
  'source-position',
  'aligned-grid',
], 'useExport must route floor warning guard through React confirm config with source/aligned copy');

assertIncludes(lockedMovesSource, [
  'requestConfirm',
  '鎖定座位覆蓋',
  '保留鎖定',
  '仍要移動',
], 'Locked seat override must use the shared non-blocking confirm dialog copy');

assertIncludes(confirmDialogSource, [
  'role="dialog"',
  'aria-modal="true"',
  "event.key === 'Escape'",
  'cancelRef.current?.focus()',
], 'ConfirmDialog must be keyboard-operable and focus the safe action first');
assertIncludes(confirmDialogCss, [
  '.confirm-dialog',
  '.confirm-dialog__metrics',
  '.confirm-dialog__confirm-warning',
], 'ConfirmDialog styles must include modal, metrics, and warning confirm states');

assertIncludes(appSource, [
  'useConfirmDialog',
  'requestConfirm',
  'confirmConfig',
  '<ConfirmDialog',
], 'App must mount the shared confirm dialog for floor export warnings and locked-seat overrides');
assertIncludes(appSource, [
  'ImportGuestsModal',
  'showImportGuests',
  'handleOpenImportGuests',
  'handleImportRows',
  'onImportPaste={handleImportRows}',
  'onFetchSheets={fetchGuests}',
], 'App must route import list actions through the manual paste import modal');
assertExcludes(appSource, [
  'exportFloorDesignPrompt',
  'onExportFloorDesignPrompt={exportFloorDesignPrompt}',
], 'App must not wire the removed AI prompt export callback');
assertIncludes(appSource, [
  'parsePortableSnapshot',
  'normalizePortableSnapshot',
  'portableSnapshot.localStorage.floorDesignLabelOverrides',
  'portableSnapshot.localStorage.floorDesignVenueOverrides',
  'portableSnapshot.localStorage.floorDesignTableOverrides',
  '匯出微調',
  'isEncryptedPortableSnapshotFileName(file.name)',
  'decryptSnapshotFileText(fileText)',
  'accept="application/json,.json,.encrypted"',
  '匯入備份',
  '建立新活動',
  '覆蓋目前活動',
  '實際座位數',
], 'App must route portable snapshot import through shared confirmation and detect encrypted files by extension');
assert.equal(
  appSource.includes("setFloorExportMode('prompt')"),
  false,
  'AI prompt action must not open FloorDesignExportModal preview mode'
);

assertIncludes(toolbarSource, [
  '開啟匯入賓客窗格',
  '匯入賓客',
  'onExportPortableSnapshot',
  'onImportPortableSnapshot',
  '匯出備份',
  '匯入備份',
  'onCreateVenueElement',
  'VENUE_ELEMENT_TYPES',
  'btn-add-object',
  '新增物件',
  'toolbar-add-object-menu',
], 'Toolbar must expose the import list modal, complete portable snapshot actions, and top-level object creation menu');
assertExcludes(toolbarSource, [
  'onExportFloorDesignPrompt',
  'btn-export-floor-design-prompt',
  'AI 生圖提示詞',
], 'Toolbar must not expose the removed AI prompt export action');
assertExcludes(toolbarSource, [
  'onExportEncryptedPortableSnapshot',
  'btn-export-encrypted-portable-snapshot',
  '匯出加密快照',
  'onImportEncryptedPortableSnapshot',
  'btn-import-encrypted-portable-snapshot',
  '匯入加密快照',
], 'Toolbar must not expose separate encrypted snapshot import/export actions');
assertIncludes(appSource, [
  'onCreateVenueElement={createVenueElement}',
], 'App must route venue object creation through the top seating Toolbar');
assert.equal(
  /floor-plan__venue-select|選擇場地元素類型|aria-label="新增場地元素"/.test(`${floorPlanSource}\n${floorPlanCss}`),
  false,
  'FloorPlan must not keep the old in-canvas venue select/add controls'
);
assert.equal(
  /floor-plan__stage|floor-plan__venue-element--stage|>舞台<|aria-label="舞台"/.test(`${floorPlanSource}\n${floorPlanCss}`),
  false,
  'FloorPlan canvas must not render the removed stage marker or stage styles'
);
assert.equal(
  /id: 'stage'|label: '舞台'/.test(constantsSource),
  false,
  'Toolbar venue element types must not expose the removed stage object'
);
assert.equal(
  /id: 'rectangle'[^\n]+label: '方形'/.test(constantsSource),
  true,
  'Toolbar venue element types must keep the square object as rectangle'
);
assert.equal(
  floorPlanCss.includes('.floor-plan__venue-element--rectangle'),
  true,
  'FloorPlan canvas must keep a dedicated square venue object style'
);
assert.equal(
  /id: 'custom-shape'[^\n]+label: '自訂形'/.test(constantsSource),
  true,
  'Toolbar venue element types must expose the custom-shape venue object'
);
assert.equal(VENUE_CUSTOM_SHAPE_POINTS.length, 6, 'Custom-shape venue object must keep the approved six-point default polygon');
assert.equal(createDefaultVenueCustomShape().points.length, 6, 'Custom-shape venue objects must create a default editable polygon');
assert.notDeepEqual(
  updateVenueCustomShapePoint(createDefaultVenueCustomShape(), 0, { x: 22, y: 24 }).points[0],
  createDefaultVenueCustomShape().points[0],
  'Custom-shape venue editor must be able to move a point'
);
const movedVenueCustomShape = moveVenueCustomShape(createDefaultVenueCustomShape(), { x: 4, y: -4 });
assert.notDeepEqual(
  movedVenueCustomShape.points,
  createDefaultVenueCustomShape().points,
  'Custom-shape venue editor must be able to move the whole shape'
);
assert.ok(
  movedVenueCustomShape.points.every(point => point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100),
  'Custom-shape venue movement must stay inside the object pane'
);
const clampedVenueCustomShape = moveVenueCustomShape(createDefaultVenueCustomShape(), { x: -50, y: 50 });
assert.equal(
  Math.min(...clampedVenueCustomShape.points.map(point => point.x)),
  0,
  'Custom-shape venue movement must clamp leftward movement at the object pane edge'
);
assert.equal(
  Math.max(...clampedVenueCustomShape.points.map(point => point.y)),
  100,
  'Custom-shape venue movement must clamp downward movement at the object pane edge'
);
assert.equal(
  insertVenueCustomShapePoint(createDefaultVenueCustomShape(), { x: 40, y: 40 }).points.length,
  7,
  'Custom-shape venue editor must be able to insert a point'
);
assert.equal(
  removeVenueCustomShapePoint(insertVenueCustomShapePoint(createDefaultVenueCustomShape(), { x: 40, y: 40 }), 0).points.length,
  6,
  'Custom-shape venue editor must be able to remove a point'
);
assertIncludes(venueCustomShapeSource, [
  'normalizeVenueCustomShape',
  'updateVenueCustomShapePoint',
  'insertVenueCustomShapePoint',
  'moveVenueCustomShape',
  'removeVenueCustomShapePoint',
  'scaleVenueCustomShapePoints',
], 'Custom-shape venue geometry must use a shared editable-shape utility');
assertIncludes(floorPlanSource, [
  'resolveVenueCustomShape',
  'updateVenueCustomShapePoint',
  'insertVenueCustomShapePoint',
  'moveVenueCustomShape',
  'removeVenueCustomShapePoint',
  'handleVenueShapePointerMove',
  'preserveAspectRatio="none"',
  '拖曳形狀移動',
  'data-custom-shape-editing',
  'floor-plan__venue-custom-shape-point',
  '編輯',
  '完成',
], 'FloorPlan canvas must support editable custom-shape venue objects');
assertIncludes(floorPlanCss, [
  '.floor-plan__venue-element--custom-shape',
  '.floor-plan__venue-custom-shape--editing',
  '.floor-plan__venue-custom-shape-point',
  '.floor-plan__venue-custom-shape-editor-path',
], 'FloorPlan canvas must keep dedicated custom-shape venue object and editor styles');
assert.equal(
  MAX_VENUE_LABEL_FONT_SIZE,
  36,
  'Venue object title font-size control must allow larger object labels'
);
assert.ok(
  MAX_VENUE_LABEL_FONT_SIZE > (26.4 * 96 / 72),
  'Venue object title font-size max must be slightly larger than the wedding floor chart title'
);
assert.equal(
  normalizeVenueLabelFontSize(999),
  MAX_VENUE_LABEL_FONT_SIZE,
  'Venue object title font-size normalization must clamp to the shared max'
);
assertIncludes(floorPlanSource, [
  'MAX_VENUE_LABEL_FONT_SIZE',
  'max={MAX_VENUE_LABEL_FONT_SIZE}',
  'aria-label="場地物件標題文字大小"',
  'aria-label="場地物件標題文字大小數值"',
], 'FloorPlan venue title font-size controls must use the shared larger max and accessible labels');
assertIncludes(floorPlanSource, [
  'MIN_VENUE_ELEMENT_WIDTH',
  'MIN_VENUE_ELEMENT_HEIGHT',
  'clampVenueElementBox',
  'clampVenueElementDimension(startWidth + ldx, MIN_VENUE_ELEMENT_WIDTH, canvasWidth',
  'clampVenueElementDimension(startHeight + ldy, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight',
], 'FloorPlan venue object resize must use current canvas dimensions instead of fixed legacy caps');
assert.equal(
  /Math\.min\(1200|Math\.min\(800/.test(floorPlanSource),
  false,
  'FloorPlan venue object resize must not keep fixed 1200/800 caps'
);
assertIncludes(dashboardHomeSource, [
  '匯入賓客',
  'onExportPortableSnapshot',
  'onImportPortableSnapshot',
  '匯出備份',
  '搬移到其他電腦使用',
  '可選擇加密保護',
  '匯入備份',
  '還原資料與畫布設定',
], 'Dashboard quick actions must expose portable snapshot migration actions in Traditional Chinese');
assertExcludes(dashboardHomeSource, [
  'onExportFloorDesignPrompt',
  'AI 生圖提示詞',
  '搭配設計圖做視覺美化',
], 'Dashboard quick actions must not expose the removed AI prompt export action');
assertExcludes(dashboardHomeSource, [
  'onExportEncryptedPortableSnapshot',
  '匯出加密快照',
  'onClick={onExportEncryptedPortableSnapshot}>加密備份',
  'onImportEncryptedPortableSnapshot',
  '匯入加密快照',
  '匯入加密備份',
], 'Dashboard must not expose separate encrypted snapshot import/export actions');
assertIncludes(dashboardHomeSource, [
  'coupleNames',
  'onCoupleNamesChange',
  '新人設定',
  '新郎名稱',
  '新娘名稱',
  'formatCoupleNames',
], 'Dashboard overview must expose editable couple name settings');
assert.equal(
  /DonatePanel|dashboard-home__panel--donate/.test(dashboardHomeSource),
  false,
  'Dashboard overview must not render the Donate panel after Donate moves into the header popover'
);
assertIncludes(`${importGuestsModalSource}\n${pastedGuestRowsSource}\n${dialogFocusScopeSource}`, [
  'parsePastedGuestRows',
  'normalizePastedGuestDraftRows',
  'useDeferredValue',
  'PASTE_IMPORT_COLUMNS',
  'MIN_GRID_ROWS',
  'handleSpreadsheetPaste',
  'overlayDraftRows',
  '匯入賓客',
  '貼上、檢查，再匯入',
  '姓名',
  '關係分類',
  '桌次',
  '人數',
  'Apps Script Web App URL',
  '從此網址匯入',
  '貼上資料',
  '貼上資料表格',
  '可貼上匯入資料表',
  '新增 10 列',
  '匯入全部表格資料',
  'localStorage.setItem',
  'aria-modal="true"',
  'useDialogFocusScope',
  "event.key === 'Escape'",
], 'ImportGuestsModal must explain fields, support direct spreadsheet paste rows, and preserve URL-driven Google Sheets import');
assert.equal(
  importGuestsModalSource.includes('轉成表格'),
  false,
  'ImportGuestsModal must not require a separate textarea-to-grid conversion step'
);
assert.equal(
  importGuestsModalSource.includes('textarea'),
  false,
  'ImportGuestsModal paste area must be the spreadsheet grid itself, not a textarea'
);
assert.equal(
  importGuestsModalSource.includes('import-guests-modal__grid'),
  false,
  'ImportGuestsModal must keep only the three primary sections: fields, Sheets import, and paste grid'
);
assertIncludes(importGuestsModalCss, [
  '.import-guests-modal',
  '.import-guests-modal__field-list',
  '.import-guests-modal__paste',
  '.import-guests-modal__spreadsheet',
  '.import-guests-modal__add-cell button',
  'grid-template-columns: minmax(260px, 0.52fr) minmax(320px, 0.6fr) minmax(640px, 1.45fr)',
  'scrollbar-gutter: stable both-edges',
  'content-visibility: auto',
  '@media (max-width: 1020px)',
], 'ImportGuestsModal CSS must style the modal, field list, direct spreadsheet paste area, and responsive layout');
assertIncludes(useGoogleSheetsSource, [
  'fetchGuests = useCallback(async (options = {})',
  'options.url',
  'Google Apps Script 網址',
], 'useGoogleSheets must accept a user-entered URL override from the import modal');
assert.equal(
  /VITE_SHEETS_URL|import\.meta\.env/.test(`${importGuestsModalSource}\n${useGoogleSheetsSource}`),
  false,
  'Public Google Sheets import must not prefill or fallback to a shared build-time Apps Script URL'
);

assertIncludes(`${floorModalSource}\n${floorExportUiSource}`, [
  'floor-export-modal__risk',
  'floor-export-modal__mode',
  'layoutMode',
  'DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS',
  'normalizeFloorDesignExportSettings',
  '保留原有桌距',
  '依據設定調整',
  '姓名與場地物件可拖到列印日期下方約 2mm',
  '桌子仍限制在內容區',
  'getManualAdjustmentFrame(preview.artifact.layoutModel)',
  'resolveFloorDesignPreviewDragCommit',
  '重設桌子位置',
  'floorDesignTableOverrides',
  'buildFloorDesignTableOverrideStorageKey',
  'tableOverrides',
  'wfp-design-table',
  'floor-export-modal__spacing-controls',
  '返回調整',
  '仍要',
  'source-position',
  'aligned-grid',
], 'FloorDesignExportModal must expose explicit layout modes, header-adjacent manual adjustment, and warning risk decisions for visual exports');
assertIncludes(floorModalSource, [
  'tableOverrides: overrides.table ?? {}',
  'readFloorDesignTableOverrides(storageKeys.table, overrideStorage)',
  'tableOverrides,',
  '可拖移：姓名、桌子、物件',
  'floor-export-mobile-reset-menu',
], 'Both layout modes and all export formats must share table overrides while mobile keeps compact move/reset guidance');
assertExcludes(floorModalSource, [
  '姓名、桌子與場地物件可拖曳',
  '姓名與場地物件可拖曳：',
], 'FloorDesignExportModal copy must not imply tables share the relaxed header-adjacent movement boundary');
assertIncludes(workspaceSettingsSource, [
  "layoutMode: 'aligned-grid'",
  'horizontal: 31',
  'vertical: 16',
  'guestNameFontScale: 1.4',
  'showTableOccupancy: true',
  'DEFAULT_COUPLE_NAMES',
  "groomName: '新郎'",
  "brideName: '新娘'",
  'normalizeCoupleNames',
  'formatCoupleNames',
  'zoom: 0.65',
  'snapEnabled: true',
  'guidesEnabled: true',
  'tablesLocked: false',
  'gridSize: 40',
], 'Workspace settings must own portable couple name, floor plan, and design export defaults');
assertIncludes(floorPlanViewportSource, [
  'const DEFAULT_ZOOM = 0.65',
  'setZoomValue(DEFAULT_ZOOM)',
], 'Floor-plan viewport fallback and reset must use the shared 65% default');
assertIncludes(floorPlanSource, [
  'title="回到預設視角（65%）"',
  'aria-label="回到預設視角（65%）"',
  '>預設</button>',
], 'The default-view control must use plain-language visible and accessible copy');
assert.match(
  floorPlanSource,
  /className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"\s+onClick=\{resetView\}/,
  'The default-view control must use the existing wide control style so its visible label stays on one line'
);
assert.equal(
  floorPlanSource.includes('>⌂</button>'),
  false,
  'The default-view control must not rely on the ambiguous home glyph'
);
assert.equal(
  floorModalSource.includes('buildFloorDesignPromptExport'),
  false,
  'FloorDesignExportModal must not download or preview AI prompt text'
);
assertIncludes(floorModalCss, [
  '.floor-export-modal__mode',
  '.floor-export-modal__mode-option',
  '.floor-export-modal__mode-option.is-selected',
  'appearance: none',
  '.floor-export-modal__mode-option input::before',
  '.floor-export-modal__mode-option input:checked::before',
  '.floor-export-modal__risk',
  '.floor-export-modal__risk-metrics',
  '.floor-export-modal__risk-list',
  '.floor-export-modal__spacing-controls',
  '.floor-export-modal__manual-adjust-section',
  '.floor-export-modal__paper--table-draggable .wfp-design-table',
  '.floor-export-modal__paper.is-dragging-table .wfp-design-table',
], 'FloorDesignExportModal CSS must style mode selection, risk summary, and warning metrics');

assertExcludes(useExportSource, [
  'buildFloorDesignPromptExport',
  'copyTextToClipboard',
  'navigator.clipboard?.writeText',
  "document.execCommand('copy')",
  'AI 生圖提示詞已複製到剪貼簿',
  'exportFloorDesignPrompt',
  'floorDesignPromptBuilder',
], 'useExport must not retain the removed AI prompt copy flow');
assertIncludes(useExportSource, [
  'buildPortableSnapshot',
  'buildPortableSnapshotFileName',
  '完整快照已匯出',
  'buildPortableSnapshotExportConfirmConfig',
  '這份完整快照要加密嗎？',
  '不加密匯出',
  '加密匯出',
  'downloadEncryptedPortableSnapshot',
  'buildEncryptedPortableSnapshotFileName(buildPortableSnapshotFileName())',
], 'useExport must provide one restore-grade portable snapshot action with an encryption choice and distinct encrypted extension');
assertExcludes(useExportSource, [
  'exportEncryptedPortableSnapshot',
], 'useExport must not expose a second encrypted snapshot export callback');

assertIncludes(appShellSource, [
  'formatCoupleNames',
  'coupleNames',
  'Wedding Seating',
  'storageStatus',
  'saveFailure',
  'onRetrySave',
  'onDismissSaveFailure',
  '本機已啟用',
  '本機儲存失敗',
  '重試儲存',
], 'AppShell must expose the Local-first save status and failure visual spec');
assertIncludes(`${appShellSource}\n${donateDialogSource}`, [
  'DonatePanel',
  'DonateDialog',
  'useMobileWorkspaceMode',
  'app-shell__donate-button',
  'app-shell__donate-popover',
  'aria-haspopup="dialog"',
  'aria-expanded={donateOpen}',
  'aria-label="支持開發者"',
  'donateOpen && !isMobileDonate',
  'donateOpen && isMobileDonate',
  'aria-modal="false"',
  'aria-modal="true"',
  'data-mobile-modal="true"',
  'returnFocusRef={donateButtonRef}',
  "event.key !== 'Escape'",
  "document.addEventListener('pointerdown'",
  '贊助',
  '本機已啟用',
], 'AppShell must expose Donate as a desktop popover and a mobile modal before the local status pill');
assertIncludes(appShellSource, [
  'isOnboardingActive',
  '新手引導',
  '結束引導',
  '尚未備份',
], 'AppShell must expose the onboarding control beside Donate and the compact backup status');
assertIncludes(appShellSource, [
  'data-tour="backup-warning"',
], 'AppShell must expose the visible backup status as the onboarding tour target');
assertIncludes(`${onboardingSource}\n${onboardingCoordinatorSource}\n${onboardingCss}\n${plannerTabsSource}\n${eventManagerSource}\n${toolbarSource}\n${floorModalSource}`, [
  'wedding-seat-onboarding-done',
  'ResizeObserver',
  'getBoundingClientRect',
  'scrollIntoView',
  '.onboarding-overlay__spotlight',
  'data-tour="activity-management"',
  'data-tour="main-menu"',
  "data-tour={tab.id === 'seating' ? 'seat-map' : undefined}",
  'data-tour="import-example"',
  'data-tour="export-menu"',
  'dataTour="floor-design-png"',
  'data-tour="floor-preview-generate"',
  'data-tour="floor-preview-download"',
  'data-tour="floor-preview-close"',
  'dataTour="portable-snapshot-export"',
], 'Designer UX check must cover the highlight-only guided tour contract and DOM targets');
assertExcludes(`${onboardingSource}\n${onboardingCss}`, [
  'maskStyles(',
  '.onboarding-overlay__mask',
], 'Designer UX guided tour must not use dimmed mask blocks around the spotlight target');
assertIncludes(donatePanelSource, [
  'QRCODE_66.png',
  'URL_66.txt?raw',
  'QRCODE_168.png',
  'URL_168.txt?raw',
  'QRCODE_520.png',
  'URL_520.txt?raw',
  'QRCODE_1314.png',
  'URL_1314.txt?raw',
  'DONATE_OPTIONS',
  'normalizeEcpayUrl',
  "variant = 'popover'",
  'donate-panel',
  'data-autofocus',
  'aria-pressed',
  '選擇贊助金額',
  '已選',
  '支持開發者',
  '關閉支持開發者',
  '不會讀取或上傳活動、賓客、桌次、座位圖或備份資料。',
  '使用手機付款可以掃描此 QR Code',
  '手機付款 QR Code',
  '手機付款 NT$ ${selectedDonateOption.amount} 贊助 QR Code',
  'selectedDonateOption.qrCodeSrc',
  'selectedDonateOption.paymentUrl',
  'target="_blank"',
  'rel="noreferrer"',
  'mailto:',
  'jeremy24582372@gmail.com',
  '以 NT$ {selectedDonateOption.amount} 前往綠界付款',
  '前往綠界付款',
], 'DonatePanel must use ECPay amount assets, fixed presets, neutral phone-payment QR, and contact info');
assertExcludes(donatePanelSource, [
  '自願贊助',
  '自訂金額',
  'donate-custom-amount',
  'donate-payment-method',
  '<select',
  '<option',
  '付款方式',
  '信用卡',
  'paymentMethod',
  'QRCode.toString',
  "fetch('/api/donate/create'",
  'submitCheckoutForm',
  '建立訂單中',
], 'DonatePanel must remove custom amount input, payment-method choice, generated QR, and UI checkout creation');
assert.equal(
  /Firebase|firebaseStatus|useFirebaseStatus|performManualSave|manualSave|btn-sync-sheets|同步試算表|同步到試算表/.test(`${appSource}\n${appShellSource}\n${dashboardHomeSource}\n${toolbarSource}\n${errorBoundarySource}`),
  false,
  'Public UI sources must not expose Firebase status, manual Firebase save, or Google Sheets write-back sync'
);
assertExcludes(`${appSource}\n${dashboardHomeSource}\n${toolbarSource}`, [
  'onExportEncryptedPortableSnapshot',
  'exportEncryptedPortableSnapshot',
  '匯出加密快照',
  'onClick={onExportEncryptedPortableSnapshot}>加密備份',
  'onImportEncryptedPortableSnapshot',
  '匯入加密快照',
  '匯入加密備份',
], 'Public UI sources must consolidate encrypted snapshot handling into extension-driven complete snapshot flows');
assertIncludes(appShellCss, [
  '.app-shell__save-alert',
  '.app-shell__save-alert-actions',
  '.app-shell__donate-menu',
  '.app-shell__donate-button',
  '.app-shell__donate-popover',
  'z-index: var(--z-shell-header)',
  'z-index: var(--z-shell-popover)',
], 'AppShell CSS must style persistent save failure state and Donate popover placement above seating toolbar with named z-index tokens');
assertIncludes(donatePanelCss, [
  '.donate-panel',
  '.donate-panel__presets',
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  '.donate-panel__qr-note',
  '.donate-panel__qr',
  '.donate-panel__qr-frame',
  '.donate-panel__checkout-link',
  '.donate-panel__contact',
  'object-fit: contain',
  'var(--color-accent)',
  'var(--focus-ring)',
], 'DonatePanel CSS must be component-owned, token-based, and support fixed presets plus neutral phone-payment QR');
assertExcludes(donatePanelCss, [
  '.donate-panel__field',
  'select',
  '.donate-panel__qr-placeholder',
  '.donate-panel__field input',
], 'DonatePanel CSS must not retain payment-method or custom amount input styling');

assertIncludes(errorBoundarySource, [
  'handleReset',
  '重試畫面',
  '重新整理',
], 'ErrorBoundary must offer reset and reload recovery actions');
assert.equal(
  /⚠|🔄/.test(errorBoundarySource),
  false,
  'ErrorBoundary should not use emoji UI icons'
);
assertIncludes(appCss, [
  '.error-boundary__icon::before',
  '.error-boundary__actions',
  'color-mix(in oklch, var(--color-danger)',
], 'ErrorBoundary CSS must use token-based visual states and action layout');

console.log('Phase 4 designer UX smoke passed.');
