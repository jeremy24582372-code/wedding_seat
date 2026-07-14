import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
const inspectorSource = read('src/components/MobileObjectInspector.jsx');
const inspectorCss = read('src/components/MobileObjectInspector.css');
const inspectorUtilsSource = read('src/utils/mobileInspector.js');
const floorPlanSource = read('src/components/FloorPlan.jsx');
const floorPlanCss = read('src/components/FloorPlan.css');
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
const appSource = read('src/App.jsx');
const appCss = read('src/App.css');
const appShellSource = read('src/components/AppShell.jsx');
const appShellCss = read('src/components/AppShell.css');
const indexSource = read('index.html');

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
  "event.key !== 'Tab'",
  'focusableElements',
], 'Mobile workspace must expose four accessible navigation destinations and close active sheets');

assertIncludes(mobileModeSource, [
  'export function useMobileWorkspaceMode',
  "window.matchMedia('(width <= 760px)')",
  "mediaQuery.addEventListener('change', handleChange)",
  "mediaQuery.removeEventListener('change', handleChange)",
], 'Mobile breakpoint state must live in a dedicated, cleaned-up hook module');

assertIncludes(mobileCss, [
  '@media (width <= 760px)',
  'min-height: 44px',
  'min-width: 44px',
  'env(safe-area-inset-bottom)',
  '100dvh',
  'gap: var(--space-2)',
], 'Mobile workspace must define touch-sized, safe-area-aware mobile layout rules');

assertIncludes(appShellSource, [
  'data-active-tab={activeTab}',
], 'AppShell must expose the active tab so the seating editor can own one viewport without changing other pages');

assertIncludes(appShellCss, [
  '@media (width <= 760px)',
  ".app-shell[data-active-tab='seating'] .app-shell__main",
  ".app-shell[data-active-tab='seating'] .app-shell__content",
  ".app-shell[data-active-tab='seating'] .app-shell__legal-footer",
  'overflow: hidden',
  'height: 100%',
], 'Mobile seating AppShell must constrain canvas and bottom navigation to one dynamic viewport');

assertIncludes(appSource, [
  "from './components/MobileWorkspace'",
  "const [mobilePanel, setMobilePanel] = useState('canvas')",
  'const isMobileWorkspace = useMobileWorkspaceMode()',
  'const handlePlannerTabChange = useCallback',
  '<MobileWorkspace',
  "activePanel={isMobileWorkspace ? mobilePanel : 'canvas'}",
  'onPanelChange={setMobilePanel}',
  "role={isMobileWorkspace && mobilePanel === 'guests' ? 'dialog' : undefined}",
  "role={isMobileWorkspace && mobilePanel === 'more' ? 'dialog' : undefined}",
  "aria-modal={isMobileWorkspace && mobilePanel === 'guests' ? 'true' : undefined}",
  "aria-modal={isMobileWorkspace && mobilePanel === 'more' ? 'true' : undefined}",
  "role={isMobileWorkspace && mobilePanel === 'objects' ? 'dialog' : undefined}",
  'seating-workspace__mobile-sheet--active',
  'inert={isMobileWorkspace',
], 'App must wire one mobile panel controller around existing seating surfaces');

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

assertIncludes(`${appCss}\n${mobileCss}`, [
  '.seating-workspace__mobile-sheet--active',
  '.seating-workspace .app-sidebar.seating-workspace__mobile-sheet--active',
  '.seating-workspace__mobile-sheet-header',
  'font-size: 16px',
  '.seating-workspace__toolbar-surface .toolbar button',
  '.seating-workspace__toolbar-surface .toolbar input',
  '.seating-workspace__toolbar-surface .toolbar select',
], 'App mobile CSS must turn the existing surfaces into sheets and avoid iOS input zoom');

assertIncludes(indexSource, [
  'width=device-width, initial-scale=1.0, viewport-fit=cover',
], 'Viewport metadata must enable iPhone safe-area insets');

assertIncludes(floorPlanSource, [
  'onSelectionChange = () => {}',
  'tables.filter(table => selectedTableIds.has(table.id))',
  'venueElements.filter(element => selectedVenueElementIds.has(element.id))',
  'onSelectionChange({',
], 'FloorPlan must publish its existing selection without moving selection ownership');

assertIncludes(appSource, [
  "import MobileObjectInspector from './components/MobileObjectInspector'",
  'const [mobileSelection, setMobileSelection] = useState',
  'onSelectionChange={setMobileSelection}',
  '<MobileObjectInspector',
  'selection={mobileSelection}',
  'handleRemoveVenueElementRequest',
  'buildVenueDeleteConfirmConfig',
  'onRemoveVenueElement={handleRemoveVenueElementRequest}',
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
assert.equal(touchMath.clampFloorPlanZoom(0.1), 0.3);
assert.equal(touchMath.clampFloorPlanZoom(3), 2);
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

assertIncludes(guestCardSource, [
  'const rootDragProps = compact',
  'const gripDragProps = compact',
  '{...rootDragProps}',
  '{...gripDragProps}',
  'setActivatorNodeRef',
  'ref={compact ? undefined : setActivatorNodeRef}',
], 'Unassigned guest cards must limit touch drag listeners to the grip');

assertIncludes(unassignedPoolSource, [
  "e.target?.closest?.('.guest-card__grip')",
], 'Guest-list arrow navigation must ignore grip events without blocking the document KeyboardSensor');

assertIncludes(`${guestCardCss}\n${floorPlanCss}`, [
  'touch-action: pan-y',
  '.guest-card__grip',
  'touch-action: none',
  'overscroll-behavior: contain',
], 'Mobile guest list must scroll vertically while the canvas owns its gestures');

assert.match(
  guestCardCss,
  /\.guest-card:not\(\.guest-card--compact\)\s*\{[^}]*cursor:\s*default/,
  'Non-compact guest cards must reserve the grab cursor for the actual grip'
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
  '.floor-plan__venue-element--selected .floor-plan__venue-resize-handle',
  '.floor-plan__venue-element--selected .floor-plan__venue-rotate-handle',
  'min-width: 44px',
  'min-height: 44px',
], 'Selected mobile objects must expose discoverable 44px resize and rotate targets');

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

console.log('Mobile workspace smoke passed.');
