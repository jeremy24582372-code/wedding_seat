import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAppSources, readFloorPlanSources } from './lib/read-module-sources.mjs';
import {
  CANVAS_LAYER_TABLE,
  CANVAS_LAYER_VENUE,
  addCanvasLayerRef,
  canvasLayerKey,
  makeCanvasLayerRef,
  moveCanvasLayerRef,
  normalizeCanvasLayerOrder,
} from '../src/utils/canvasLayerOrder.js';
import { applyGuestImport } from '../src/utils/importGuests.js';
import { createUndoSnapshot } from '../src/hooks/useUndoRedo.js';
import { buildInitialState } from '../src/utils/seatingStateCore.js';
import {
  normalizeSeatingState,
  removeTableFromState,
} from '../src/utils/seatingIntegrity.js';
import {
  MAX_CANVAS_SIZE,
  MAX_VENUE_LABEL_FONT_SIZE,
  VENUE_ELEMENT_TYPES,
  normalizeVenueLabelFontSize,
} from '../src/utils/constants.js';
import { createDefaultVenueCustomShape } from '../src/utils/venueCustomShape.js';

const projectRoot = process.cwd();
const read = path => readFileSync(resolve(projectRoot, path), 'utf8');
const keys = order => order.map(canvasLayerKey);
const tableRef = id => makeCanvasLayerRef(CANVAS_LAYER_TABLE, id);
const venueRef = id => makeCanvasLayerRef(CANVAS_LAYER_VENUE, id);
const seatArray = (...ids) => Array.from({ length: 10 }, (_, index) => ids[index] ?? null);

const tables = [
  { id: 't1', label: '1桌', seats: 10, guestIds: seatArray() },
  { id: 't2', label: '2桌', seats: 10, guestIds: seatArray() },
];
const venueElements = [
  { id: 'v1', label: '方形', type: 'rectangle' },
  { id: 'v2', label: '入口', type: 'entrance' },
];

assert.ok(
  VENUE_ELEMENT_TYPES.some(type => type.id === 'custom-shape' && type.label === '自訂形'),
  'Toolbar venue element type list must include custom-shape as 自訂形'
);

assert.deepEqual(
  keys(normalizeCanvasLayerOrder(null, tables, venueElements)),
  ['venue:v1', 'venue:v2', 'table:t1', 'table:t2'],
  'default canvas layer order should place venue elements below tables'
);
assert.deepEqual(
  keys(normalizeCanvasLayerOrder(['table:t2', 'stale:x', 'table:t2', venueRef('v2')], tables, venueElements)),
  ['table:t2', 'venue:v2', 'venue:v1', 'table:t1'],
  'normalization should preserve valid custom order, drop stale/duplicate refs, and append missing refs'
);

const baseOrder = normalizeCanvasLayerOrder(null, tables, venueElements);
assert.deepEqual(
  keys(addCanvasLayerRef(baseOrder, venueRef('v3'))),
  ['venue:v1', 'venue:v2', 'table:t1', 'table:t2', 'venue:v3'],
  'new venue elements should be inserted at the visual top by default'
);
assert.deepEqual(
  keys(moveCanvasLayerRef(baseOrder, venueRef('v1'), 'top')),
  ['venue:v2', 'table:t1', 'table:t2', 'venue:v1'],
  'top action should move a layer to the visual top'
);
assert.deepEqual(
  keys(moveCanvasLayerRef(baseOrder, tableRef('t2'), 'down')),
  ['venue:v1', 'venue:v2', 'table:t2', 'table:t1'],
  'down action should move a layer one step toward the visual bottom'
);
assert.deepEqual(
  keys(moveCanvasLayerRef(baseOrder, tableRef('t1'), 'bottom')),
  ['table:t1', 'venue:v1', 'venue:v2', 'table:t2'],
  'bottom action should move a layer to the visual bottom'
);

