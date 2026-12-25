import assert from 'node:assert/strict';
import {
  buildPortableSnapshot,
  normalizePortableSnapshot,
  parsePortableSnapshot,
  PORTABLE_SNAPSHOT_KIND,
  PORTABLE_SNAPSHOT_VERSION,
} from '../src/utils/portableSnapshot.js';
import { LABEL_OVERRIDE_STORAGE_PREFIX } from '../src/utils/floorDesignLabelOverrides.js';
import { VENUE_OVERRIDE_STORAGE_PREFIX } from '../src/utils/floorDesignVenueOverrides.js';
import { TABLE_OVERRIDE_STORAGE_PREFIX } from '../src/utils/floorDesignTableOverrides.js';
import { DEFAULT_FLOOR_PLAN_SETTINGS } from '../src/utils/workspaceSettings.js';

const IMPORTED_AT = '2026-06-18T10:30:00.000Z';
const LABEL_OVERRIDE_KEY = `${LABEL_OVERRIDE_STORAGE_PREFIX}sample-layout`;
const VENUE_OVERRIDE_KEY = `${VENUE_OVERRIDE_STORAGE_PREFIX}sample-layout`;
const TABLE_OVERRIDE_KEY = `${TABLE_OVERRIDE_STORAGE_PREFIX}sample-layout`;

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

function makeState() {
  return {
    guests: [
      makeGuest('g1', { tableId: 't1', partyId: 'p1', partyRole: 'primary' }),
      makeGuest('g2', { tableId: 't1', partyId: 'p1', partyRole: 'companion' }),
      makeGuest('g3', { tableId: 't2' }),
      makeGuest('g4', { tableId: null }),
    ],
    tables: [
      { id: 't1', label: '主桌', seats: 10, guestIds: seatArray('g1', 'g2') },
      { id: 't2', label: '2桌', seats: 10, guestIds: seatArray('g3') },
    ],
    tablePositions: {
      t1: { x: 120, y: 240 },
      t2: { x: 420, y: 240 },
    },
    unassignedGuestIds: ['g4'],
    partyRows: [
      {
        id: 'p1',
        sourceName: 'g1',
        category: '新郎親友',
        tableLabel: '主桌',
        headcount: 2,
        guestIds: ['g1', 'g2'],
        source: 'import',
      },
    ],
    guestGroups: [
      {
        id: 'group-1',
        name: '同行家人',
        guestIds: ['g1', 'g2'],
        sourcePartyId: 'p1',
        preference: 'same-table',
        locked: true,
        notes: '',
      },
    ],
    seatingRules: {
      fillStrategy: 'balanced',
      respectExistingAssignments: true,
    },
    lockedAssignments: {
      g1: true,
      g2: true,
    },
    lastSaved: '2026-06-17T22:00:00.000Z',
  };
}

function makeWorkspaceSettings() {
  return {
    coupleNames: {
      groomName: 'Alex',
      brideName: 'Mina',
    },
    floorPlan: {
      zoom: 1.25,
      snapEnabled: false,
      guidesEnabled: false,
      tablesLocked: true,
      gridSize: 40,
      canvasWidth: 1850,
      canvasHeight: 2400,
    },
    floorDesignExport: {
      layoutMode: 'source-position',
      horizontal: 18,
      vertical: 9,
      guestNameFontScale: 1.1,
      showTableOccupancy: false,
      contentOffsetY: 0,
      centerAisleGap: 8,
    },
  };
}

function assertStatePartition(state, label) {
  const assignedGuestIds = new Set();

  for (const table of state.tables ?? []) {
    const occupiedSeats = (table.guestIds ?? []).filter(Boolean);
    assert.ok(occupiedSeats.length <= 10, `${label}: table ${table.id} must not exceed 10 guests`);

    for (const guestId of occupiedSeats) {
      assert.equal(assignedGuestIds.has(guestId), false, `${label}: ${guestId} must not be assigned twice`);
      assignedGuestIds.add(guestId);
    }
  }

  const unassignedGuestIds = new Set(state.unassignedGuestIds ?? []);
  assert.equal(
    assignedGuestIds.size + unassignedGuestIds.size,
    (state.guests ?? []).length,
    `${label}: assigned + unassigned must equal total guests`
  );

  for (const guest of state.guests ?? []) {
    assert.equal(
      unassignedGuestIds.has(guest.id),
      !assignedGuestIds.has(guest.id),
      `${label}: unassignedGuestIds must complement assigned guests for ${guest.id}`
    );
  }
}

