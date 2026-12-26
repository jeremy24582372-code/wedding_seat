import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createUndoSnapshot } from '../src/hooks/useUndoRedo.js';
import { getHistoryShortcut } from '../src/utils/historyShortcut.js';
import { readAppSources, readFloorPlanSources } from './lib/read-module-sources.mjs';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

const sampleState = {
  guests: [{ id: 'g1', name: '王小明', tableId: 't1' }],
  tables: [{ id: 't1', label: '1桌', seats: 10, guestIds: ['g1', null] }],
  unassignedGuestIds: ['g2'],
  tablePositions: { t1: { x: 120, y: 240 } },
  partyRows: [{ id: 'p1', guestIds: ['g1'], headcount: 1 }],
  guestGroups: [{ id: 'grp1', guestIds: ['g1'], preference: 'same-table' }],
  seatingRules: { keepGroupsTogether: true },
  lockedAssignments: { g1: true },
  venueElements: [{ id: 'rect-1', type: 'rectangle', label: '方形', x: 20, y: 30 }],
  canvasLayerOrder: [{ kind: 'venue', id: 'rect-1' }, { kind: 'table', id: 't1' }],
  lastSaved: '2026-06-23T00:00:00.000Z',
};
const floorPlanSettings = {
  zoom: 0.75,
  snapEnabled: false,
  guidesEnabled: true,
  tablesLocked: true,
  gridSize: 60,
  canvasWidth: 2200,
  canvasHeight: 2600,
};

const snapshot = createUndoSnapshot(sampleState, { floorPlanSettings });
assert.deepEqual(Object.keys(snapshot.appState).sort(), [
  'guestGroups',
  'guests',
  'lockedAssignments',
  'partyRows',
  'seatingRules',
  'tablePositions',
  'tables',
  'unassignedGuestIds',
  'venueElements',
  'canvasLayerOrder',
].sort(), 'undo snapshot must include all restore-grade canvas/seating state fields');
assert.deepEqual(snapshot.appState.tablePositions, sampleState.tablePositions);
assert.deepEqual(snapshot.appState.venueElements, sampleState.venueElements);
assert.deepEqual(snapshot.appState.canvasLayerOrder, sampleState.canvasLayerOrder);
assert.deepEqual(
  snapshot.floorPlanSettings,
  { canvasWidth: 2200, canvasHeight: 2600 },
  'only the canvas size is content; zoom, grid, snap, guides and lock are view settings'
);

const appSource = readAppSources(projectRoot);
const toolbarSource = read('src/components/Toolbar.jsx');
const floorPlanSource = readFloorPlanSources(projectRoot);
const venueInteractionsSource = read('src/hooks/useVenueElementInteractions.js');
const floorPlanCss = read('src/components/FloorPlan.css');

assert.match(
  appSource,
  /capture\(state, \{ floorPlanSettings: (workspaceSettings\.floorPlan|workspaceFloorPlan) \}\)/,
  'App must capture floor-plan workspace settings with undo snapshots'
);
assert.match(appSource, /snapshot\.appState/, 'App undo restore must use snapshot.appState');
assert.match(
  appSource,
  /updateFloorPlanSettings\(current => \(\{ \.\.\.current, \.\.\.snapshot\.floorPlanSettings \}\)\)/,
  'App undo restore must restore the canvas size and keep the current view settings'
);
const floorPlanUsage = appSource.match(/<FloorPlan[\s\S]*?\/>/)?.[0] ?? '';
const toolbarUsage = appSource.match(/<Toolbar[\s\S]*?\/>/)?.[0] ?? '';
assert.match(
  floorPlanUsage,
  /onUndo=\{handleUndo\}[\s\S]*onRedo=\{handleRedo\}[\s\S]*canUndo=\{canUndo\}[\s\S]*canRedo=\{canRedo\}/,
  'FloorPlan must receive undo/redo controls from App'
);
assert.equal(
  toolbarUsage.includes('onUndo='),
  false,
  'Toolbar must not receive undo after moving edit controls onto the canvas'
);
assert.equal(toolbarSource.includes('label="編輯"'), false, 'Toolbar must not render the old edit group');
assert.equal(toolbarSource.includes('id="btn-undo"'), false, 'Toolbar must not render the undo button');
assert.equal(toolbarSource.includes('id="btn-redo"'), false, 'Toolbar must not render the redo button');

assert.match(floorPlanSource, /floor-plan__help-bar/, 'FloorPlan must align history controls beside the help trigger');
assert.match(floorPlanSource, /floor-plan__history-actions/, 'FloorPlan must render the canvas history action group');
assert.match(floorPlanSource, /id="btn-undo"/, 'FloorPlan must own the undo button');
assert.match(floorPlanSource, /id="btn-redo"/, 'FloorPlan must own the redo button');
assert.match(floorPlanSource, /<span aria-hidden="true">↶<\/span>/, 'Undo button must be icon-only visually');
assert.match(floorPlanSource, /<span aria-hidden="true">↷<\/span>/, 'Redo button must be icon-only visually');
assert.match(floorPlanCss, /\.floor-plan__history-btn/, 'FloorPlan CSS must style the canvas history icon buttons');

const moveStart = venueInteractionsSource.indexOf('const handleVenuePointerMove');
const upStart = venueInteractionsSource.indexOf('const handleVenuePointerUp');
assert.ok(moveStart > -1 && upStart > moveStart, 'Venue drag handlers must exist in source order');
const venueMoveHandler = venueInteractionsSource.slice(moveStart, upStart);
const venueUpHandler = venueInteractionsSource.slice(upStart, venueInteractionsSource.indexOf('const handleVenuePointerCancel'));
assert.equal(
  venueMoveHandler.includes('onUpdateVenueElement'),
  false,
  'Venue drag move must not commit every pointermove into undo history'
);
assert.match(
  venueUpHandler,
  /onUpdateVenueElement\?\.\(venueDrag\.id, finalPosition\)/,
  'Venue drag must commit the final position once on pointer up'
);

assert.equal(
  getHistoryShortcut({ key: 'Z', ctrlKey: true, shiftKey: true }),
  'redo',
  'Holding Shift reports "Z", so the redo shortcut must ignore letter case'
);
assert.match(appSource, /getHistoryShortcut\(e\)/, 'App must use the shared history shortcut mapping');

console.log('Canvas undo/redo smoke passed.');