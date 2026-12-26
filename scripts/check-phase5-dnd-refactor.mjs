import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSources, readFloorPlanSources } from './lib/read-module-sources.mjs';
import {
  findGuestSeat,
  moveGuestByDropTarget,
  resolveActiveGuestId,
  resolveDropPointer,
  resolveDropTarget,
} from '../src/utils/dndDrop.js';
import { createGuestCollisionDetection } from '../src/utils/guestCollisionDetection.js';
import { createCenterOnPointerModifier } from '../src/utils/dndOverlay.js';
import { isValidSeatIndex } from '../src/utils/seatingStateCore.js';

function createOver(data) {
  return { data: { current: data } };
}

function createSeatElement(attrs) {
  return {
    getAttribute(name) {
      return Object.hasOwn(attrs, name) ? attrs[name] : null;
    },
  };
}

function createSeatChildElement(attrs) {
  const parent = createSeatElement(attrs);
  return {
    getAttribute() {
      return null;
    },
    closest(selector) {
      return selector === '[data-table-id][data-seat-index]' ? parent : null;
    },
  };
}

async function captureMove({ guestId = 'g1', target, tables, moveResult = { success: true } }) {
  const calls = [];
  const toastMessages = [];

  const result = await moveGuestByDropTarget({
    guestId,
    dropTarget: target,
    tables,
    moveGuest: (...args) => {
      calls.push(['move', ...args]);
      return moveResult;
    },
    swapGuests: (...args) => {
      calls.push(['swap', ...args]);
      return { success: true };
    },
    toast: {
      warn: message => toastMessages.push(message),
    },
  });

  return { result, calls, toastMessages };
}

const emptySeats = Array.from({ length: 10 }, () => null);

const pointerCollision = { id: 'pointer-seat' };
const rectCollision = { id: 'keyboard-seat' };
const pointerFirstCollisionDetection = createGuestCollisionDetection({
  pointerStrategy: () => [pointerCollision],
  rectStrategy: () => [rectCollision],
});
assert.deepEqual(pointerFirstCollisionDetection({}), [pointerCollision]);
const keyboardFallbackCollisionDetection = createGuestCollisionDetection({
  pointerStrategy: () => [],
  rectStrategy: () => [rectCollision],
});
assert.deepEqual(keyboardFallbackCollisionDetection({}), [rectCollision]);
assert.deepEqual(
  keyboardFallbackCollisionDetection({ pointerCoordinates: { x: 10, y: 10 } }),
  [],
  'pointer drags must not fall back to a wide collision rectangle after pointerWithin misses'
);
assert.equal(resolveDropPointer({ inputMode: 'keyboard', lastPointer: { x: 80, y: 90 } }), null);
assert.deepEqual(
  resolveDropPointer({ inputMode: 'pointer', lastPointer: { x: 80, y: 90 } }),
  { x: 80, y: 90 }
);

assert.deepEqual(findGuestSeat([
  { id: 't1', guestIds: ['g1', null] },
], 'g1'), { tableId: 't1', seatIndex: 0 });

const unassignedToTableTarget = resolveDropTarget({
  over: createOver({ tableId: 't1', seatIndex: 0, isEmpty: true }),
});
assert.deepEqual(unassignedToTableTarget, { tableId: 't1', seatIndex: 0, isEmpty: true });

const unassignedToTable = await captureMove({
  target: unassignedToTableTarget,
  tables: [{ id: 't1', guestIds: [...emptySeats] }],
});
assert.deepEqual(unassignedToTable.calls, [['move', 'g1', 't1', 0]]);
assert.equal(unassignedToTable.result.action, 'move');

const sameTableSwap = await captureMove({
  target: { tableId: 't1', seatIndex: 1, isEmpty: false },
  tables: [{ id: 't1', guestIds: ['g1', 'g2', ...emptySeats.slice(2)] }],
});
assert.deepEqual(sameTableSwap.calls, [['swap', 't1', 0, 't1', 1]]);
assert.equal(sameTableSwap.result.action, 'swap');

const crossTableMove = await captureMove({
  target: { tableId: 't2', seatIndex: 0, isEmpty: true },
  tables: [
    { id: 't1', guestIds: ['g1', ...emptySeats.slice(1)] },
    { id: 't2', guestIds: [...emptySeats] },
  ],
});
assert.deepEqual(crossTableMove.calls, [['move', 'g1', 't2', 0]]);