{
  const state = makeState();
  const workspaceSettings = makeWorkspaceSettings();
  const storage = createMemoryStorage({
    [LABEL_OVERRIDE_KEY]: JSON.stringify({
      g1: { x: 11.1234, y: 22.5678 },
      g2: { x: 31, y: 42 },
    }),
    [VENUE_OVERRIDE_KEY]: JSON.stringify({
      entry: { x: 12.3456, y: 23.4567 },
    }),
    [TABLE_OVERRIDE_KEY]: JSON.stringify({
      t1: { x: 45.6789, y: 56.7891 },
    }),
    'unrelated-key': JSON.stringify({ ignored: true }),
  });
  const snapshot = buildPortableSnapshot(state, workspaceSettings, storage);

  assert.equal(snapshot.kind, PORTABLE_SNAPSHOT_KIND);
  assert.equal(snapshot.version, PORTABLE_SNAPSHOT_VERSION);
  assert.equal(snapshot.schemaVersion, PORTABLE_SNAPSHOT_VERSION);
  assert.equal(snapshot.activity.name, '排座活動');
  assert.ok(snapshot.exportedAt);
  assert.deepEqual(snapshot.workspaceSettings, workspaceSettings);
  assert.deepEqual(snapshot.localStorage.floorDesignLabelOverrides, {
    [LABEL_OVERRIDE_KEY]: {
      g1: { x: 11.123, y: 22.568 },
      g2: { x: 31, y: 42 },
    },
  });
  assert.deepEqual(snapshot.localStorage.floorDesignVenueOverrides, {
    [VENUE_OVERRIDE_KEY]: {
      entry: { x: 12.346, y: 23.457 },
    },
  });
  assert.deepEqual(snapshot.localStorage.floorDesignTableOverrides, {
    [TABLE_OVERRIDE_KEY]: {
      t1: { x: 45.679, y: 56.789 },
    },
  });

  const restored = normalizePortableSnapshot(parsePortableSnapshot(JSON.stringify(snapshot)), {
    importedAt: IMPORTED_AT,
  });

  assert.equal(restored.source, 'portable');
  assert.equal(restored.version, PORTABLE_SNAPSHOT_VERSION);
  assert.equal(restored.activity.name, '排座活動');
  assert.equal(restored.appState.lastSaved, IMPORTED_AT);
  assert.deepEqual(restored.workspaceSettings, workspaceSettings);
  assert.deepEqual(restored.appState.tablePositions, state.tablePositions);
  assert.deepEqual(restored.appState.lockedAssignments, state.lockedAssignments);
  assert.deepEqual(restored.localStorage.floorDesignLabelOverrides, snapshot.localStorage.floorDesignLabelOverrides);
  assert.deepEqual(restored.localStorage.floorDesignVenueOverrides, snapshot.localStorage.floorDesignVenueOverrides);
  assert.deepEqual(restored.localStorage.floorDesignTableOverrides, snapshot.localStorage.floorDesignTableOverrides);
  assertStatePartition(restored.appState, 'portable snapshot round trip');
}

{
  const legacyState = makeState();
  const restored = normalizePortableSnapshot(JSON.parse(JSON.stringify(legacyState)), {
    importedAt: IMPORTED_AT,
  });

  assert.equal(restored.source, 'legacy-json');
  assert.equal(restored.exportedAt, legacyState.lastSaved);
  assert.equal(restored.appState.lastSaved, IMPORTED_AT);
  assert.deepEqual(restored.workspaceSettings.coupleNames, {
    groomName: '新郎',
    brideName: '新娘',
  });
  assert.equal(restored.includesWorkspaceSettings, false);
  assert.equal(restored.workspaceSettings.floorPlan.zoom, DEFAULT_FLOOR_PLAN_SETTINGS.zoom);
  assert.deepEqual(restored.localStorage.floorDesignLabelOverrides, {});
  assert.deepEqual(restored.localStorage.floorDesignVenueOverrides, {});
  assert.deepEqual(restored.localStorage.floorDesignTableOverrides, {});
  assertStatePartition(restored.appState, 'legacy JSON import');
}

{
  assert.throws(
    () => parsePortableSnapshot('{"kind":'),
    /JSON 解析失敗/,
    'Invalid JSON text must produce a clear parse error'
  );
  assert.throws(
    () => normalizePortableSnapshot({}),
    /快照缺少必要的賓客或桌次資料/,
    'Invalid snapshot objects must be rejected instead of becoming empty state'
  );
  assert.throws(
    () => normalizePortableSnapshot({
      kind: PORTABLE_SNAPSHOT_KIND,
      version: 999,
      appState: makeState(),
    }),
    /不支援的完整備份版本/,
    'Unsupported snapshot versions must be rejected'
  );
}

console.log('Portable snapshot smoke passed.');
