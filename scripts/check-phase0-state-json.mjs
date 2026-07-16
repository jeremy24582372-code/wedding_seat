import assert from 'node:assert/strict';
import { buildGuestDashboardModel } from '../src/utils/guestDashboard.js';
import { buildJsonBackup } from '../src/utils/jsonExportBuilder.js';
import { buildPortableSnapshot, normalizePortableSnapshot } from '../src/utils/portableSnapshot.js';
import { deriveGuestTableState } from '../src/utils/seatingHelpers.js';
import { normalizeSeatingStateFromFirebase } from '../src/utils/seatingIntegrity.js';

const TOP_LEVEL_BACKUP_FIELDS = [
  'guests',
  'tables',
  'tablePositions',
  'unassignedGuestIds',
  'partyRows',
  'guestGroups',
  'seatingRules',
  'lockedAssignments',
  'lastSaved',
];

function seatArray(...ids) {
  return Array.from({ length: 10 }, (_, index) => ids[index] ?? null);
}

function makeGuest(id, patch = {}) {
  return {
    id,
    name: id,
    category: '新郎親友',
    diet: '',
    source: 'import',
    tableId: null,
    partyId: null,
    partyRole: 'primary',
    ...patch,
  };
}

function createMemoryStorage(initial = {}) {
  const store = { ...initial };

  return {
    store,
    get length() {
      return Object.keys(store).length;
    },
    key(index) {
      return Object.keys(store)[index] ?? null;
    },
    getItem(key) {
      return Object.hasOwn(store, key) ? store[key] : null;
    },
    setItem(key, value) {
      store[key] = String(value);
    },
    removeItem(key) {
      delete store[key];
    },
  };
}

function assignedGuestMap(tables) {
  const tableIdByGuestId = new Map();
  for (const table of tables ?? []) {
    for (const guestId of table.guestIds ?? []) {
      if (!guestId) continue;
      assert.equal(
        tableIdByGuestId.has(guestId),
        false,
        `guest ${guestId} should not appear in more than one table seat`
      );
      tableIdByGuestId.set(guestId, table.id);
    }
  }
  return tableIdByGuestId;
}

function assertStatePartition(state, label) {
  const tableIdByGuestId = assignedGuestMap(state.tables);
  const unassigned = new Set(state.unassignedGuestIds ?? []);
  const validGuestIds = new Set((state.guests ?? []).map(guest => guest.id));

  assert.equal(
    tableIdByGuestId.size + unassigned.size,
    validGuestIds.size,
    `${label}: assigned + unassigned count should equal total guests`
  );

  for (const guest of state.guests ?? []) {
    const assignedTableId = tableIdByGuestId.get(guest.id) ?? null;
    assert.equal(
      guest.tableId ?? null,
      assignedTableId,
      `${label}: guest.tableId should match the table seat map for ${guest.id}`
    );
    assert.equal(
      unassigned.has(guest.id),
      assignedTableId === null,
      `${label}: unassignedGuestIds should be the complement of assigned seats for ${guest.id}`
    );
  }
}

{
  const malformed = {
    guests: [
      makeGuest('g1', { tableId: 'stale-table' }),
      makeGuest('g2', { tableId: null }),
      makeGuest('g3', { tableId: 't2' }),
    ],
    tables: [
      { id: 't1', label: '1桌', seats: 10, guestIds: seatArray('g1', 'missing', 'g1') },
      { id: 't2', label: '2桌', seats: 10, guestIds: seatArray('g3') },
    ],
    unassignedGuestIds: ['g1', 'g2', 'missing', 'g2'],
    tablePositions: { t1: { x: 20, y: 30 }, stale: { x: 1, y: 2 } },
    partyRows: [
      {
        id: 'p2',
        sourceName: 'g2',
        category: '新郎親友',
        tableLabel: '',
        headcount: 1,
        guestIds: ['g2'],
        source: 'import',
      },
    ],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: { g1: true, g2: true, missing: true },
    lastSaved: '2026-06-16T00:00:00.000Z',
  };

  const normalized = normalizeSeatingStateFromFirebase(malformed);
  assertStatePartition(normalized, 'normalized firebase state');
  assert.deepEqual(normalized.unassignedGuestIds, ['g2']);
  assert.deepEqual(normalized.tablePositions, { t1: { x: 20, y: 30 } });
  assert.deepEqual(normalized.lockedAssignments, { g1: true, g2: true });
}

{
  const derived = deriveGuestTableState(
    [makeGuest('g1', { tableId: 'stale' }), makeGuest('g2', { tableId: 't1' })],
    [{ id: 't1', label: '1桌', seats: 10, guestIds: seatArray('g1') }]
  );

  assert.equal(derived.guests.find(guest => guest.id === 'g1').tableId, 't1');
  assert.equal(derived.guests.find(guest => guest.id === 'g2').tableId, null);
  assert.deepEqual(derived.unassignedGuestIds, ['g2']);
}