const swappedTables = [
  { id: 't1', guestIds: ['g2', 'g1', ...emptySeats.slice(2)] },
  { id: 't2', guestIds: [...emptySeats] },
];
assert.equal(
  resolveActiveGuestId({
    active: {
      id: 'g2',
      data: { current: { guestId: 'g2', tableId: 't1', seatIndex: 1 } },
    },
    tables: swappedTables,
  }),
  'g1',
  'filled-seat drag should resolve the current seat occupant after a same-table swap'
);
assert.equal(
  resolveActiveGuestId({
    active: { id: 'g3', data: { current: { guestId: 'g3', tableId: null } } },
    tables: swappedTables,
  }),
  'g3',
  'unassigned guest cards should still use their own draggable guest id'
);
const chainedDragAfterSwap = await captureMove({
  guestId: resolveActiveGuestId({
    active: {
      id: 'g2',
      data: { current: { guestId: 'g2', tableId: 't1', seatIndex: 1 } },
    },
    tables: swappedTables,
  }),
  target: { tableId: 't2', seatIndex: 0, isEmpty: true },
  tables: swappedTables,
});
assert.deepEqual(chainedDragAfterSwap.calls, [['move', 'g1', 't2', 0]]);

const tableToUnassigned = await captureMove({
  target: resolveDropTarget({ over: createOver({ tableId: null }) }),
  tables: [{ id: 't1', guestIds: ['g1', ...emptySeats.slice(1)] }],
});
assert.deepEqual(tableToUnassigned.calls, [['move', 'g1', null, null]]);

const pointerFallbackTarget = resolveDropTarget({
  pointer: { x: 50, y: 80 },
  elementsFromPoint: () => [
    createSeatElement({
      'data-table-id': 't3',
      'data-seat-index': '4',
      'data-seat-empty': 'true',
    }),
  ],
});
assert.deepEqual(pointerFallbackTarget, { tableId: 't3', seatIndex: 4, isEmpty: true });

const pointerWinsOverStaleDndTarget = resolveDropTarget({
  over: createOver({ tableId: 'wrong-table', seatIndex: 8, isEmpty: true }),
  pointer: { x: 64, y: 92 },
  elementsFromPoint: () => [
    createSeatElement({
      'data-table-id': 't3',
      'data-seat-index': '5',
      'data-seat-empty': 'true',
    }),
  ],
});
assert.deepEqual(pointerWinsOverStaleDndTarget, { tableId: 't3', seatIndex: 5, isEmpty: true });

const nestedSeatTarget = resolveDropTarget({
  pointer: { x: 70, y: 96 },
  elementsFromPoint: () => [
    createSeatChildElement({
      'data-table-id': 't4',
      'data-seat-index': '2',
      'data-seat-empty': 'false',
    }),
  ],
});
assert.deepEqual(nestedSeatTarget, { tableId: 't4', seatIndex: 2, isEmpty: false });

const rejectedMove = await captureMove({
  target: { tableId: 't1', seatIndex: 9, isEmpty: true },
  tables: [{ id: 't1', guestIds: [...emptySeats] }],
  moveResult: { success: false, reason: '1桌 已滿 (10 人)' },
});
assert.deepEqual(rejectedMove.toastMessages, ['1桌 已滿 (10 人)']);

const pointerStore = { current: { x: 130, y: 218 } };
const centerOnPointer = createCenterOnPointerModifier(pointerStore);
const centeredOverlay = centerOnPointer({
  activeNodeRect: { left: 100, top: 200 },
  overlayNodeRect: { width: 52, height: 52 },
});
assert.deepEqual(centeredOverlay, { x: 4, y: -8, scaleX: 1, scaleY: 1 });

pointerStore.current = { x: 150, y: 240 };
assert.deepEqual(
  centerOnPointer({
    activeNodeRect: { left: 100, top: 200 },
    overlayNodeRect: { width: 52, height: 52 },
  }),
  { x: 24, y: 14, scaleX: 1, scaleY: 1 },
  'overlay modifier should use the latest live pointer position'
);

assert.equal(isValidSeatIndex(0), true);
assert.equal(isValidSeatIndex(9), true);
assert.equal(isValidSeatIndex(15), true);
assert.equal(isValidSeatIndex(9, 10), true);
assert.equal(isValidSeatIndex(10, 10), false);
assert.equal(isValidSeatIndex(-1), false);
assert.equal(isValidSeatIndex(16), false);
assert.equal(isValidSeatIndex(1.5), false);

const tableZoneSource = readFileSync(new URL('../src/components/TableZone.jsx', import.meta.url), 'utf8');
const appSource = readAppSources();
const appJsxDirect = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const floorPlanSource = readFloorPlanSources();

