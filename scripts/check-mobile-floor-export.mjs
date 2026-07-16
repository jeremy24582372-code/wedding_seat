import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canNudgeFloorDesignAdjustment,
  listFloorDesignAdjustmentTargets,
  nudgeFloorDesignAdjustment,
  resolveFloorExportActionState,
} from '../src/utils/floorDesignExportUi.js';
import { buildFloorDesignLayoutModel } from '../src/utils/floorDesignLayoutModel.js';
import { buildFloorDesignTableOverrideStorageKey } from '../src/utils/floorDesignTableOverrides.js';
import { openPrintDocument } from '../src/utils/printWindow.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

function extractBlock(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `Missing block marker: ${marker}`);
  const openingBrace = source.indexOf('{', markerIndex);
  assert.notEqual(openingBrace, -1, `Missing opening brace after: ${marker}`);

  let depth = 0;
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(openingBrace + 1, index);
  }

  assert.fail(`Missing closing brace after: ${marker}`);
}

const appSource = read('src/App.jsx');
const dialogSource = read('src/components/FloorDesignExportModal.jsx');
const dialogCss = read('src/components/FloorDesignExportModal.css');
const exportDialogSource = read('src/components/ExportOptionsDialog.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const printWindowSource = read('src/utils/printWindow.js');
const exportUiSource = read('src/utils/floorDesignExportUi.js');

assertIncludes(exportDialogSource, [
  "id: 'btn-export-floor-pdf'",
  'onSelect: onExportFloorPDF',
  "id: 'btn-export-floor-design-png'",
  'onSelect: onExportFloorDesignPNG',
  "id: 'btn-export-floor-design-svg'",
  'onSelect: onExportFloorDesignSVG',
], 'Mobile export chooser must preserve the three floor-export routes');
assertIncludes(toolbarSource, [
  'id="btn-export-floor-pdf"',
  'id="btn-export-floor-design-png"',
  'id="btn-export-floor-design-svg"',
], 'Desktop export chooser must preserve the same three button IDs');
assertIncludes(appSource, [
  "onExportFloorPDF={() => setFloorExportMode('pdf')}",
  "onExportFloorDesignPNG={() => setFloorExportMode('png')}",
  "onExportFloorDesignSVG={() => setFloorExportMode('svg')}",
  'mode={floorExportMode}',
  'mobileWorkspace={isMobileWorkspace}',
], 'App must route all three formats through one modal and pass the 760px workspace mode');

assertIncludes(dialogSource, [
  "'(max-height: 500px) and (pointer: coarse)'",
  'mobileWorkspace || shortCoarseLandscape',
  '設定匯出版面',
  '預覽與匯出',
  'initialFocusRef: closeButtonRef',
  'aria-describedby="floor-export-description"',
  'aria-busy={isExporting}',
  'pendingStepFocusRef',
  "target?.focus({ preventScroll: true })",
  '選取微調項目',
  '每按一次方向鍵移動 1 mm',
  'canNudgeFloorDesignAdjustment',
  'requestedContentOffsetY: preview.settings.contentOffsetY',
  '此桌已限制整體向下偏移',
  '重設此項位置',
], 'Mobile floor export must implement the two-step focus and native-select nudge flow');

const handleExportBlock = extractBlock(dialogSource, 'const handleExport = () =>');
const openPrintIndex = handleExportBlock.indexOf('openPrintDocument({');
assert.notEqual(openPrintIndex, -1, 'PDF action must call openPrintDocument');
assert.equal(
  handleExportBlock.slice(0, openPrintIndex).includes('await '),
  false,
  'PDF window.open path must not await before openPrintDocument'
);
assertIncludes(handleExportBlock, [
  "if (mode === 'pdf')",
  'onBlocked: () =>',
  'onFailure: () =>',
  '開啟列印畫面',
], 'PDF action must synchronously expose popup blocked and print failure feedback');
assertIncludes(dialogSource, [
  'await renderFloorDesignPngBlob',
  'createFloorDesignSvgBlob',
  'triggerBlobDownload(blob, preview.artifact.fileNames.png)',
  'triggerBlobDownload(blob, preview.artifact.fileNames.svg)',
  'scheduleObjectUrlRevoke(url)',
  'DOWNLOAD_URL_REVOKE_DELAY_MS = 60_000',
  '檔案已交由瀏覽器處理，請至下載項目確認。',
  "const exportLocked = mode === 'png' && isExporting",
  'disabled={exportLocked}',
  'disabled={!preview || isStale || exportLocked}',
  "role={exportError ? 'alert' : 'status'}",
], 'PNG/SVG must expose busy, delayed URL cleanup, browser-owned completion, and retryable errors');
const triggerDownloadBlock = extractBlock(dialogSource, 'function triggerDownload(url, filename)');
const triggerBlobDownloadBlock = extractBlock(dialogSource, 'function triggerBlobDownload(blob, filename)');
assertIncludes(triggerDownloadBlock, [
  'try {',
  'anchor.click()',
  'finally {',
  'anchor.remove()',
], 'Temporary download anchors must be removed even when the browser click path throws');
assertIncludes(triggerBlobDownloadBlock, [
  'URL.createObjectURL(blob)',
  'triggerDownload(url, filename)',
  'finally {',
  'scheduleObjectUrlRevoke(url)',
], 'Object URLs must be scheduled for cleanup on both successful and failed trigger paths');
assert.equal(
  exportUiSource.includes("mode === 'png' ? '正在產生 PNG…' : '處理中…'"),
  true,
  'PNG action state must expose the explicit Safari-safe processing label'
);
assertIncludes(printWindowSource, [
  'onBlocked',
  'onFailure',
  "if (typeof onBlocked === 'function') onBlocked()",
  'else alert(popupMessage)',
  "if (typeof onFailure === 'function') onFailure(err)",
  'else alert(failureMessage)',
], 'Print helper callbacks must remain optional so existing PDF routes retain default alerts');

const originalWindow = globalThis.window;
const originalAlert = globalThis.alert;
const originalConsoleError = console.error;
try {
  let blockedCallbackCount = 0;
  const defaultAlerts = [];
  globalThis.window = { open: () => null };
  globalThis.alert = message => defaultAlerts.push(message);

  const blockedResult = openPrintDocument({
    html: '<main>blocked</main>',
    popupMessage: 'popup blocked',
    failureMessage: 'print failed',
    logLabel: 'blocked test',
    onBlocked: () => { blockedCallbackCount += 1; },
  });
  assert.equal(blockedResult.blocked, true);
  assert.equal(blockedCallbackCount, 1);
  assert.deepEqual(defaultAlerts, [], 'Custom blocked feedback must suppress the legacy alert');

  openPrintDocument({
    html: '<main>legacy</main>',
    popupMessage: 'popup blocked',
    failureMessage: 'print failed',
    logLabel: 'legacy blocked test',
  });
  assert.deepEqual(defaultAlerts, ['popup blocked'], 'Other PDF routes must retain the legacy blocked alert');

  let failureCallbackCount = 0;
  const popup = {
    addEventListener() {},
    document: { write() {}, close() {} },
    focus() {},
    print() { throw new Error('simulated print failure'); },
  };
  globalThis.window = {
    open: () => popup,
    setTimeout: () => 1,
  };
  console.error = () => {};
  const failureResult = openPrintDocument({
    html: '<main>failure</main>',
    popupMessage: 'popup blocked',
    failureMessage: 'print failed',
    logLabel: 'failure test',
    onFailure: () => { failureCallbackCount += 1; },
  });
  failureResult.printOnce();
  assert.equal(failureResult.blocked, false);
  assert.equal(failureCallbackCount, 1);
} finally {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalAlert === undefined) delete globalThis.alert;
  else globalThis.alert = originalAlert;
  console.error = originalConsoleError;
}

