import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAppSources } from './lib/read-module-sources.mjs';
import { buildInitialState } from '../src/utils/seatingStateCore.js';
import {
  createIndexedDbPersistenceAdapter,
  createMemoryPersistenceDriver,
  LOCAL_FIRST_STORE_NAMES,
} from '../src/utils/indexedDbPersistence.js';
import { createLocalSaveCoordinator } from '../src/utils/localSaveCoordinator.js';

const projectRoot = process.cwd();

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

const adapterSource = read('src/utils/indexedDbPersistence.js');
const packageJson = JSON.parse(read('package.json'));
const persistedStoreSource = read('src/hooks/usePersistedSeatingStore.js');
const appSource = readAppSources(projectRoot);
const appShellSource = read('src/components/AppShell.jsx');
const dashboardHomeSource = read('src/components/DashboardHome.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const errorBoundarySource = read('src/components/ErrorBoundary.jsx');

assertIncludes(adapterSource, [
  'createIndexedDbPersistenceAdapter',
  'createIndexedDbDriver',
  'indexedDBFactory.open',
  "events: 'events'",
  "eventSnapshots: 'eventSnapshots'",
  "settings: 'settings'",
  'createObjectStore',
  'saveState',
  'loadState',
], 'IndexedDB persistence adapter must own the public Local-first storage boundary and stores');

assert.deepEqual(
  Object.values(LOCAL_FIRST_STORE_NAMES).sort(),
  ['eventSnapshots', 'events', 'settings'].sort(),
  'Local-first store contract must include events, eventSnapshots, and settings'
);

const removedLegacyFiles = [
  'src/firebase.js',
  'src/hooks/useFirebase.js',
  'src/utils/legacyFirebasePersistence.js',
  'src/utils/manualSave.js',
  'src/utils/googleSheetsPayload.js',
  'src/utils/googleSheetsSyncResponse.js',
  'database.rules.json',
  '.firebaserc',
  'firebase.json',
  'scripts/check-phase0-firebase.mjs',
  'scripts/check-manual-save.mjs',
  'scripts/check-rtdb-rules.mjs',
  'scripts/check-phase2-google-sheets-sync.mjs',
];

for (const legacyFile of removedLegacyFiles) {
  assert.equal(
    existsSync(resolve(projectRoot, legacyFile)),
    false,
    `Legacy Firebase / Sheets write-back file must stay removed from the public branch: ${legacyFile}`
  );
}

assert.equal(
  Object.hasOwn(packageJson.dependencies ?? {}, 'firebase'),
  false,
  'Public package.json dependencies must not include firebase'
);
assert.equal(
  Object.hasOwn(packageJson.devDependencies ?? {}, 'firebase'),
  false,
  'Public package.json devDependencies must not include firebase'
);

assertExcludes(persistedStoreSource, [
  "../firebase",
  'useFirebaseListener',
  'saveStateToFirebase',
  'loadStateFromFirebase',
  'legacyFirebasePersistence',
  'Firebase',
  'fbReady',
], 'Public persisted store must not import or expose Firebase runtime details');

assertExcludes(read('src/utils/localSaveCoordinator.js'), [
  "../firebase",
  'legacyFirebasePersistence',
  'Firebase',
], 'Local save coordinator must not import or expose Firebase runtime details');

assertIncludes(persistedStoreSource, [
  'localFirstPersistenceAdapter',
  'createLocalSaveCoordinator',
  'storageReady',
  'storageStatus',
  'retryFailedSave',
], 'Public persisted store must use the Local-first adapter and expose local save status');

assertExcludes(`${appSource}\n${appShellSource}\n${dashboardHomeSource}\n${toolbarSource}\n${errorBoundarySource}`, [
  'Firebase',
  'firebaseStatus',
  'useFirebaseStatus',
  'syncToGoogleSheets',
  'performManualSave',
  'manualSave',
  'fbReady',
  'onSyncSheets',
  'btn-sync-sheets',
  '同步試算表',
  '同步到試算表',
  '同步排位結果到 Google Sheets',
], 'Public UI must not expose Firebase status, manual Firebase save, or Google Sheets write-back sync');

assertIncludes(`${appSource}\n${appShellSource}\n${dashboardHomeSource}\n${toolbarSource}\n${errorBoundarySource}`, [
  'storageReady',
  'storageStatus',
  '本機已啟用',
  '本機儲存失敗',
  '此瀏覽器 IndexedDB',
  '匯入賓客',
  '匯出備份',
  '匯入備份',
], 'Public UI must expose local storage status, Google Sheets import, and portable backup actions');

const memoryDriver = createMemoryPersistenceDriver();
const adapter = createIndexedDbPersistenceAdapter({ driver: memoryDriver });
const state = buildInitialState();
const mutatedState = {
  ...state,
  guests: [
    {
      id: 'guest-1',
      name: '測試賓客',
      category: '新郎親友',
      diet: '',
      tableId: null,
      source: 'manual',
      partyId: null,
      partyRole: 'primary',
      nameEdited: false,
    },
  ],
  unassignedGuestIds: ['guest-1'],
  partyRows: [
    {
      id: 'party-1',
      sourceName: '測試賓客',
      category: '新郎親友',
      tableLabel: '',
      headcount: 1,
      guestIds: ['guest-1'],
      source: 'manual',
    },
  ],
  lastSaved: '2026-06-22T00:00:00.000Z',
};

await adapter.saveState(mutatedState);
const restoredState = await adapter.loadState();
assert.deepEqual(restoredState, mutatedState, 'Local-first persistence adapter must round-trip the complete AppState');
assert.equal(memoryDriver.stores.events.size, 1, 'Adapter must create an event wrapper record for the AppState');
assert.equal(memoryDriver.stores.eventSnapshots.size, 1, 'Adapter must create the current event snapshot record');

// The persisted store's coordinator loads and saves through that same adapter boundary.
const coordinator = createLocalSaveCoordinator({ adapter, createChannel: () => null });
const loadedOnce = new Promise(resolveLoaded => {
  coordinator.subscribe(snapshot => { if (snapshot.storageReady) resolveLoaded(snapshot); });
});
coordinator.start();
assert.deepEqual((await loadedOnce).state.guests, mutatedState.guests, 'Coordinator must load through the adapter');
coordinator.setState(previous => ({ ...previous, lastSaved: '2026-06-23T00:00:00.000Z' }));
await coordinator.saveNow();
assert.equal((await adapter.loadState()).lastSaved, '2026-06-23T00:00:00.000Z', 'Coordinator must save through the adapter');
assert.equal(coordinator.getSnapshot().storageStatus, 'saved');
coordinator.stop();

console.log('Phase 1 Local-first persistence smoke passed.');
