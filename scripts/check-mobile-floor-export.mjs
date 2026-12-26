import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSources } from './lib/read-module-sources.mjs';
import {
  FLOOR_DESIGN_PREVIEW_DRAG_THRESHOLD_PX,
  FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX,
  MAX_FLOOR_DESIGN_PREVIEW_ZOOM,
  MIN_FLOOR_DESIGN_PREVIEW_ZOOM,
  clampFloorDesignPreviewZoom,
  getFloorDesignPreviewAnchoredScroll,
  getFloorDesignPreviewDragDelta,
  getFloorDesignPreviewFitSize,
  getFloorDesignPreviewPinchAnchor,
  getFloorDesignPreviewPanScroll,
  getFloorDesignPreviewPinchZoom,
  getFloorDesignPreviewPoint,
  getFloorDesignPreviewTouchDistance,
  getFloorDesignPreviewTouchMidpoint,
  hasExceededFloorDesignPreviewDragThreshold,
  hitTestFloorDesignPreviewTargets,
  isFloorDesignPreviewTableOffsetLimited,
  listFloorDesignPreviewTargets,
  resolveFloorDesignPreviewDragCommit,
  resolveFloorDesignPreviewHit,
  resolveFloorDesignPreviewPinchEnd,
} from '../src/utils/floorDesignPreviewGestures.js';
import { resolveFloorExportActionState } from '../src/utils/floorDesignExportUi.js';
import { buildFloorDesignLayoutModel } from '../src/utils/floorDesignLayoutModel.js';
import { buildFloorDesignTableOverrideStorageKey } from '../src/utils/floorDesignTableOverrides.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], `${message}; unexpected: ${present.join(', ')}`);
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

