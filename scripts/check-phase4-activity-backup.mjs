import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAppSources } from './lib/read-module-sources.mjs';
import { buildInitialState } from '../src/utils/seatingStateCore.js';
import {
  PORTABLE_SNAPSHOT_KIND,
  PORTABLE_SNAPSHOT_VERSION,
  buildPortableSnapshot,
  normalizePortableSnapshot,
} from '../src/utils/portableSnapshot.js';
import {
  createIndexedDbPersistenceAdapter,
  createMemoryPersistenceDriver,
} from '../src/utils/indexedDbPersistence.js';

const projectRoot = process.cwd();
const IMPORTED_AT = '2026-06-22T08:00:00.000Z';

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], message);
}

function makeState() {
  return {
    ...buildInitialState(),
    guests: [
      {
        id: 'guest-backup',
        name: '備份賓客',
        category: '共同朋友',
        diet: '',
        tableId: null,
        source: 'manual',
        partyId: null,
        partyRole: 'primary',
        nameEdited: false,
      },
    ],
    unassignedGuestIds: ['guest-backup'],
    partyRows: [
      {
        id: 'party-backup',
        sourceName: '備份賓客',
        category: '共同朋友',
        tableLabel: '',
        headcount: 1,
        guestIds: ['guest-backup'],
        source: 'manual',
      },
    ],
    lastSaved: '2026-06-22T07:30:00.000Z',
  };
}

const state = makeState();
const activity = {
  id: 'event-original',
  schemaVersion: 1,
  name: '正式婚宴',
  eventType: 'wedding',
  eventDate: '2027-01-23',
  venueName: '測試會館',
  defaultTableSize: 10,
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-22T07:30:00.000Z',
};

const snapshot = buildPortableSnapshot(state, {}, undefined, { activity });
assert.equal(snapshot.kind, PORTABLE_SNAPSHOT_KIND);
assert.equal(snapshot.version, PORTABLE_SNAPSHOT_VERSION);
assert.equal(snapshot.schemaVersion, PORTABLE_SNAPSHOT_VERSION);
assert.equal(snapshot.activity.id, activity.id);
assert.equal(snapshot.activity.name, activity.name);
assert.equal(snapshot.activity.eventDate, activity.eventDate);
assert.equal(snapshot.activity.venueName, activity.venueName);
assert.equal(snapshot.activity.lastExportedAt, snapshot.exportedAt);
assert.deepEqual(snapshot.appState.unassignedGuestIds, state.unassignedGuestIds);
assert.deepEqual(snapshot.appState.partyRows, state.partyRows);
assert.deepEqual(snapshot.appState.guestGroups, state.guestGroups);
assert.deepEqual(snapshot.appState.seatingRules, state.seatingRules);
assert.deepEqual(snapshot.appState.lockedAssignments, state.lockedAssignments);

const restored = normalizePortableSnapshot(snapshot, { importedAt: IMPORTED_AT });
assert.equal(restored.source, 'portable');
assert.equal(restored.version, PORTABLE_SNAPSHOT_VERSION);
assert.equal(restored.activity.name, activity.name);
assert.equal(restored.activity.eventDate, activity.eventDate);
assert.equal(restored.appState.lastSaved, IMPORTED_AT);
assert.deepEqual(restored.appState.unassignedGuestIds, state.unassignedGuestIds);

const v1Snapshot = {
  kind: PORTABLE_SNAPSHOT_KIND,
  version: 1,
  exportedAt: '2026-06-20T12:00:00.000Z',
  appState: state,
  workspaceSettings: {},
  localStorage: {},
};
const restoredV1 = normalizePortableSnapshot(v1Snapshot, { importedAt: IMPORTED_AT });
assert.equal(restoredV1.version, 1, 'v1 portable backups must remain importable');
assert.equal(restoredV1.activity, null, 'v1 portable backups do not contain activity metadata');
assert.equal(restoredV1.appState.lastSaved, IMPORTED_AT);

const legacy = normalizePortableSnapshot(state, { importedAt: IMPORTED_AT });
assert.equal(legacy.source, 'legacy-json');
assert.equal(legacy.activity, null);
assert.equal(legacy.appState.lastSaved, IMPORTED_AT);

// The stored record's revision is local bookkeeping and never travels in a backup.
const memoryDriver = createMemoryPersistenceDriver();
const adapter = createIndexedDbPersistenceAdapter({ driver: memoryDriver });
const stored = await adapter.createEvent({ name: activity.name, appState: makeState() });
await adapter.saveState(makeState());
assert.ok(Number.isInteger(memoryDriver.stores.eventSnapshots.get(stored.event.id).revision));
const reloaded = await adapter.loadCurrentEvent();
const backupFromStore = buildPortableSnapshot(reloaded.appState, {}, undefined, { activity: reloaded.event });
assert.equal(JSON.stringify(backupFromStore).includes('"revision"'), false, 'Portable backups must not contain revision');

const appSource = readAppSources(projectRoot);
const confirmDialogSource = read('src/components/ConfirmDialog.jsx');
const useExportSource = read('src/hooks/useExport.js');
const importModalSource = read('src/components/ImportGuestsModal.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');

assertIncludes(useExportSource, [
  'const currentEvent = options.currentEvent',
  'buildPortableSnapshot(state, workspaceSettings, undefined, { activity: currentEvent })',
  'buildPortableSnapshotExportConfirmConfig',
  '這份完整快照要加密嗎？',
  '不加密匯出',
  '加密匯出',
  'buildEncryptedPortableSnapshotFileName(buildPortableSnapshotFileName())',
], 'useExport must include current activity metadata and route encryption choice through the complete snapshot action with a distinct extension');
assertExcludes(useExportSource, [
  'exportEncryptedPortableSnapshot',
], 'useExport must not expose a second encrypted snapshot export callback');

assertIncludes(appSource, [
  'currentEvent,',
  'buildSnapshotImportConfirmConfig(portableSnapshot, currentEvent)',
  "secondaryLabel: '覆蓋目前活動'",
  "confirmLabel: '建立新活動'",
  'createEvent(buildImportedEventInput(portableSnapshot))',
  'await replaceContent({',
  'appState: portableSnapshot.appState,',
  '已建立新活動',
  '已覆蓋目前活動',
], 'App must support both import-as-new-event and overwrite-current-event flows');

assertIncludes(confirmDialogSource, [
  'secondaryLabel',
  'secondaryTone',
  'onSecondary',
], 'ConfirmDialog must support a secondary import action without moving JSX into hooks');

assertIncludes(importModalSource, [
  'Google Sheets 匯入',
  'Apps Script Web App URL',
  '從此網址匯入',
], 'Google Sheets must remain an explicit import-only source');

assertExcludes(`${appSource}\n${toolbarSource}\n${importModalSource}`, [
  'syncToGoogleSheets',
  '同步試算表',
  '同步到試算表',
  '寫回',
], 'Public UI must not reintroduce Google Sheets write-back');

console.log('Phase 4 activity backup smoke passed.');