assertIncludes(dialogCss, [
  '.floor-export-modal--mobile-flow',
  'grid-template-rows: auto auto minmax(0, 1fr) auto',
  'overflow-x: hidden',
  'overflow-y: auto',
  '.floor-export-modal__preview-scroll',
  '.floor-export-modal--mobile-flow [hidden]',
  'display: none',
  'overflow-x: auto',
  'overflow-y: hidden',
  'overscroll-behavior-x: contain',
  '-webkit-overflow-scrolling: touch',
  "input[type='range']",
  'min-height: 44px',
  'min-width: 44px',
  'gap: var(--space-2)',
  'env(safe-area-inset-top)',
  'var(--mobile-visual-viewport-height, 100dvh)',
], 'Compact modal must own one vertical scroller, isolate preview x-scroll, and retain touch/safe-area contracts');
const mobileFlowRule = extractBlock(dialogCss, '.floor-export-modal--mobile-flow {');
assert.ok(
  mobileFlowRule.indexOf('inset: auto') < mobileFlowRule.indexOf('top: var(--mobile-visual-viewport-offset-top, 0px)')
    && mobileFlowRule.indexOf('top: var(--mobile-visual-viewport-offset-top, 0px)') < mobileFlowRule.indexOf('left: var(--mobile-visual-viewport-offset-left, 0px)'),
  'The inset shorthand must precede Visual Viewport top/left so short coarse landscape does not reset the offsets'
);
const mobileMedia = extractBlock(dialogCss, '@media (width <= 760px)');
assertIncludes(mobileMedia, [
  '.floor-export-modal--mobile-flow',
  'width: var(--mobile-visual-viewport-width, 100vw)',
  'height: var(--mobile-visual-viewport-height, 100dvh)',
], 'The mobile flow must keep the exact 760/761 workspace boundary');
const shortLandscapeMedia = extractBlock(dialogCss, '@media (max-height: 500px) and (pointer: coarse)');
assertIncludes(shortLandscapeMedia, [
  '.floor-export-modal--mobile-flow .floor-export-modal__header',
  '.floor-export-modal--mobile-flow .floor-export-modal__footer',
  '.floor-export-modal--mobile-flow .floor-export-modal__body',
], 'Short coarse-pointer landscape must preserve compact header, footer, and body sizing');