const dndCloseIndex = appJsxDirect.indexOf('</DndContext>');
const appModalsIndex = appJsxDirect.indexOf('<AppModals');
assert.ok(
  dndCloseIndex > -1 && appModalsIndex > dndCloseIndex,
  'src/App.jsx must directly render <AppModals outside </DndContext> so modals stay clear of the DnD workspace'
);
const toolbarSource = readFileSync(new URL('../src/components/Toolbar.jsx', import.meta.url), 'utf8');
const toolbarCss = readFileSync(new URL('../src/components/Toolbar.css', import.meta.url), 'utf8');
assert.equal(
  tableZoneSource.includes('key={i}'),
  false,
  'SeatSlot must not use a seat-index-only key; occupied swaps can keep stale draggable identity'
);
assert.equal(
  tableZoneSource.includes("key={`${table.id}:${i}:${guestId ?? 'empty'}`}"),
  true,
  'SeatSlot key should include table id, seat index, and current guest id so swaps remount draggable hooks'
);

assert.match(
  tableZoneSource,
  /const handleFilledSeatClick = \(event\) => \{[\s\S]*event\.target\?\.closest\?\.\('\[data-seat-action\]'\)/,
  'filled-seat click must ignore edit/delete action events instead of moving the guest to unassigned'
);
assert.match(
  tableZoneSource,
  /className="table-zone__seat-actions"[\s\S]*data-seat-action="menu"[\s\S]*onPointerDown=\{stopSeatActionEvent\}[\s\S]*onClick=\{stopSeatActionEvent\}/,
  'seat action container must absorb pointer/click events from the whole edit/delete capsule'
);
assert.match(
  tableZoneSource,
  /type="button"[\s\S]*data-seat-action="edit"[\s\S]*onClick=\{\(event\) => handleSeatActionClick\(event, \(\) => onEdit\(guest\)\)\}/,
  'seat edit control must be a real button whose click is isolated from the move-out seat click'
);

const seatingStateSource = readFileSync(new URL('../src/hooks/useSeatingState.js', import.meta.url), 'utf8');
assert.match(
  seatingStateSource,
  /!isValidSeatIndex(fromIndex, tableCapacity) || !isValidSeatIndex(toIndex, tableCapacity)/,
  'same-table swap must reject out-of-range seat indexes before mutating guestIds'
);
assert.match(
  seatingStateSource,
  /!isValidSeatIndex(fromSeatIndex, fromCapacity) || !isValidSeatIndex(toSeatIndex, toCapacity)/,
  'cross-table swap must reject out-of-range seat indexes before mutating guestIds'
);

assert.match(
  appSource,
  /collisionDetection=\{guestCollisionDetection\}/,
  'DndContext must fall back to rectangle collisions for keyboard drags'
);
assert.match(
  appSource,
  /const tablesLocked = workspaceSettings\.floorPlan\.tablesLocked/,
  'App should own table lock state through workspace settings so toolbar and floor plan share one lock source'
);
assert.match(
  appSource,
  /updateFloorPlanSettings\(current => \(\{/,
  'App table lock toggle must update the shared workspace floor plan settings'
);
assert.match(
  appSource,
  /addTableDisabled=\{tablesLocked\}/,
  'Toolbar add-table action must be disabled when tables are locked'
);
assert.match(
  appSource,
  /addTableDisabledReason="桌子已鎖定"/,
  'Toolbar disabled add-table action must expose the locked-table copy'
);
assert.match(
  appSource,
  /tablesLocked=\{tablesLocked\}/,
  'FloorPlan must receive table lock state from App'
);
assert.match(
  appSource,
  /tableLockVersion=\{tableLockVersion\}/,
  'FloorPlan delete-confirm invalidation must keep receiving lock version'
);
assert.match(
  floorPlanSource,
  /onToggleTablesLocked = \(\) => \{\}/,
  'FloorPlan should receive the table lock toggle as a prop with a safe default'
);
assert.equal(
  /const \[tableLockState, setTableLockState\]/.test(floorPlanSource),
  false,
  'FloorPlan must not keep a second local table lock state'
);
assert.match(
  toolbarSource,
  /addTableDisabled = false/,
  'Toolbar must accept an add-table disabled state'
);
assert.match(
  toolbarSource,
  /data-tooltip=\{addTableTooltip\}/,
  'Disabled add-table wrapper must expose hover tooltip text'
);
assert.match(
  toolbarSource,
  /disabled=\{addTableDisabled\}/,
  'Add-table button must be a real disabled control when table lock is active'
);
assert.match(
  toolbarCss,
  /\.toolbar__btn-tooltip-wrap--active::after/,
  'Toolbar must render the locked-table tooltip on hover'
);
assert.match(
  toolbarCss,
  /\.toolbar__btn-tooltip-wrap \.toolbar__btn:disabled/,
  'Toolbar must visually gray out disabled add-table action'
);

console.log('Phase 5 DnD refactor smoke passed');