const normalizedState = normalizeSeatingState({
  guests: [],
  tables,
  venueElements,
  tablePositions: {},
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: ['table:t2', 'venue:v1', 'missing:x'],
});
assert.deepEqual(
  keys(normalizedState.canvasLayerOrder),
  ['table:t2', 'venue:v1', 'venue:v2', 'table:t1'],
  'state normalization should persist valid canvas layer order and repair gaps'
);

const legacyStageState = normalizeSeatingState({
  guests: [],
  tables,
  venueElements: [
    { id: 'legacy-stage', label: '舞台', type: 'stage' },
    { id: 'v2', label: '入口', type: 'entrance' },
  ],
  tablePositions: {},
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: [venueRef('legacy-stage'), venueRef('v2'), tableRef('t1'), tableRef('t2')],
});
assert.deepEqual(
  legacyStageState.venueElements.map(element => element.id),
  ['v2'],
  'legacy persisted stage venue elements must be removed during state normalization'
);
assert.deepEqual(
  keys(legacyStageState.canvasLayerOrder),
  ['venue:v2', 'table:t1', 'table:t2'],
  'legacy stage layer refs must be removed with the stage venue element'
);

const userStageObjectState = normalizeSeatingState({
  guests: [],
  tables,
  venueElements: [
    { id: 'user-stage', label: '舞台', type: 'rectangle', x: 320, y: 80, width: 980, height: 72 },
    { id: 'v2', label: '入口', type: 'entrance' },
  ],
  tablePositions: {},
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: [venueRef('user-stage'), venueRef('v2'), tableRef('t1'), tableRef('t2')],
});
assert.deepEqual(
  userStageObjectState.venueElements.map(element => ({ id: element.id, type: element.type, label: element.label })),
  [
    { id: 'user-stage', type: 'rectangle', label: '舞台' },
    { id: 'v2', type: 'entrance', label: '入口' },
  ],
  'user-created venue objects labeled 舞台 must be preserved during state normalization'
);
assert.deepEqual(
  keys(userStageObjectState.canvasLayerOrder),
  ['venue:user-stage', 'venue:v2', 'table:t1', 'table:t2'],
  'user-created stage-labeled venue layer refs must survive normalization'
);

const legacySquareState = normalizeSeatingState({
  guests: [],
  tables,
  venueElements: [
    { id: 'legacy-square', label: '方形', type: 'stage', x: 12, y: 34, width: 200, height: 80 },
    { id: 'v2', label: '入口', type: 'entrance' },
  ],
  tablePositions: {},
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: [venueRef('legacy-square'), venueRef('v2'), tableRef('t1'), tableRef('t2')],
});
assert.deepEqual(
  legacySquareState.venueElements.map(element => ({ id: element.id, type: element.type, label: element.label })),
  [
    { id: 'legacy-square', type: 'rectangle', label: '方形' },
    { id: 'v2', type: 'entrance', label: '入口' },
  ],
  'legacy persisted square venue objects must be preserved and migrated from stage to rectangle'
);
assert.deepEqual(
  keys(legacySquareState.canvasLayerOrder),
  ['venue:legacy-square', 'venue:v2', 'table:t1', 'table:t2'],
  'legacy square layer refs must survive venue normalization'
);

