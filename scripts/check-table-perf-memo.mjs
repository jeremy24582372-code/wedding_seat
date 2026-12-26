import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  areTableZonePropsEqual,
  buildGuestByIdMap,
  resolveGuestForSeat,
} from '../src/utils/tablePerf.js';

const projectRoot = process.cwd();
const read = path => readFileSync(resolve(projectRoot, path), 'utf8');

// ── 1. Unit tests for O(1) lookup & TableZone memo comparator ──────────────
const g1 = { id: 'g1', name: '甲賓客', category: '新郎親友', diet: '' };
const g2 = { id: 'g2', name: '乙賓客', category: '新娘親友', diet: '素食' };
const g3 = { id: 'g3', name: '丙賓客', category: '共同朋友', diet: '' };
const guestMap = buildGuestByIdMap([g1, g2, g3]);
assert.equal(resolveGuestForSeat('g1', guestMap, []), g1);
assert.equal(resolveGuestForSeat('g2', guestMap, []), g2);
assert.equal(resolveGuestForSeat('missing', guestMap, []), null);
assert.equal(resolveGuestForSeat(null, guestMap, []), null);
assert.equal(resolveGuestForSeat('g1', null, [g1, g2]), g1, 'fallback array lookup works when guestById omitted');

const noop = () => {};
const table1 = {
  id: 't1',
  label: '1桌',
  type: 'round',
  rotation: 0,
  seats: 4,
  guestIds: ['g1', 'g2', null, null],
};
const fullTable = {
  id: 't-full',
  label: '滿桌',
  type: 'round',
  rotation: 0,
  seats: 2,
  guestIds: ['g1', 'g2'],
};

const baseProps = {
  table: table1,
  guestById: guestMap,
  lockedAssignments: { g1: true },
  tableLocked: false,
  tableLockVersion: 0,
  isDraggingGuest: false,
  seatInteractionDisabled: false,
  found: false,
  foundGuestId: null,
  onMoveOut: noop,
  onRename: noop,
  onRemove: noop,
  onEdit: noop,
  onDelete: noop,
  onUpdateTableSettings: noop,
  onOpenSeatMenu: noop,
};

// Identical props -> skip re-render
assert.equal(areTableZonePropsEqual(baseProps, { ...baseProps }), true);

// Unrelated guest (g3 on another table) edited -> new guestById map, but t1's guests untouched -> skip re-render!
const mapWithG3Edited = buildGuestByIdMap([g1, g2, { ...g3, diet: '全素' }]);
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, guestById: mapWithG3Edited }),
  true,
  'editing a guest on another table must NOT re-render unaffected TableZone'
);

// Unrelated guest (g3) lock toggled -> new lockedAssignments object, but t1's seats untouched -> skip re-render!
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, lockedAssignments: { g1: true, g3: true } }),
  true,
  'locking a guest on another table must NOT re-render unaffected TableZone'
);

// Guest on THIS table edited -> MUST re-render!
const mapWithG2Edited = buildGuestByIdMap([g1, { ...g2, name: '乙賓客改名' }, g3]);
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, guestById: mapWithG2Edited }),
  false,
  'editing a guest seated on this table MUST re-render TableZone'
);

// Lock toggled for guest on THIS table -> MUST re-render!
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, lockedAssignments: { g1: true, g2: true } }),
  false,
  'locking a guest seated on this table MUST re-render TableZone'
);
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, lockedAssignments: {} }),
  false,
  'unlocking a guest seated on this table MUST re-render TableZone'
);

// Table object mutated (rename / capacity / shape / seat move) -> MUST re-render!
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, table: { ...table1, label: '主桌' } }),
  false,
  'mutated table object MUST re-render TableZone'
);

// Search highlight changes -> MUST re-render!
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, found: true, foundGuestId: 'g1' }),
  false,
  'search highlight MUST re-render TableZone'
);

// Non-full table MUST re-render when isDraggingGuest toggles (for drop-ready highlight)
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, isDraggingGuest: true }),
  false,
  'non-full table MUST re-render when isDraggingGuest changes'
);