const actionCases = [
  [{ mode: 'pdf' }, { disabled: true, label: '請先產生預覽' }],
  [{ mode: 'pdf', hasPreview: true, isStale: true }, { disabled: true, label: '請重新產生預覽' }],
  [{ mode: 'png', hasPreview: true, isExporting: true }, { disabled: true, label: '正在產生 PNG…' }],
  [{ mode: 'pdf', hasPreview: true }, { disabled: false, label: '開啟列印畫面' }],
  [{ mode: 'png', hasPreview: true }, { disabled: false, label: '下載 PNG' }],
  [{ mode: 'svg', hasPreview: true }, { disabled: false, label: '下載 SVG' }],
  [{ mode: 'pdf', hasPreview: true, hasWarnings: true }, { disabled: false, label: '仍要開啟列印畫面' }],
  [{ mode: 'png', hasPreview: true, hasWarnings: true, hasError: true }, { disabled: false, label: '重試下載 PNG' }],
];
for (const [input, expected] of actionCases) {
  assert.deepEqual(resolveFloorExportActionState(input), expected);
}

const alignedModel = {
  layoutMode: 'aligned-grid',
  effectiveContentOffsetY: 5,
  contentFrame: { x: 0, y: 0, width: 100, height: 100 },
  manualAdjustmentFrame: { x: 0, y: 0, width: 100, height: 100 },
  tables: [{
    id: 'table-1',
    label: '1桌',
    printPosition: { centerX: 50, centerY: 55, seatOrbitRadius: 10 },
    seatLabels: [{
      guestId: 'guest-1',
      guestName: '王小明',
      labelBox: { x: 20, y: 15, width: 10, height: 5 },
    }],
  }],
  venueElements: [{
    id: 'venue-1',
    label: '入口',
    printBox: { x: 5, y: 20, width: 12, height: 8 },
  }],
};
const targets = listFloorDesignAdjustmentTargets(alignedModel);
assert.deepEqual(targets.labels.map(target => target.id), ['guest-1']);
assert.deepEqual(targets.tables.map(target => target.id), ['table-1']);
assert.deepEqual(targets.venues.map(target => target.id), ['venue-1']);
assert.deepEqual(
  nudgeFloorDesignAdjustment(alignedModel, { type: 'label', id: 'guest-1' }, { x: 0, y: -1 }).overridePoint,
  { x: 20, y: 14 },
  'Label nudge must move exactly 1mm in visible print coordinates'
);
assert.deepEqual(
  nudgeFloorDesignAdjustment(alignedModel, { type: 'venue', id: 'venue-1' }, { x: 1, y: 0 }).overridePoint,
  { x: 6, y: 20 },
  'Venue nudge must move exactly 1mm in visible print coordinates'
);
const tableNudge = nudgeFloorDesignAdjustment(
  alignedModel,
  { type: 'table', id: 'table-1' },
  { x: 0, y: 1 }
);
assert.deepEqual(tableNudge.overridePoint, { x: 40, y: 41 }, 'Stored table Y must remove the effective content offset');
assert.deepEqual(tableNudge.visiblePoint, { x: 40, y: 46 }, 'Visible table Y must move exactly 1mm');
assert.equal(
  canNudgeFloorDesignAdjustment(
    { ...alignedModel, tables: [{ ...alignedModel.tables[0], printPosition: { centerX: 10, centerY: 15, seatOrbitRadius: 10 } }] },
    { type: 'table', id: 'table-1' },
    { x: -1, y: 0 }
  ),
  false,
  'Nudge controls must disable at the clamped frame edge'
);
const sourcePositionModel = { ...alignedModel, layoutMode: 'source-position' };
assert.deepEqual(listFloorDesignAdjustmentTargets(sourcePositionModel).tables, []);
assert.equal(
  nudgeFloorDesignAdjustment(sourcePositionModel, { type: 'table', id: 'table-1' }, { x: 1, y: 0 }),
  null,
  'Source-position mode must not expose table overrides'
);