const largeVenueState = normalizeSeatingState({
  guests: [],
  tables,
  venueElements: [
    { id: 'wide-stage', label: '舞台', type: 'rectangle', x: 180, y: 90, width: 2400, height: 1400, labelFontSize: MAX_VENUE_LABEL_FONT_SIZE },
    { id: 'oversized', label: '超大物件', type: 'rectangle', x: 9999, y: 9999, width: 9999, height: 9999, labelFontSize: 9999 },
    { id: 'blank-label', label: '', type: 'rectangle', x: 260, y: 240, width: 180, height: 72 },
    { id: 'custom-shape', label: '自訂形', type: 'custom-shape', x: 340, y: 320, width: 180, height: 96, customShape: { points: [{ x: 8, y: 12 }, { x: 68, y: 8 }, { x: 94, y: 40 }, { x: 72, y: 90 }, { x: 16, y: 84 }] } },
  ],
  tablePositions: {},
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: [venueRef('wide-stage'), venueRef('oversized'), venueRef('blank-label'), venueRef('custom-shape'), tableRef('t1'), tableRef('t2')],
});
const wideStage = largeVenueState.venueElements.find(element => element.id === 'wide-stage');
const oversizedVenue = largeVenueState.venueElements.find(element => element.id === 'oversized');
const blankLabelVenue = largeVenueState.venueElements.find(element => element.id === 'blank-label');
const customShapeVenue = largeVenueState.venueElements.find(element => element.id === 'custom-shape');
assert.equal(wideStage.width, 2400, 'venue object width above the old 1200 cap must survive state normalization');
assert.equal(wideStage.height, 1400, 'venue object height above the old 800 cap must survive state normalization');
assert.equal(wideStage.labelFontSize, MAX_VENUE_LABEL_FONT_SIZE, 'venue object title font-size max must survive state normalization');
assert.equal(oversizedVenue.width, MAX_CANVAS_SIZE, 'venue object width must still be protected by the global canvas maximum');
assert.equal(oversizedVenue.height, MAX_CANVAS_SIZE, 'venue object height must still be protected by the global canvas maximum');
assert.equal(oversizedVenue.x, MAX_CANVAS_SIZE, 'venue object x position must still be protected by the global canvas maximum');
assert.equal(oversizedVenue.y, MAX_CANVAS_SIZE, 'venue object y position must still be protected by the global canvas maximum');
assert.equal(oversizedVenue.labelFontSize, MAX_VENUE_LABEL_FONT_SIZE, 'venue object title font-size must clamp to the shared larger max');
assert.equal(blankLabelVenue.label, '', 'manually cleared venue object labels must survive state normalization');
assert.equal(customShapeVenue.type, 'custom-shape', 'custom-shape venue objects must survive state normalization');
assert.equal(customShapeVenue.label, '自訂形', 'custom-shape venue labels must survive state normalization');
assert.equal(customShapeVenue.width, 180, 'custom-shape venue width must survive state normalization');
assert.equal(customShapeVenue.height, 96, 'custom-shape venue height must survive state normalization');
assert.equal(customShapeVenue.customShape.points.length, 5, 'custom-shape venue edited points must survive state normalization');
assert.deepEqual(
  customShapeVenue.customShape.points[0],
  { x: 8, y: 12 },
  'custom-shape venue custom points must not be replaced by the default polygon'
);
assert.equal(
  normalizeSeatingState({ guests: [], tables: [], venueElements: [{ id: 'shape-default', type: 'custom-shape' }] }).venueElements[0].customShape.points.length,
  createDefaultVenueCustomShape().points.length,
  'custom-shape venue objects without saved points must receive the default editable polygon'
);
assert.equal(normalizeVenueLabelFontSize(9999), MAX_VENUE_LABEL_FONT_SIZE, 'venue label font-size normalizer must share the same larger max');

const afterRemove = removeTableFromState({
  guests: [],
  tables,
  venueElements,
  tablePositions: { t1: { x: 1, y: 2 }, t2: { x: 3, y: 4 } },
  unassignedGuestIds: [],
  partyRows: [],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  canvasLayerOrder: [venueRef('v1'), venueRef('v2'), tableRef('t1'), tableRef('t2')],
}, 't1');
assert.deepEqual(keys(afterRemove.canvasLayerOrder), ['venue:v1', 'venue:v2', 'table:t2']);