function assertClose(actual, expected, tolerance, message) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}; expected ${expected} +/- ${tolerance}, received ${actual}`
  );
}

const appSource = readAppSources();
const dialogSource = read('src/components/FloorDesignExportModal.jsx');
const dialogCss = read('src/components/FloorDesignExportModal.css');
const exportDialogSource = read('src/components/ExportOptionsDialog.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const gestureSource = read('src/utils/floorDesignPreviewGestures.js');
const gestureHookSource = read('src/hooks/useFloorDesignPreviewGestures.js');
const svgBuilderSource = read('src/utils/floorDesignSvgBuilder.js');

// The existing three-format entry contract and the exact mobile workspace boundary stay intact.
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

// Compact preview keeps the two visible steps, canvas, zoom, one-line help, and a disclosed reset group.
assertIncludes(dialogSource, [
  "'(min-width: 761px) and (max-width: 1024px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)'",
  'mobileWorkspace || shortCoarseLandscape',
  '設定匯出版面',
  '預覽與匯出',
  'settingsStepButtonRef',
  'previewStepButtonRef',
  "target?.focus({ preventScroll: true })",
  'initialFocusRef: closeButtonRef',
  'hasWarnings: !compactFlow && hasWarnings',
  '{!compactFlow && preview && (',
  '{!compactFlow && model && (',
  '{!compactFlow && hasWarnings && (',
  '檔案已交由瀏覽器處理，請至下載項目確認。',
  "role={exportError ? 'alert' : 'status'}",
], 'Compact flow must focus visible step controls, hide persistent analysis, and keep essential status feedback');
assertExcludes(dialogSource, [
  'floor-export-modal__step-title',
  'floor-export-modal__mobile-summary',
  'floor-export-modal__mobile-adjust',
  'floor-export-adjustment-target',
  'floor-export-mobile-adjust-help',
  'NUDGE_DIRECTIONS',
  'nudgeFloorDesignAdjustment',
  'canNudgeFloorDesignAdjustment',
  'listFloorDesignAdjustmentTargets',
  '選取微調項目',
  '每按一次方向鍵移動 1 mm',
  '重設此項位置',
], 'Mobile summary, risk/nudge helpers, duplicate headings, and position controls must leave the DOM');
assertIncludes(dialogSource, [
  'id="floor-export-mobile-preview-help"',
  'className="floor-export-modal__mobile-preview-hint"',
  '可拖移：姓名、桌子、物件',
  'aria-expanded={resetMenuOpen}',
  'aria-controls="floor-export-mobile-reset-menu"',
  'id="floor-export-mobile-reset-menu"',
  'role="group"',
  '重設姓名',
  '重設桌子',
  '重設物件',
  'className="visually-hidden" role="status" aria-live="polite"',
], 'Compact preview must expose one-line teaching copy and a disclosed three-category reset surface');

assertIncludes(dialogSource, [
  'onKeyDownCapture={handleDialogKeyDownCapture}',
  "event.key !== 'Escape'",
  'event.preventDefault()',
  'event.stopPropagation()',
  'onPointerDownCapture={handleDialogPointerDownCapture}',
  'resetMenuRef.current?.contains(event.target)',
  'hidden={!resetMenuOpen}',
  'disabled={!resetMenuOpen || labelOverrideCount === 0 || isStale || isExporting}',
  'disabled={!resetMenuOpen || tableOverrideCount === 0 || isStale || isExporting}',
  'disabled={!resetMenuOpen || venueOverrideCount === 0 || isStale || isExporting}',
], 'The reset disclosure must close before the modal Escape scope and keep hidden actions out of the tab order');

assertExcludes(dialogSource, [
  'aria-haspopup="true"',
], 'The reset disclosure must not claim menu semantics for a controlled group');

const resetHandlerStart = dialogSource.indexOf('const handleResetOverrideCategory = type =>');
const resetHandlerEnd = dialogSource.indexOf('const changePreviewZoom =', resetHandlerStart);
assert.ok(resetHandlerStart >= 0 && resetHandlerEnd > resetHandlerStart, 'Reset handler block must remain inspectable');
const resetHandlerBlock = dialogSource.slice(resetHandlerStart, resetHandlerEnd);
assertIncludes(resetHandlerBlock, [
  'if (!preview || isStale || isExporting) return',
  'cancelPreviewGesture({ restoreZoom: false })',
  'selectedPreviewIdentity?.type === type',
  'clearPreviewSelection()',
  'applyLabelOverrides({})',
  'applyTableOverrides({})',
  'applyVenueOverrides({})',
  'setResetMenuOpen(false)',
  'resetMenuTriggerRef.current?.focus({ preventScroll: true })',
], 'Category reset must roll back transient gestures, preserve other categories, close, announce, and return focus');

assertExcludes(dialogSource, [
  'tableOverrides: settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID',
  'const storedTableOverrides = draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID',
  'tableOverrides: preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID',
  "activeDrag.type === 'table' && preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID",
], 'No modal data or pointer path may keep the aligned-grid-only table gate');

assertIncludes(dialogSource, [
  "import { useFloorDesignPreviewGestures } from '../hooks/useFloorDesignPreviewGestures'",
  'findFloorDesignPreviewTarget',
  'getFloorDesignPreviewFitSize',
  'const previewViewportRef = useRef(null)',
  'const [previewFitSize, setPreviewFitSize] = useState({ width: 0, height: 0 })',
  'const handleMobileGestureCommit = ({ type, id, overridePoint }) =>',
  'bind: previewGestureBind',
  'cancelGesture: cancelPreviewGesture',
  'resetViewport: resetPreviewViewport',
  '} = useFloorDesignPreviewGestures({',
  "mobileStep === 'preview'",
  '&& Boolean(preview)',
  '&& !isStale',
  '&& !isExporting',
  'viewportRef: previewViewportRef',
  'paperRef: previewPaperRef',
  'onCommit: handleMobileGestureCommit',
  'onBoundary: handlePreviewBoundary',
  'const observer = typeof ResizeObserver ===',
  '? new ResizeObserver(scheduleFitSize)',
  'const scheduleFitSize = () =>',
  'window.requestAnimationFrame(() =>',
  'viewportWidth: rect.width || viewport.clientWidth',
  'viewportHeight: rect.height || viewport.clientHeight',
  'window.cancelAnimationFrame(fitFrame)',
  'pageWidth: previewPageWidth',
  'pageHeight: previewPageHeight',
  "'--floor-preview-paper-width': `${compactPaperWidth}px`",
  "'--floor-preview-paper-height': `${compactPaperHeight}px`",
  'ref={previewViewportRef}',
  '{...previewGestureBind}',
], 'Modal must wire the dedicated gesture hook and ResizeObserver fit geometry into the live preview viewport');

const mobileCommitStart = dialogSource.indexOf('const handleMobileGestureCommit =');
const mobileCommitEnd = dialogSource.indexOf('const handlePreviewBoundary =', mobileCommitStart);
assert.ok(mobileCommitStart >= 0 && mobileCommitEnd > mobileCommitStart, 'Mobile commit block must remain inspectable');
const mobileCommitBlock = dialogSource.slice(mobileCommitStart, mobileCommitEnd);
assertIncludes(mobileCommitBlock, [
  "type === 'label'",
  'applyLabelOverrides({',
  "type === 'venue'",
  'applyVenueOverrides({',
  "type === 'table'",
  'applyTableOverrides({',
], 'A completed touch drag must reuse the three existing override persistence paths');
assertExcludes(mobileCommitBlock, [
  'setPreview(',
  'setDraftSettings(',
  'onSettingsChange(',
], 'Gesture commit routing must not create a second preview/settings data flow');

const fitObserverBlock = extractBlock(dialogSource, 'const updateFitSize = () =>');
assertIncludes(fitObserverBlock, [
  'viewport.getBoundingClientRect()',
  'getFloorDesignPreviewFitSize({',
  'maxWidth: 560',
  'setPreviewFitSize(current =>',
], 'Fit measurements must derive from the actual remaining preview-stage geometry');
const generatePreviewBlock = extractBlock(dialogSource, 'const handleGeneratePreview = () =>');
assertIncludes(generatePreviewBlock, [
  'cancelPreviewGesture({ restoreZoom: false })',
  'clearPreviewSelection()',
  'setPreviewZoom(1)',
], 'Generating or replacing a preview must roll back transient work and return to complete fit');
const exportBlock = extractBlock(dialogSource, 'const handleExport = () =>');
assertIncludes(exportBlock, [
  'cancelPreviewGesture({ restoreZoom: false })',
], 'Starting a final export must roll back any uncommitted preview transform');
const returnBlock = extractBlock(dialogSource, 'const handleReturnToAdjust = () =>');
assertIncludes(returnBlock, [
  'cancelPreviewGesture({ restoreZoom: false })',
  "goToMobileStep('settings')",
], 'Returning to settings must cancel the active preview gesture');
assertIncludes(dialogSource, [
  'onClick={compactFlow ? resetPreviewViewport : () => setPreviewZoom(1)}',
  "{compactFlow ? '完整' : '重置'}",
  '此桌已到版面邊界',
  'className="floor-export-modal__gesture-status" role="status" aria-live="polite"',
], 'Complete-fit reset and the brief boundary-only status must be available without a warning card');

// Mobile warnings do not change the main CTA, while the desktop action contract remains available.
const actionCases = [
  [{ mode: 'pdf' }, { disabled: true, label: '請先產生預覽' }],
  [{ mode: 'pdf', hasPreview: true, isStale: true }, { disabled: true, label: '請重新產生預覽' }],
  [{ mode: 'png', hasPreview: true, isExporting: true }, { disabled: true, label: '正在產生 PNG…' }],
  [{ mode: 'pdf', hasPreview: true }, { disabled: false, label: '開啟列印畫面' }],
  [{ mode: 'png', hasPreview: true }, { disabled: false, label: '下載 PNG' }],
  [{ mode: 'svg', hasPreview: true }, { disabled: false, label: '下載 SVG' }],
  [{ mode: 'pdf', hasPreview: true, hasWarnings: true }, { disabled: false, label: '仍要開啟列印畫面' }],
  [{ mode: 'png', hasPreview: true, hasError: true }, { disabled: false, label: '重試下載 PNG' }],
];
for (const [input, expected] of actionCases) {
  assert.deepEqual(resolveFloorExportActionState(input), expected);
}

// Fit size is explicit pixel geometry: 100% means the complete A4 page is visible.
assert.equal(MIN_FLOOR_DESIGN_PREVIEW_ZOOM, 1);
assert.equal(MAX_FLOOR_DESIGN_PREVIEW_ZOOM, 2.5);
assert.equal(FLOOR_DESIGN_PREVIEW_DRAG_THRESHOLD_PX, 6);
assert.equal(FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX, 22);
const fitCases = [
  [{ viewportWidth: 343, viewportHeight: 500 }, { width: 343, height: 485.1 }],
  [{ viewportWidth: 700, viewportHeight: 260 }, { width: 183.838, height: 260 }],
  [{ viewportWidth: 1000, viewportHeight: 1000 }, { width: 560, height: 792 }],
  [{ viewportWidth: 320, viewportHeight: 200 }, { width: 141.414, height: 200 }],
  [{ viewportWidth: 360, viewportHeight: 520, padding: 8 }, { width: 344, height: 486.514 }],
];
for (const [input, expected] of fitCases) {
  const size = getFloorDesignPreviewFitSize({ ...input, pageWidth: 210, pageHeight: 297 });
  assertClose(size.width, expected.width, 0.001, 'Fit width must obey the available preview stage');
  assertClose(size.height, expected.height, 0.001, 'Fit height must obey the available preview stage');
  assert.ok(size.width <= (input.viewportWidth - (input.padding ?? 0) * 2) + 0.001);
  assert.ok(size.height <= (input.viewportHeight - (input.padding ?? 0) * 2) + 0.001);
  assertClose(size.width / size.height, 210 / 297, 0.00001, 'Fit paper must preserve the A4 ratio');
}
assert.deepEqual(
  getFloorDesignPreviewFitSize({ viewportWidth: 0, viewportHeight: 0 }),
  { width: 0, height: 0, aspectRatio: 210 / 297, pageScale: 0 },
  'An unmeasured stage must not synthesize a scrollable paper size'
);
assert.equal(clampFloorDesignPreviewZoom(0.5), 1);
assert.equal(clampFloorDesignPreviewZoom(1.5), 1.5);
assert.equal(clampFloorDesignPreviewZoom(4), 2.5);

const a4PaperRect = { left: 10, top: 20, width: 420, height: 594 };
assert.deepEqual(getFloorDesignPreviewPoint({
  clientPoint: { x: 220, y: 317 },
  paperRect: a4PaperRect,
  page: { width: 210, height: 297 },
}), { x: 105, y: 148.5 }, 'Client coordinates must map to A4 coordinates without relying on CSS mm sizing');
assert.deepEqual(getFloorDesignPreviewDragDelta({
  startPoint: { x: 100, y: 100 },
  currentPoint: { x: 112, y: 94 },
  paperRect: a4PaperRect,
  page: { width: 210, height: 297 },
}), { x: 6, y: -3 }, 'Drag delta must remain stable when the preview is scaled');

// Selection-first hit testing uses exact SVG ancestry first and a 22 CSS-pixel nearest fallback.
const alignedModel = {
  layoutMode: 'aligned-grid',
  page: { width: 210, height: 297 },
  effectiveContentOffsetY: 5,
  contentFrame: { x: 0, y: 0, width: 100, height: 100 },
  manualAdjustmentFrame: { x: 0, y: 5, width: 100, height: 90 },
  tables: [
    {
      id: 'table-1',
      label: '1桌',
      printPosition: { centerX: 45, centerY: 50, seatOrbitRadius: 10 },
      seatLabels: [{
        guestId: 'guest-1',
        guestName: '王小明',
        labelBox: { x: 40, y: 40, width: 10, height: 6 },
      }],
    },
    {
      id: 'table-2',
      label: '2桌',
      printPosition: { centerX: 80, centerY: 30, seatOrbitRadius: 8 },
      seatLabels: [],
    },
  ],
  venueElements: [{
    id: 'venue-1',
    label: '入口',
    printBox: { x: 38, y: 38, width: 16, height: 12 },
  }],
};
const previewTargets = listFloorDesignPreviewTargets(alignedModel);
assert.deepEqual(previewTargets.map(target => `${target.type}:${target.id}`), [
  'label:guest-1',
  'venue:venue-1',
  'table:table-1',
  'table:table-2',
]);
const exactVenue = resolveFloorDesignPreviewHit({
  layoutModel: alignedModel,
  exactTarget: { type: 'venue', id: 'venue-1' },
  point: { x: 45, y: 44 },
  paperRect: a4PaperRect,
});
assert.equal(exactVenue.type, 'venue', 'Exact SVG ancestry must win even when target boxes overlap');
assert.equal(exactVenue.exact, true);
const priorityFallback = resolveFloorDesignPreviewHit({
  layoutModel: alignedModel,
  point: { x: 45, y: 44 },
  paperRect: a4PaperRect,
});
assert.equal(priorityFallback.type, 'label', 'Nearest fallback priority must be name, venue, then table');
assert.equal(priorityFallback.exact, false);

const edgeTarget = [{
  type: 'venue',
  id: 'edge',
  box: { x: 0, y: 0, width: 10, height: 10 },
}];
assert.equal(hitTestFloorDesignPreviewTargets({
  targets: edgeTarget,
  point: { x: 20.9, y: 5 },
  paperRect: a4PaperRect,
  page: alignedModel.page,
})?.id, 'edge', 'A target 21.8 CSS pixels away must remain touchable');
assert.equal(hitTestFloorDesignPreviewTargets({
  targets: edgeTarget,
  point: { x: 21.1, y: 5 },
  paperRect: a4PaperRect,
  page: alignedModel.page,
}), null, 'A target beyond the 22 CSS-pixel tolerance must not be selected');

const sourcePositionModel = { ...alignedModel, layoutMode: 'source-position' };
const exactSourceTable = resolveFloorDesignPreviewHit({
  layoutModel: sourcePositionModel,
  exactTarget: { type: 'table', id: 'table-1' },
  point: { x: 45, y: 50 },
  paperRect: a4PaperRect,
});
assert.equal(exactSourceTable.draggable, true, 'Source-position tables must be selectable and draggable');
assert.equal(
  listFloorDesignPreviewTargets(sourcePositionModel)
    .filter(target => target.type === 'table')
    .every(target => target.draggable),
  true,
  'Every source-position table target must share the draggable contract'
);
const sourceTableCommit = resolveFloorDesignPreviewDragCommit({
  layoutModel: sourcePositionModel,
  selection: exactSourceTable,
  delta: { x: 5, y: 5 },
  requestedContentOffsetY: 5,
});
assert.deepEqual(sourceTableCommit?.overridePoint, { x: 40, y: 40 });
assert.deepEqual(sourceTableCommit?.visiblePoint, { x: 40, y: 45 });
assert.deepEqual(sourceTableCommit?.appliedDelta, { x: 5, y: 5 });

// The six-pixel threshold is measured in client pixels; the same gesture becomes a drag only after it.
assert.equal(hasExceededFloorDesignPreviewDragThreshold({ x: 0, y: 0 }, { x: 3, y: 4 }), false);
assert.equal(hasExceededFloorDesignPreviewDragThreshold({ x: 0, y: 0 }, { x: 6, y: 0 }), false);
assert.equal(hasExceededFloorDesignPreviewDragThreshold({ x: 0, y: 0 }, { x: 5, y: 5 }), true);

// Drag commit geometry clamps each object class and preserves legacy stored table Y semantics.
const labelTopLeft = resolveFloorDesignPreviewDragCommit({
  layoutModel: alignedModel,
  selection: { type: 'label', id: 'guest-1' },
  delta: { x: -100, y: -100 },
  requestedContentOffsetY: 5,
});
assert.deepEqual(labelTopLeft.overridePoint, { x: 0, y: 10 });
assert.deepEqual(labelTopLeft.blocked, { x: true, y: true });
const labelBottomRight = resolveFloorDesignPreviewDragCommit({
  layoutModel: alignedModel,
  selection: { type: 'label', id: 'guest-1' },
  delta: { x: 100, y: 100 },
  requestedContentOffsetY: 5,
});
assert.deepEqual(labelBottomRight.overridePoint, { x: 90, y: 94 });
const venueBottomRight = resolveFloorDesignPreviewDragCommit({
  layoutModel: alignedModel,
  selection: { type: 'venue', id: 'venue-1' },
  delta: { x: 100, y: 100 },
  requestedContentOffsetY: 5,
});
assert.deepEqual(venueBottomRight.overridePoint, { x: 84, y: 88 });
const tableCommit = resolveFloorDesignPreviewDragCommit({
  layoutModel: alignedModel,
  selection: { type: 'table', id: 'table-1' },
  delta: { x: 10, y: 6 },
  requestedContentOffsetY: 5,
});
assert.deepEqual(tableCommit.overridePoint, { x: 45, y: 41 });
assert.deepEqual(tableCommit.visiblePoint, { x: 45, y: 46 });
assert.deepEqual(tableCommit.appliedDelta, { x: 10, y: 6 });

// A capped global offset rejects only the ineffective table Y component and never creates a no-op write.
const offsetState = {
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
const offsetStateSnapshot = JSON.stringify(offsetState);
const offsetOptions = { layoutMode: 'aligned-grid', contentOffsetY: 40 };
const offsetBase = buildFloorDesignLayoutModel(offsetState, offsetOptions);
const offsetStorageKey = buildFloorDesignTableOverrideStorageKey(offsetBase.baseLayoutSignature);
const limitingTable = offsetBase.tables.find(table => table.id === 't1');
const limitingRadius = limitingTable.printPosition.seatOrbitRadius;
const bottomOverride = {
  x: limitingTable.printPosition.centerX - limitingRadius,
  y: offsetBase.contentFrame.y + offsetBase.contentFrame.height - limitingRadius * 2,
};
const bottomClampedModel = buildFloorDesignLayoutModel(offsetState, {
  ...offsetOptions,
  tableOverrides: { t1: bottomOverride },
});
assert.ok(bottomClampedModel.effectiveContentOffsetY < offsetOptions.contentOffsetY);
assert.equal(isFloorDesignPreviewTableOffsetLimited(
  bottomClampedModel,
  { type: 'table', id: 't1' },
  { x: 0, y: -1 },
  { requestedContentOffsetY: offsetOptions.contentOffsetY }
), true);
const rejectedVertical = resolveFloorDesignPreviewDragCommit({
  layoutModel: bottomClampedModel,
  selection: { type: 'table', id: 't1' },
  delta: { x: 0, y: -1 },
  requestedContentOffsetY: offsetOptions.contentOffsetY,
});
assert.equal(rejectedVertical.didMove, false, 'A fully cancelled vertical drag must not persist');
assert.deepEqual(rejectedVertical.appliedDelta, { x: 0, y: 0 });
assert.deepEqual(rejectedVertical.blocked, { x: false, y: true });
const mixedLimitedDrag = resolveFloorDesignPreviewDragCommit({
  layoutModel: bottomClampedModel,
  selection: { type: 'table', id: 't1' },
  delta: { x: -2, y: -1 },
  requestedContentOffsetY: offsetOptions.contentOffsetY,
});
assert.equal(mixedLimitedDrag.didMove, true);
assert.deepEqual(mixedLimitedDrag.appliedDelta, { x: -2, y: 0 }, 'A valid X component must survive a capped Y component');
assert.deepEqual(mixedLimitedDrag.blocked, { x: false, y: true });
const nonLimiterDrag = resolveFloorDesignPreviewDragCommit({
  layoutModel: bottomClampedModel,
  selection: { type: 'table', id: 't2' },
  delta: { x: 0, y: -1 },
  requestedContentOffsetY: offsetOptions.contentOffsetY,
});
assert.deepEqual(nonLimiterDrag.appliedDelta, { x: 0, y: -1 }, 'A non-limiting table must retain its requested Y movement');

const tiedBottomModel = buildFloorDesignLayoutModel(offsetState, {
  ...offsetOptions,
  tableOverrides: {
    t1: bottomOverride,
    t2: { ...bottomOverride, x: bottomOverride.x - limitingRadius * 3 },
  },
});
assert.equal(isFloorDesignPreviewTableOffsetLimited(
  tiedBottomModel,
  { type: 'table', id: 't1' },
  { x: 0, y: -1 },
  { requestedContentOffsetY: offsetOptions.contentOffsetY }
), false, 'Either table in a bottom tie may move while the other retains the global cap');
const nearTieModel = buildFloorDesignLayoutModel(offsetState, {
  ...offsetOptions,
  tableOverrides: {
    t1: bottomOverride,
    t2: { ...bottomOverride, x: bottomOverride.x - limitingRadius * 3, y: bottomOverride.y - 0.5 },
  },
});
assert.equal(isFloorDesignPreviewTableOffsetLimited(
  nearTieModel,
  { type: 'table', id: 't1' },
  { x: 0, y: -1 },
  { requestedContentOffsetY: offsetOptions.contentOffsetY }
), true, 'A unique limiter only 0.5mm below the next table must still reject partial movement');
assert.equal(offsetOptions.contentOffsetY, 40, 'Direct preview gestures must not rewrite workspace settings');
assert.equal(JSON.stringify(offsetState), offsetStateSnapshot, 'Gesture calculations must not mutate seating state');
assert.equal(buildFloorDesignTableOverrideStorageKey(
  buildFloorDesignLayoutModel(offsetState, offsetOptions).baseLayoutSignature
), offsetStorageKey, 'Direct preview gestures must preserve the existing base-layout storage key');

// Blank pan and midpoint-anchored pinch remain isolated to the preview viewport.
assert.equal(getFloorDesignPreviewTouchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
assert.deepEqual(getFloorDesignPreviewTouchMidpoint({ x: 10, y: 20 }, { x: 30, y: 40 }), { x: 20, y: 30 });
assert.equal(getFloorDesignPreviewPinchZoom({ startZoom: 1, startDistance: 100, currentDistance: 180 }), 1.8);
assert.equal(getFloorDesignPreviewPinchZoom({ startZoom: 1, startDistance: 100, currentDistance: 300 }), 2.5);
assert.equal(getFloorDesignPreviewPinchZoom({ startZoom: 2, startDistance: 100, currentDistance: 25 }), 1);
const pinchAnchor = getFloorDesignPreviewPinchAnchor({
  midpoint: { x: 150, y: 250 },
  paperRect: { left: 50, top: 100, width: 200, height: 300 },
});
assert.deepEqual(pinchAnchor, { xRatio: 0.5, yRatio: 0.5 });
assert.deepEqual(getFloorDesignPreviewAnchoredScroll({
  anchor: pinchAnchor,
  midpoint: { x: 150, y: 250 },
  paperRect: { left: 20, top: 30, width: 400, height: 600 },
  currentScroll: { left: 40, top: 60 },
}), { left: 110, top: 140 }, 'Pinch midpoint must remain anchored after the paper resizes');
assert.deepEqual(getFloorDesignPreviewPanScroll({
  startScroll: { left: 120, top: 80 },
  startPoint: { x: 90, y: 100 },
  currentPoint: { x: 60, y: 125 },
}), { left: 150, top: 55 }, 'Blank one-finger movement must pan only the preview viewport');
assert.deepEqual(resolveFloorDesignPreviewPinchEnd({
  cancelled: true,
  startZoom: 1.25,
  lastZoom: 1.75,
  startScroll: { left: 40, top: 60 },
}), { zoom: 1.25, scroll: { left: 40, top: 60 } }, 'Cancelled pinch must restore its starting zoom and scroll');
assert.deepEqual(resolveFloorDesignPreviewPinchEnd({
  cancelled: false,
  startZoom: 1.25,
  lastZoom: 1.75,
  startScroll: { left: 40, top: 60 },
}), { zoom: 1.75, scroll: null }, 'Completed pinch must commit its final zoom');

assertIncludes(gestureSource, [
  'export function getFloorDesignPreviewFitSize',
  'export function resolveFloorDesignPreviewHit',
  'export function resolveFloorDesignPreviewDragCommit',
  'export function getFloorDesignPreviewPinchAnchor',
  'export function getFloorDesignPreviewAnchoredScroll',
], 'Preview fit, hit, drag, and pinch rules must remain directly testable pure functions');
assertIncludes(gestureHookSource, [
  'pointerMapRef',
  'requestAnimationFrame',
  "mode: target.draggable ? 'object-pending' : 'object-locked'",
  "gesture.mode = 'dragging'",
  'selectTarget(target, targetNode)',
  'restoreTransient()',
  'startPinch()',
  'schedulePan(gesture, currentPoint)',
  'schedulePinch(gesture, nextZoom, midpoint)',
  'onPointerDownCapture',
  'onPointerMoveCapture',
  'onPointerUpCapture',
  'onPointerCancelCapture',
  'onLostPointerCapture',
], 'Dedicated preview hook must implement selection-first drag, blank pan, pinch, and cancellation');
const pointerMoveBlock = extractBlock(gestureHookSource, 'const handlePointerMoveCapture = useCallback(event =>');
assertExcludes(pointerMoveBlock, [
  'onCommitRef.current',
  'persistFloorDesign',
  'setLabelOverrides',
  'setVenueOverrides',
  'setTableOverrides',
], 'Pointer move must only preview refs/DOM work and never persist or rebuild the SVG');
const finishGestureBlock = extractBlock(gestureHookSource, 'const finishCurrentGesture = useCallback(event =>');
assertIncludes(finishGestureBlock, [
  "gesture.mode === 'dragging'",
  'restoreTransient()',
  'if (resolution?.didMove)',
  'onCommitRef.current?.({',
  'onBoundaryRef.current?.(resolution)',
  'onZoomCommitRef.current?.(resolution.zoom)',
], 'Pointer up must restore the temporary transform and commit an effective drag once');
assert.equal(
  (gestureHookSource.match(/onCommitRef\.current\?\.\(/g) ?? []).length,
  1,
  'The hook must have exactly one persisted drag callback site'
);
const startPinchBlock = extractBlock(gestureHookSource, 'const startPinch = useCallback(() =>');
assert.ok(
  startPinchBlock.indexOf('restoreTransient()') < startPinchBlock.indexOf("mode: 'pinch'"),
  'A second pointer must roll back an uncommitted object transform before pinch starts'
);
const cancelGestureStart = gestureHookSource.indexOf('const cancelGesture = useCallback');
const cancelGestureEnd = gestureHookSource.indexOf('const scheduleTransient = useCallback', cancelGestureStart);
assert.ok(cancelGestureStart >= 0 && cancelGestureEnd > cancelGestureStart, 'Cancellation block must remain inspectable');
const cancelGestureBlock = gestureHookSource.slice(cancelGestureStart, cancelGestureEnd);
assertIncludes(cancelGestureBlock, [
  'restoreTransient()',
  'restorePinch(gesture)',
  'pointerMapRef.current.clear()',
], 'Pointer cancellation must roll back transient drag and pinch state');
assertIncludes(gestureHookSource, [
  'if (!enabled) cancelGesture({ updateStatus: false })',
  'cancelGesture({ restoreZoom: false, updateStatus: false })',
], 'Step changes, stale previews, exports, and unmount must expose one cancellation path');

// Compact CSS owns the only preview overflow and gives Safari explicit dimensions from gesture start.
assertIncludes(dialogCss, [
  '.floor-export-modal--mobile-flow',
  'grid-template-rows: auto auto minmax(0, 1fr) auto',
  "[data-floor-export-step='preview'] .floor-export-modal__body",
  'overflow: hidden',
  '.floor-export-modal__preview-scroll',
  'overflow: auto',
  'overscroll-behavior: contain',
  'touch-action: none',
  'user-select: none',
  '-webkit-touch-callout: none',
  '.floor-export-modal__preview-canvas',
  'width: var(--floor-preview-paper-width, 0px)',
  'height: var(--floor-preview-paper-height, 0px)',
  '.floor-export-modal--mobile-flow .floor-export-modal__paper svg',
  'width: 100%',
  'height: 100%',
  'min-height: 44px',
  'min-width: 44px',
  'gap: var(--space-2)',
  '.floor-export-modal__mobile-preview-hint',
  '.floor-export-modal__reset-menu',
  '.floor-export-modal__reset-panel',
  'grid-template-columns: repeat(3, minmax(0, 1fr))',
  'env(safe-area-inset-top)',
  'var(--mobile-visual-viewport-height, 100dvh)',
], 'Compact preview must use explicit A4 pixels, one two-axis viewport, safe areas, and 44px controls');

const mobileHintRule = extractBlock(dialogCss, '.floor-export-modal--mobile-flow .floor-export-modal__mobile-preview-hint {');
assertIncludes(mobileHintRule, [
  'font-size: var(--text-xs)',
  'line-height: 16px',
  'white-space: nowrap',
  'text-overflow: ellipsis',
], 'Mobile teaching copy must stay a single compact line');
const resetPanelRule = extractBlock(dialogCss, '.floor-export-modal--mobile-flow .floor-export-modal__reset-panel {');
assertIncludes(resetPanelRule, [
  'position: absolute',
  'z-index: 8',
  'grid-template-columns: repeat(3, minmax(0, 1fr))',
  'gap: var(--space-2)',
  'width: min(320px, 100%)',
], 'Reset actions must overlay the preview instead of creating another grid row');
assertIncludes(dialogCss, [
  '.floor-export-modal__reset-menu {',
  'position: static',
  '.floor-export-modal__reset-panel[hidden]',
  'display: none',
], 'The closed reset disclosure must be hidden and the open panel must anchor to the full toolbar');
assertIncludes(dialogCss, [
  '@supports (-webkit-touch-callout: none)',
  '.floor-export-modal--mobile-flow .floor-export-modal__paper .wfp-design-couple-name',
  'transform: translateY(3.5px)',
], 'Only the Safari mobile inline preview may compensate the couple-name baseline');
assertIncludes(svgBuilderSource, [
  '.wfp-design-couple-name {',
  'dominant-baseline: central',
], 'The canonical SVG couple-name baseline must remain unchanged');
assertExcludes(svgBuilderSource, [
  'translateY(3.5px)',
], 'Safari compensation must not leak into PDF, PNG, SVG, or desktop artifacts');
assertExcludes(dialogCss, [
  '.floor-export-modal__mobile-summary',
  '.floor-export-modal__mobile-adjust',
  '.floor-export-modal__nudge',
  '.floor-export-modal__selected-position',
  '.floor-export-modal__reset-selected',
], 'Removed mobile nudge surfaces must not leave dead CSS');
const mobileFlowRule = extractBlock(dialogCss, '.floor-export-modal--mobile-flow {');
assert.ok(
  mobileFlowRule.indexOf('inset: auto') < mobileFlowRule.indexOf('top: var(--mobile-visual-viewport-offset-top, 0px)')
    && mobileFlowRule.indexOf('top: var(--mobile-visual-viewport-offset-top, 0px)') < mobileFlowRule.indexOf('left: var(--mobile-visual-viewport-offset-left, 0px)'),
  'Visual Viewport top/left offsets must survive the inset reset'
);
const mobileMedia = extractBlock(dialogCss, '@media (width <= 760px)');
assertIncludes(mobileMedia, [
  '.floor-export-modal--mobile-flow',
  'width: var(--mobile-visual-viewport-width, 100vw)',
  'height: var(--mobile-visual-viewport-height, 100dvh)',
], 'The compact workspace must keep the exact 760/761 boundary');
const shortLandscapeMedia = extractBlock(dialogCss, '@media (max-height: 500px) and (pointer: coarse)');
const compactPreviewRule = extractBlock(dialogCss, '.floor-export-modal--mobile-flow .floor-export-modal__preview {');
assertIncludes(compactPreviewRule, [
  'position: relative',
], 'The compact preview must anchor its floating landscape toolbar');
assertIncludes(shortLandscapeMedia, [
  "[data-floor-export-step='preview'] .floor-export-modal__preview-toolbar",
  'position: absolute',
  'right: var(--space-2)',
  "[data-floor-export-step='preview'] .floor-export-modal__preview-scroll",
  'grid-row: 1',
], 'Short coarse landscape must float zoom controls without consuming preview height');

// Desktop retains its warning/manual surfaces and its existing direct mouse drag path.
assertIncludes(dialogSource, [
  'className="floor-export-modal__manual-adjust"',
  'aria-label="預覽解析結果"',
  'aria-label="匯出版面風險"',
  "event.pointerType === 'touch'",
  "event.target.closest('.wfp-seat-label')",
  "event.target.closest('.wfp-design-venue-element')",
  "event.target.closest('.wfp-design-table')",
  'onPointerDown={handlePreviewPointerDown}',
  'onPointerMove={handlePreviewPointerMove}',
  'onPointerUp={handlePreviewPointerEnd}',
], 'Desktop warning/manual analysis and direct mouse dragging must remain available');

console.log('Mobile floor export fit and direct-gesture checks passed.');