const offsetNudgeState = {
  guests: [],
  tables: [
    { id: 't1', label: '1桌', seats: 10, guestIds: [], type: 'round' },
    { id: 't2', label: '2桌', seats: 10, guestIds: [], type: 'round' },
  ],
  tablePositions: {
    t1: { x: 800, y: 900 },
    t2: { x: 200, y: 200 },
  },
  unassignedGuestIds: [],
  partyRows: [],
};
const offsetNudgeOptions = {
  layoutMode: 'aligned-grid',
  contentOffsetY: 40,
};
const offsetNudgeBase = buildFloorDesignLayoutModel(offsetNudgeState, offsetNudgeOptions);
const offsetNudgeStorageKey = buildFloorDesignTableOverrideStorageKey(offsetNudgeBase.baseLayoutSignature);
const offsetNudgeTable = offsetNudgeBase.tables.find(table => table.id === 't1');
const offsetNudgeRadius = offsetNudgeTable.printPosition.seatOrbitRadius;
const bottomOverride = {
  x: offsetNudgeTable.printPosition.centerX - offsetNudgeRadius,
  y: offsetNudgeBase.contentFrame.y + offsetNudgeBase.contentFrame.height - offsetNudgeRadius * 2,
};
const bottomClampedModel = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: { t1: bottomOverride },
});
assert.ok(
  bottomClampedModel.effectiveContentOffsetY < offsetNudgeOptions.contentOffsetY,
  'A persisted bottom override must retain the legacy capped-offset layout semantics'
);
assert.equal(
  canNudgeFloorDesignAdjustment(
    bottomClampedModel,
    { type: 'table', id: 't1' },
    { x: 0, y: -1 },
    { requestedContentOffsetY: offsetNudgeOptions.contentOffsetY }
  ),
  false,
  'The unique offset-limiting table must disable an upward nudge that the rebuild would cancel'
);
assert.equal(
  canNudgeFloorDesignAdjustment(
    bottomClampedModel,
    { type: 'table', id: 't1' },
    { x: 0, y: 1 },
    { requestedContentOffsetY: offsetNudgeOptions.contentOffsetY }
  ),
  false,
  'The down control must disable when the visible table is already bottom-clamped'
);