{
  const state = {
    guests: [
      makeGuest('g1', { tableId: 't1', partyId: 'p1' }),
      makeGuest('g2', { tableId: null }),
    ],
    tables: [{ id: 't1', label: '1桌', seats: 10, guestIds: seatArray('g1') }],
    tablePositions: { t1: { x: 10, y: 20 } },
    unassignedGuestIds: ['g2'],
    partyRows: [
      {
        id: 'p1',
        sourceName: 'g1',
        category: '新郎親友',
        tableLabel: '1桌',
        headcount: 1,
        guestIds: ['g1'],
        source: 'import',
      },
    ],
    guestGroups: [],
    seatingRules: { respectExistingAssignments: true },
    lockedAssignments: { g1: true },
    lastSaved: '2026-06-16T00:00:00.000Z',
  };

  const backup = buildJsonBackup(state);
  for (const field of TOP_LEVEL_BACKUP_FIELDS) {
    assert.equal(Object.hasOwn(backup, field), true, `JSON backup should preserve ${field}`);
  }
  assert.equal(Object.hasOwn(backup, 'kind'), false, 'Legacy JSON backup must not be converted into portable snapshot format');

  const restored = normalizeSeatingStateFromFirebase(JSON.parse(JSON.stringify(backup)));
  assertStatePartition(restored, 'JSON backup round trip');
  assert.deepEqual(restored.tablePositions, state.tablePositions);
  assert.deepEqual(restored.lockedAssignments, state.lockedAssignments);

  const workspaceSettings = {
    coupleNames: {
      groomName: 'Alex',
      brideName: 'Mina',
    },
    floorPlan: {
      zoom: 1.2,
      snapEnabled: false,
      guidesEnabled: true,
      tablesLocked: true,
      gridSize: 40,
      canvasWidth: 1850,
      canvasHeight: 2400,
    },
    floorDesignExport: {
      layoutMode: 'source-position',
      horizontal: 20,
      vertical: 8,
      guestNameFontScale: 1,
      showTableOccupancy: false,
      contentOffsetY: 0,
      centerAisleGap: 8,
    },
  };
  const storage = createMemoryStorage({
    'wedding-floor-label-overrides:test-layout': JSON.stringify({ g1: { x: 10.4, y: 20.6 } }),
    'wedding-floor-venue-overrides:test-layout': JSON.stringify({ entry: { x: 30.4, y: 40.6 } }),
    'wedding-floor-table-overrides:test-layout': JSON.stringify({ t1: { x: 50.4, y: 60.6 } }),
  });
  const portableSnapshot = buildPortableSnapshot(state, workspaceSettings, storage);
  const portableRestored = normalizePortableSnapshot(JSON.parse(JSON.stringify(portableSnapshot)), {
    importedAt: '2026-06-18T00:00:00.000Z',
  });

  assert.equal(portableSnapshot.kind, 'wedding-seating-portable-snapshot');
  assert.equal(portableSnapshot.version, 2);
  assert.equal(portableSnapshot.schemaVersion, 2);
  assert.equal(portableSnapshot.activity.name, '排座活動');
  assert.deepEqual(portableRestored.workspaceSettings, workspaceSettings);
  assert.deepEqual(
    portableRestored.localStorage.floorDesignLabelOverrides,
    { 'wedding-floor-label-overrides:test-layout': { g1: { x: 10.4, y: 20.6 } } },
    'Portable snapshot must preserve local label overrides'
  );
  assert.deepEqual(
    portableRestored.localStorage.floorDesignVenueOverrides,
    { 'wedding-floor-venue-overrides:test-layout': { entry: { x: 30.4, y: 40.6 } } },
    'Portable snapshot must preserve local venue overrides'
  );
  assert.deepEqual(
    portableRestored.localStorage.floorDesignTableOverrides,
    { 'wedding-floor-table-overrides:test-layout': { t1: { x: 50.4, y: 60.6 } } },
    'Portable snapshot must preserve local table overrides'
  );
  assertStatePartition(portableRestored.appState, 'portable JSON snapshot round trip');
}

{
  const staleState = {
    guests: [makeGuest('g-stale', { tableId: 't1', partyId: 'p-stale' })],
    tables: [{ id: 't1', label: '1桌', seats: 10, guestIds: seatArray() }],
    tablePositions: { t1: { x: 10, y: 20 } },
    unassignedGuestIds: ['g-stale'],
    partyRows: [
      {
        id: 'p-stale',
        sourceName: 'P0F stale row',
        category: '新郎親友',
        tableLabel: '',
        headcount: 1,
        guestIds: ['g-stale'],
        source: 'import',
      },
    ],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
    lastSaved: null,
  };

  const dashboard = buildGuestDashboardModel(staleState);
  const staleRow = dashboard.rows.find(row => row.id === 'p-stale');

  assert.equal(
    staleRow.unassignedCount,
    1,
    'Guest dashboard should derive assignment from table seats, not stale guest.tableId'
  );
  assert.equal(staleRow.status, 'unassigned');
}

console.log('Phase 0 state/JSON smoke passed.');