const imported = applyGuestImport(
  {
    guests: [],
    tables: [{ id: 't1', label: '1桌', seats: 10, guestIds: seatArray() }],
    venueElements: [{ id: 'v1', label: '入口', type: 'entrance' }],
    canvasLayerOrder: [venueRef('v1'), tableRef('t1')],
    tablePositions: {},
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    lockedAssignments: {},
    seatingRules: {},
    lastSaved: null,
  },
  [{ name: '林小美', category: '新娘親友', tableLabel: '2桌', headcount: 1 }]
);
const importedTableId = imported.nextState.tables.find(table => table.label === '2桌')?.id;
assert.ok(importedTableId, 'guest import should create the requested table');
assert.deepEqual(
  keys(imported.nextState.canvasLayerOrder),
  ['venue:v1', 'table:t1', `table:${importedTableId}`],
  'guest import should append newly created tables to the canvas layer top'
);

const initial = buildInitialState({ tableCount: 2 });
assert.deepEqual(
  keys(initial.canvasLayerOrder),
  initial.tables.map(table => `table:${table.id}`),
  'initial state should include all default table layers'
);

const undoSnapshot = createUndoSnapshot(normalizedState);
assert.deepEqual(undoSnapshot.appState.canvasLayerOrder, normalizedState.canvasLayerOrder);

const appSource = readAppSources(projectRoot);
const floorPlanSource = readFloorPlanSources(projectRoot);
const seatingStateSource = read('src/hooks/useSeatingState.js');
const floorPlanCss = read('src/components/FloorPlan.css');
const designTokens = read('src/design-tokens.css');
assert.ok(
  /canvasLayerOrder=\{state\.canvasLayerOrder \?\? (\[\]|EMPTY_ARRAY)\}/.test(appSource),
  'App should pass canvasLayerOrder into FloorPlan'
);
assert.ok(appSource.includes('onReorderCanvasLayer={reorderCanvasLayer}'), 'App should pass the reorder action into FloorPlan');
assert.ok(appSource.includes('state.canvasLayerOrder'), 'App undo capture dependencies should include canvasLayerOrder');
assert.ok(floorPlanSource.includes('floor-plan__layer-panel'), 'FloorPlan should render a layer order panel');
assert.ok(floorPlanSource.includes("onReorderCanvasLayer(item.ref, 'top')"), 'Layer panel should support moving items to the top');
assert.ok(floorPlanSource.includes('getLayerZIndex(CANVAS_LAYER_TABLE, table.id'), 'Table z-index should come from layer order');
assert.ok(floorPlanSource.includes('getLayerZIndex(CANVAS_LAYER_VENUE, element.id'), 'Venue z-index should come from layer order');
assert.ok(floorPlanCss.includes('.floor-plan__layer-panel'), 'FloorPlan CSS should style the layer panel');
assert.ok(designTokens.includes('--z-canvas-guide: 5000;'), 'Smart guide z-index token should stay above canvas layers');
assert.ok(floorPlanCss.includes('z-index: var(--z-canvas-guide); /* above canvas layers */'), 'Smart guides should use the named layer token above canvas layers');
assert.equal(seatingStateSource.includes("mode: 'below-tables'"), false, 'New objects should not be routed below tables');
assert.equal(seatingStateSource.includes("mode: 'above-source'"), false, 'Duplicated objects should not be inserted below the current top');
assert.ok(seatingStateSource.includes('MAX_VENUE_ELEMENT_WIDTH'), 'useSeatingState should clamp venue width through canvas-size constants');
assert.ok(seatingStateSource.includes('MAX_VENUE_ELEMENT_HEIGHT'), 'useSeatingState should clamp venue height through canvas-size constants');
assert.equal(/clampVenueNumber\(input\.width, 48, 1200/.test(seatingStateSource), false, 'useSeatingState must not keep the old 1200 venue width cap');
assert.equal(/clampVenueNumber\(input\.height, 32, 800/.test(seatingStateSource), false, 'useSeatingState must not keep the old 800 venue height cap');

console.log('Canvas layer order smoke passed.');