const upperTableBefore = bottomClampedModel.tables.find(table => table.id === 't2');
const upperTopBefore = upperTableBefore.printPosition.centerY - upperTableBefore.printPosition.seatOrbitRadius;
const upperNudge = nudgeFloorDesignAdjustment(
  bottomClampedModel,
  { type: 'table', id: 't2' },
  { x: 0, y: -1 }
);
assert.equal(
  canNudgeFloorDesignAdjustment(
    bottomClampedModel,
    { type: 'table', id: 't2' },
    { x: 0, y: -1 },
    { requestedContentOffsetY: offsetNudgeOptions.contentOffsetY }
  ),
  true,
  'A non-limiting table must keep its exact 1mm upward nudge available'
);
const persistedUpperNudge = { t1: bottomOverride, t2: upperNudge.overridePoint };
const rebuiltUpperNudge = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: persistedUpperNudge,
});
const upperTableAfter = rebuiltUpperNudge.tables.find(table => table.id === 't2');
const upperTopAfter = upperTableAfter.printPosition.centerY - upperTableAfter.printPosition.seatOrbitRadius;
assert.ok(
  Math.abs((upperTopAfter - upperTopBefore) + 1) <= 0.001,
  `A rebuilt non-limiting table must visibly move up exactly 1mm; delta=${upperTopAfter - upperTopBefore}`
);
assert.equal(
  rebuiltUpperNudge.effectiveContentOffsetY,
  bottomClampedModel.effectiveContentOffsetY,
  'An available table nudge must not shift the global effective content offset'
);
const limitingTopAfter = rebuiltUpperNudge.tables.find(table => table.id === 't1').printPosition.centerY - offsetNudgeRadius;
const limitingTopBefore = bottomClampedModel.tables.find(table => table.id === 't1').printPosition.centerY - offsetNudgeRadius;
assert.equal(limitingTopAfter, limitingTopBefore, 'Nudging another table must not move the offset limiter');

const reopenedUpperNudge = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: persistedUpperNudge,
});
const reopenedUpperTable = reopenedUpperNudge.tables.find(table => table.id === 't2');
assert.equal(
  reopenedUpperTable.printPosition.centerY,
  upperTableAfter.printPosition.centerY,
  'Persisted table overrides must reopen at the same visible position'
);
assert.equal(offsetNudgeOptions.contentOffsetY, 40, 'Nudging must not rewrite the workspace offset setting');
assert.equal(
  buildFloorDesignTableOverrideStorageKey(
    buildFloorDesignLayoutModel(offsetNudgeState, offsetNudgeOptions).baseLayoutSignature
  ),
  offsetNudgeStorageKey,
  'Nudging must keep the existing base-layout storage key'
);

const tieOverrides = {
  t1: bottomOverride,
  t2: { ...bottomOverride, x: bottomOverride.x - offsetNudgeRadius * 3 },
};
const tiedBottomModel = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: tieOverrides,
});
assert.equal(
  canNudgeFloorDesignAdjustment(
    tiedBottomModel,
    { type: 'table', id: 't1' },
    { x: 0, y: -1 },
    { requestedContentOffsetY: offsetNudgeOptions.contentOffsetY }
  ),
  true,
  'Either table in a tied bottom pair may move up because the other keeps the effective offset stable'
);
const tiedNudge = nudgeFloorDesignAdjustment(
  tiedBottomModel,
  { type: 'table', id: 't1' },
  { x: 0, y: -1 }
);
const rebuiltTiedNudge = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: { ...tieOverrides, t1: tiedNudge.overridePoint },
});
const tiedTopBefore = tiedBottomModel.tables.find(table => table.id === 't1').printPosition.centerY - offsetNudgeRadius;
const tiedTopAfter = rebuiltTiedNudge.tables.find(table => table.id === 't1').printPosition.centerY - offsetNudgeRadius;
assert.ok(
  Math.abs((tiedTopAfter - tiedTopBefore) + 1) <= 0.001,
  'A tied bottom table must visibly move upward by exactly 1mm'
);

const nearTieModel = buildFloorDesignLayoutModel(offsetNudgeState, {
  ...offsetNudgeOptions,
  tableOverrides: {
    t1: bottomOverride,
    t2: { ...tieOverrides.t2, y: bottomOverride.y - 0.5 },
  },
});
assert.equal(
  canNudgeFloorDesignAdjustment(
    nearTieModel,
    { type: 'table', id: 't1' },
    { x: 0, y: -1 },
    { requestedContentOffsetY: offsetNudgeOptions.contentOffsetY }
  ),
  false,
  'A unique limiter less than 1mm above the next table must still disable partial movement'
);

console.log('Mobile floor export UI checks passed.');