// Full table skips re-render when isDraggingGuest toggles (cannot drop onto full table)
const fullProps = { ...baseProps, table: fullTable };
assert.equal(
  areTableZonePropsEqual(fullProps, { ...fullProps, isDraggingGuest: true }),
  true,
  'full table skips unnecessary re-render when isDraggingGuest toggles'
);

// Callback identity change -> MUST re-render so no stale closure is ever retained
assert.equal(
  areTableZonePropsEqual(baseProps, { ...baseProps, onMoveOut: () => {} }),
  false,
  'changed callback reference MUST re-render TableZone'
);

// ── 1b. 40-table / 400-guest re-render fanout verification ──────────────────
{
  const guests400 = [];
  const tables40 = [];
  for (let t = 0; t < 40; t += 1) {
    const guestIds = [];
    for (let s = 0; s < 10; s += 1) {
      const id = `g-${t * 10 + s + 1}`;
      guests400.push({ id, name: `賓客${t * 10 + s + 1}`, category: '新郎親友', diet: '', tableId: `t-${t + 1}` });
      guestIds.push(id);
    }
    tables40.push({ id: `t-${t + 1}`, label: `${t + 1}桌`, type: 'round', rotation: 0, seats: 10, guestIds });
  }
  const mapA = buildGuestByIdMap(guests400);
  const lockedA = {};
  const makeProps = (tables, map, locked, foundTableId = null, foundGuestId = null) =>
    tables.map(table => ({
      ...baseProps,
      table,
      guestById: map,
      lockedAssignments: locked,
      found: table.id === foundTableId,
      foundGuestId: table.id === foundTableId ? foundGuestId : null,
    }));
  const countRerenders = (prevList, nextList) =>
    prevList.filter((prevItem, idx) => !areTableZonePropsEqual(prevItem, nextList[idx])).length;

  const baseline = makeProps(tables40, mapA, lockedA);
  // Table drag frame (positions change on outer wrapper only) -> 0/40 TableZone re-renders
  assert.equal(countRerenders(baseline, makeProps(tables40, mapA, lockedA)), 0);
  // Single guest edit on table 1 -> 1/40 TableZone re-renders
  const editedGuests = guests400.map((g, i) => (i === 0 ? { ...g, diet: '素食' } : g));
  assert.equal(countRerenders(baseline, makeProps(tables40, buildGuestByIdMap(editedGuests), lockedA)), 1);
  // Lock 1 seat on table 35 -> 1/40 TableZone re-renders
  assert.equal(countRerenders(baseline, makeProps(tables40, mapA, { 'g-345': true })), 1);
  // Move guest between table 1 and table 2 -> 2/40 TableZone re-renders
  const movedTables = tables40.map((t, idx) => {
    if (idx === 0) return { ...t, guestIds: [null, ...t.guestIds.slice(1)] };
    if (idx === 1) return { ...t, guestIds: ['g-1', ...t.guestIds.slice(1)] };
    return t;
  });
  assert.equal(countRerenders(baseline, makeProps(movedTables, mapA, lockedA)), 2);
  // Locate guest on table 35 -> 1/40 TableZone re-renders
  assert.equal(countRerenders(baseline, makeProps(tables40, mapA, lockedA, 't-35', 'g-345')), 1);
}

// ── 2. Source boundary checks ──────────────────────────────────────────────
const tableZoneSource = read('src/components/TableZone.jsx');
const floorPlanSource = read('src/components/FloorPlan.jsx');

assert.equal(
  tableZoneSource.includes('guests.find('),
  false,
  'TableZone must not perform O(N) guests.find() per seat'
);
assert.ok(
  tableZoneSource.includes('memo(TableZone, areTableZonePropsEqual)') &&
    tableZoneSource.includes('resolveGuestForSeat(') &&
    tableZoneSource.includes('useMemo(() => buildTableGeometry('),
  'TableZone must use React.memo with areTableZonePropsEqual, O(1) seat resolution, and memoized geometry'
);
assert.ok(
  floorPlanSource.includes('buildGuestByIdMap') && floorPlanSource.includes('guestById={guestById}'),
  'FloorPlan must build a memoized guestById Map and pass it to TableZone'
);

console.log('TableZone perf & React.memo integrity checks passed.');
