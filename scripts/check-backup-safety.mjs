/**
 * Backup reminders and restore points, per activity.
 *
 * Runs the real store hook, coordinator and adapter over the memory driver (each
 * mounted hook is one browser tab), and renders the real dashboard and header.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSources } from './lib/read-module-sources.mjs';
import { createHarness, findAll, installBrowserGlobals, renderHook, sleep, textOf } from './lib/component-harness.mjs';

console.error = () => {};
console.warn = () => {};
installBrowserGlobals();

const harness = await createHarness();
const persistence = await harness.load('/src/utils/indexedDbPersistence.js');
const { usePersistedSeatingStore } = await harness.load('/src/hooks/usePersistedSeatingStore.js');
const { buildBackupReminder } = await harness.load('/src/utils/backupReminder.js');
const { buildInitialState } = await harness.load('/src/utils/seatingStateCore.js');
const { normalizeSeatingState } = await harness.load('/src/utils/seatingIntegrity.js');
const { createUndoSnapshot } = await harness.load('/src/hooks/useUndoRedo.js');
const { useExport } = await harness.load('/src/hooks/useExport.js');
const { buildPortableSnapshot } = await harness.load('/src/utils/portableSnapshot.js');
const { buildJsonBackup } = await harness.load('/src/utils/jsonExportBuilder.js');

const LEGACY_TIME_KEY = 'wedding-seating-last-backup-exported-at:v1';
const LEGACY_COUNT_KEY = 'wedding-seating-backup-change-count:v1';

const cases = [];
const test = (name, run) => cases.push({ name, run });
const openTabs = new Set();
const settle = () => sleep(25);

function createLocalStorage() {
  const items = new Map();
  return {
    items,
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => { items.delete(key); },
  };
}

/** One browser profile: stored data plus localStorage, shared by its tabs. */
function createProfile() {
  const driver = persistence.createMemoryPersistenceDriver();
  const control = { failRestorePoints: false };
  const updateEventMeta = driver.updateEventMeta;
  if (updateEventMeta) {
    driver.updateEventMeta = async (eventId, change, setting) => {
      if (setting && control.failRestorePoints) throw new Error('QuotaExceededError');
      return updateEventMeta(eventId, change, setting);
    };
  }
  return { driver, control, stores: driver.stores, local: createLocalStorage() };
}

async function openTab(profile) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: profile.local });
  const adapter = persistence.createIndexedDbPersistenceAdapter({ driver: profile.driver });
  const tab = renderHook(() => usePersistedSeatingStore({ adapter }));
  openTabs.add(tab);
  await settle();
  return tab;
}

const guest = name => ({ id: `guest-${name}`, name, category: '其他', diet: '', tableId: null });
const addGuests = (...names) => state => ({
  ...state,
  guests: [...state.guests, ...names.map(guest)],
  unassignedGuestIds: [...state.unassignedGuestIds, ...names.map(name => guest(name).id)],
  lastSaved: new Date().toISOString(),
});

/** One user action: update, then let the autosave finish. */
async function edit(tab, update, options) {
  tab.current.setState(update, options);
  await tab.current.saveNow();
  await settle();
}

const storedEvent = (profile, id = 'default-event') => profile.stores.events.get(id);
const storedCount = (profile, id) => storedEvent(profile, id)?.changeCountSinceBackup ?? 0;
const restorePointKeys = profile => [...profile.stores.settings.keys()].filter(key => key.startsWith('restore-point:'));
const reminderFor = tab => buildBackupReminder({
  state: tab.current.state,
  activity: tab.current.currentEvent,
  lastBackupExportedAt: tab.current.backup.lastExportedAt,
  importSummary: tab.current.backup.largeImport,
  changeCountSinceBackup: tab.current.backup.changeCount,
});

// ── which activities need a backup ──────────────────────────────

test('an untouched activity shows no backup warning, whatever its table setup', () => {
  for (const options of [{}, { tableCount: 20, defaultTableCapacity: 12 }, { tableCount: 6, defaultTableType: 'long' }]) {
    const reminder = buildBackupReminder({ state: buildInitialState(options), activity: options });
    assert.deepEqual(reminder.reasons, [], JSON.stringify(options));
    assert.equal(reminder.shouldRemind, false);
  }
  // Cleared activities get the default tables back, whatever they were created with.
  assert.equal(buildBackupReminder({ state: buildInitialState(), activity: { tableCount: 20 } }).shouldRemind, false);
  assert.equal(buildBackupReminder().shouldRemind, false);
});

test('anything the user arranged does need a backup', () => {
  const blank = buildInitialState();
  const [first, ...rest] = blank.tables;
  for (const [label, state] of [
    ['a guest', { ...blank, guests: [guest('甲')] }],
    ['a venue element', { ...blank, venueElements: [{ id: 'v1' }] }],
    ['a moved table', { ...blank, tablePositions: { [first.id]: { x: 1, y: 2 } } }],
    ['a renamed table', { ...blank, tables: [{ ...first, label: '主桌' }, ...rest] }],
    ['an added table', { ...blank, tables: [...blank.tables, { ...first, id: 'new', label: '11桌' }] }],
    ['a removed table', { ...blank, tables: rest }],
    ['no tables left', { ...blank, tables: [] }],
    ['another capacity', { ...blank, tables: [{ ...first, seats: 12 }, ...rest] }],
  ]) {
    assert.equal(buildBackupReminder({ state }).reasons.some(reason => reason.id === 'no-backup'), true, label);
  }
});

test('the header and the dashboard stay quiet for a new activity', async () => {
  const { default: AppShell } = await harness.load('/src/components/AppShell.jsx');
  const shell = renderHook(() => AppShell({ tabs: [], hasBackupContent: false }), { runEffects: false });
  const [warning] = findAll(shell.current, node => node.props['data-tour'] === 'backup-warning');
  assert.equal(textOf(warning), '尚無需備份');

  const { default: DashboardHome } = await harness.load('/src/components/DashboardHome.jsx');
  const state = buildInitialState();
  const stats = { assignedSeats: 0, seatTotal: 0, partyTotal: 0, unassignedSeats: 0 };
  const dashboard = renderHook(() => DashboardHome({ state, stats, currentEvent: {} }), { runEffects: false });
  const [notice] = findAll(dashboard.current, node => node.props.className === 'dashboard-home__local-notice-actions');
  assert.equal(textOf(notice).includes('尚未備份'), false, textOf(notice));
});

test('the dashboard passes the large import on to the reminder', async () => {
  const { default: DashboardHome } = await harness.load('/src/components/DashboardHome.jsx');
  const state = addGuests('甲')(buildInitialState());
  const stats = { assignedSeats: 0, seatTotal: 1, partyTotal: 1, unassignedSeats: 1 };
  const largeImport = { sourceRows: 30, importedAt: '2026-02-01T00:00:00.000Z' };
  const dashboard = renderHook(() => DashboardHome({
    state, stats, currentEvent: {}, largeImport, importSummary: largeImport,
    lastBackupExportedAt: null,
  }), { runEffects: false });
  const [notice] = findAll(dashboard.current, node => node.props.className === 'dashboard-home__local-notice-actions');
  assert.match(textOf(notice), /大量匯入 30 列後尚未備份/);
});

// ── counting changes ────────────────────────────────────────────

test('each real edit counts once and survives a reload', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  assert.equal(storedCount(profile), 0, 'loading is not an edit');

  await edit(tab, addGuests('甲'));
  await edit(tab, addGuests('乙'));
  assert.equal(storedCount(profile), 2);
  assert.equal(tab.current.backup.changeCount, 2);

  const reloaded = await openTab(profile);
  assert.equal(reloaded.current.backup.changeCount, 2);
  assert.equal(storedCount(profile), 2);
});

test('saves that change nothing are not counted', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));

  await edit(tab, state => ({ ...state, lastSaved: new Date().toISOString() }));
  await edit(tab, state => JSON.parse(JSON.stringify(state)));
  await tab.current.saveNow();
  assert.equal(storedCount(profile), 1);
});

test('several updates from one action count as one change', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  const [first, second] = tab.current.state.tables;
  for (const [index, table] of [first, second].entries()) {
    tab.current.setState(state => ({ ...state, tablePositions: { ...state.tablePositions, [table.id]: { x: index, y: 9 } } }));
  }
  await tab.current.saveNow();
  assert.equal(storedCount(profile), 1);
});

test('an edit kept while leaving the page is counted once, saved or not', async () => {
  for (const saved of [true, false]) {
    const profile = createProfile();
    const listeners = new Map();
    globalThis.window = { ...globalThis.window, addEventListener: (type, listener) => listeners.set(type, listener) };
    const tab = await openTab(profile);
    installBrowserGlobals();
    const { saveSnapshot } = profile.driver;
    if (!saved) profile.driver.saveSnapshot = () => new Promise(() => {});
    tab.current.setState(addGuests('甲'));
    listeners.get('pagehide')();
    await settle();
    profile.driver.saveSnapshot = saveSnapshot;
    assert.equal(storedCount(profile), saved ? 1 : 0);

    const reloaded = await openTab(profile);
    assert.equal(reloaded.current.state.guests.length, 1);
    assert.equal(reloaded.current.backup.changeCount, 1);
  }
});

test('a recovery record from the previous version counts as one change', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  const appState = addGuests('舊版紀錄')(tab.current.state);
  const revision = profile.stores.eventSnapshots.get('default-event').revision;
  profile.local.setItem('wedding-seating-recovery:v1:default-event:old-tab', JSON.stringify({
    version: 1, eventId: 'default-event', baseRevision: revision, writer: { tab: 'old-tab', seq: 7 },
    event: tab.current.currentEvent, appState, savedAt: new Date().toISOString(),
  }));
  const reloaded = await openTab(profile);
  assert.equal(reloaded.current.state.guests.length, 1);
  assert.equal(reloaded.current.backup.changeCount, 1);
});

test('the change count reminder fires after enough edits since a backup', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await tab.current.markBackedUp();
  assert.equal(reminderFor(tab).shouldRemind, false);

  for (let index = 0; index < 25; index += 1) await edit(tab, addGuests(`客${index}`));
  assert.deepEqual(reminderFor(tab).reasons.map(reason => reason.label), ['備份後已修改 25 次']);
});

// ── backups belong to one activity ──────────────────────────────

test('backing up one activity resets only that activity', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  const { event: second } = await tab.current.createEvent({ name: '第二場' });
  await settle();
  await edit(tab, addGuests('乙'));
  assert.equal(tab.current.backup.changeCount, 1, 'switching and creating are not edits');

  await tab.current.switchEvent('default-event');
  await settle();
  await tab.current.markBackedUp('default-event', '2026-03-01T00:00:00.000Z');
  assert.equal(storedEvent(profile).lastExportedAt, '2026-03-01T00:00:00.000Z');
  assert.equal(storedCount(profile), 0);
  assert.equal(storedEvent(profile, second.id).lastExportedAt, null);
  assert.equal(storedCount(profile, second.id), 1);

  await tab.current.updateEvent(undefined, { name: '改名' });
  assert.equal(storedEvent(profile).lastExportedAt, '2026-03-01T00:00:00.000Z', 'editing details keeps it');
});

test('an edit made after the file was built stays counted', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  const marking = tab.current.markBackedUp();
  tab.current.setState(addGuests('匯出後新增'));
  await marking;
  await tab.current.saveNow();
  assert.equal(storedCount(profile), 1);
});

test('a duplicate, and a copy saved after a conflict, start as not backed up', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'), { largeImportRows: 30 });
  await tab.current.createRestorePoint('clear');
  await tab.current.markBackedUp();
  await edit(tab, addGuests('乙'), { largeImportRows: 30 });

  const { event: copy } = await tab.current.duplicateEvent('default-event');
  const stored = storedEvent(profile, copy.id);
  assert.equal(stored.lastExportedAt, null);
  for (const key of ['changeCountSinceBackup', 'largeImport', 'restorePoint']) assert.equal(stored[key], undefined, key);
  assert.equal(restorePointKeys(profile).length, 1, 'the restore point is not copied');
  assert.equal(profile.stores.eventSnapshots.get(copy.id).appState.largeImport, undefined);
  assert.equal(storedCount(profile), 1, 'the original keeps its own count');
});

test('a tab that is behind cannot mark the newer stored version as backed up', async () => {
  const profile = createProfile();
  const stale = await openTab(profile);
  const active = await openTab(profile);
  stale.current.setState(addGuests('舊分頁'));
  await edit(active, addGuests('新分頁'));
  await settle();

  const result = await stale.current.markBackedUp();
  assert.equal(result.success, false);
  assert.equal(storedEvent(profile).lastExportedAt, null);
  assert.equal(storedCount(profile), 1);
});

test('recording a backup in one tab causes no conflict in another', async () => {
  const profile = createProfile();
  const first = await openTab(profile);
  await edit(first, addGuests('甲'));
  const second = await openTab(profile);

  await first.current.markBackedUp('default-event', '2026-03-01T00:00:00.000Z');
  await first.current.createRestorePoint('clear');
  await settle();
  assert.equal(second.current.conflict, null);
  assert.equal(second.current.backup.lastExportedAt, '2026-03-01T00:00:00.000Z', 'the other tab is updated');
  assert.equal(second.current.backup.restorePoint.reason, 'clear');

  await edit(second, addGuests('乙'));
  assert.equal(second.current.conflict, null);
  assert.equal(storedEvent(profile).lastExportedAt, '2026-03-01T00:00:00.000Z');
  assert.equal(storedCount(profile), 1);
});

// ── large imports ───────────────────────────────────────────────

test('a large import reminds until the next backup, also after a reload', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await tab.current.markBackedUp();
  await sleep(5);
  await edit(tab, addGuests('乙'), { largeImportRows: 19 });
  assert.equal(reminderFor(tab).reasons.length, 0, '19 rows is not large');
  await edit(tab, addGuests('丙'), { largeImportRows: 20 });

  const reloaded = await openTab(profile);
  assert.deepEqual(reminderFor(reloaded).reasons.map(reason => reason.id), ['large-import']);
  await sleep(5);
  await reloaded.current.markBackedUp();
  assert.equal(reminderFor(reloaded).shouldRemind, false);
  assert.equal(storedEvent(profile).largeImport, undefined);
});

test('the import flow waits for the restore point, and reports the row count', async () => {
  const { useGuestImportFlow } = await harness.load('/src/hooks/useGuestImportFlow.js');
  const noop = () => {};
  const imported = [];
  let answer;
  const flow = renderHook(() => useGuestImportFlow({
    importGuests: (rows, options) => { imported.push(options); return { added: rows.length, skipped: 0 }; },
    onImported: noop,
    toast: { info: noop, success: noop, warn: noop, error: noop },
    beforeImport: (rows, options) => (options.sourceRowCount ? new Promise(resolve => { answer = resolve; }) : undefined),
  }));
  const rows = [{ name: '甲' }];

  assert.equal(flow.current.handleImportRows(rows), true, 'nothing to wait for imports right away');
  const refused = flow.current.handleImportRows(rows, { sourceRowCount: 40 });
  assert.equal(flow.current.handleImportRows(rows), false, 'no second import while waiting');
  answer(false);
  assert.equal(await refused, false);
  assert.equal(imported.length, 1);

  const accepted = flow.current.handleImportRows(rows, { sourceRowCount: 40 });
  answer(true);
  assert.equal(await accepted, true);
  assert.equal(imported[1].largeImportRows, 40);
});

// ── the large-import reminder follows the imported data ─────────

const largeImportRows = tab => (
  reminderFor(tab).reasons.some(reason => reason.id === 'large-import') ? tab.current.backup.largeImport.sourceRows : null
);

/** A backed-up activity that then takes in 25 rows. */
async function tabWithLargeImport(profile) {
  const tab = await openTab(profile);
  await edit(tab, addGuests('原有'));
  await tab.current.markBackedUp();
  await sleep(5); // the import is clearly later than the backup
  await tab.current.createRestorePoint('large-import');
  await edit(tab, addGuests('匯入'), { largeImportRows: 25 });
  assert.equal(largeImportRows(tab), 25);
  return tab;
}

/** What the app does when the restore point is used. */
async function useRestorePoint(tab) {
  const record = await tab.current.readRestorePoint();
  await edit(tab, () => record.appState);
}

test('clearing removes the large import reminder, restoring the cleared data brings it back', async () => {
  const profile = createProfile();
  const tab = await tabWithLargeImport(profile);
  await tab.current.createRestorePoint('clear');
  await edit(tab, () => buildInitialState());
  await edit(tab, addGuests('清除後手動新增'));
  assert.equal(largeImportRows(tab), null, 'after clearing');

  const reloaded = await openTab(profile);
  assert.equal(largeImportRows(reloaded), null, 'after clearing and reloading');
  await useRestorePoint(reloaded);
  assert.equal(largeImportRows(reloaded), 25, 'after restoring');
  assert.equal(largeImportRows(await openTab(profile)), 25, 'after restoring and reloading');
});

test('restoring the data from before the import removes the reminder', async () => {
  const profile = createProfile();
  const tab = await tabWithLargeImport(profile);
  await useRestorePoint(tab);
  assert.equal(largeImportRows(tab), null);
  assert.equal(largeImportRows(await openTab(profile)), null, 'after reload');
});

test('a clear that only the unload record caught also removes the reminder', async () => {
  const profile = createProfile();
  const listeners = new Map();
  globalThis.window = { ...globalThis.window, addEventListener: (type, listener) => listeners.set(type, listener) };
  const tab = await tabWithLargeImport(profile);
  installBrowserGlobals();
  const { saveSnapshot } = profile.driver;
  profile.driver.saveSnapshot = () => new Promise(() => {});
  tab.current.setState(buildInitialState());
  listeners.get('pagehide')();
  await settle();
  profile.driver.saveSnapshot = saveSnapshot;

  const reloaded = await openTab(profile);
  await edit(reloaded, addGuests('手動'));
  assert.equal(largeImportRows(reloaded), null);
});

test('undo takes the large import reminder away and redo brings it back', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  // What the app does for undo and redo (restoreHistorySnapshot in App.jsx).
  const goTo = snapshot => edit(tab, state => (
    normalizeSeatingState({ ...state, largeImport: undefined, ...snapshot.appState })
  ));
  await edit(tab, addGuests('原有'));
  await tab.current.markBackedUp();
  await sleep(5);
  const before = createUndoSnapshot(tab.current.state);
  await edit(tab, addGuests('匯入'), { largeImportRows: 25 });
  const first = createUndoSnapshot(tab.current.state);
  await edit(tab, addGuests('再匯入'), { largeImportRows: 40 });
  const second = createUndoSnapshot(tab.current.state);
  assert.equal(largeImportRows(tab), 40);

  await goTo(first);
  assert.equal(largeImportRows(tab), 25, 'the earlier import is still there');
  await goTo(before);
  assert.equal(largeImportRows(tab), null, 'both imports undone');
  await goTo(second);
  assert.equal(largeImportRows(tab), 40, 'redone');

  // A backup taken while the imports were undone does not contain them.
  await goTo(before);
  await tab.current.markBackedUp();
  await goTo(second);
  assert.equal(largeImportRows(tab), 40, 'redone after a backup that lacked it');

  // One that did contain them settles it, for the earlier import too.
  await tab.current.markBackedUp();
  await goTo(before);
  await goTo(second);
  assert.equal(largeImportRows(tab), null, 'redo of backed-up data');
  await goTo(first);
  assert.equal(largeImportRows(tab), null, 'the earlier import was in that backup');
  // `goTo` above has to stay what the app really does.
  assert.match(readAppSources(), /largeImport: undefined,\s+\.\.\.snapshot\.appState/);
});

test('a backup recorded in one tab settles the large import in the other', async () => {
  const profile = createProfile();
  const first = await tabWithLargeImport(profile);
  const second = await openTab(profile);
  assert.equal(largeImportRows(second), 25);
  await first.current.markBackedUp();
  await settle();
  assert.equal(largeImportRows(second), null);
  assert.equal(second.current.conflict, null);
});

test('backup files do not carry the import mark', async () => {
  const tab = await tabWithLargeImport(createProfile());
  assert.equal(buildPortableSnapshot(tab.current.state).appState.largeImport, undefined);
  assert.equal(buildJsonBackup(tab.current.state).largeImport, undefined);
});

// ── edits made while an export is still running ─────────────────

/** Runs the real encrypted export; `during` happens after the file content was taken. */
async function exportEncrypted(tab, during, whileChoosing = () => {}) {
  let prompts = 0;
  let marking;
  globalThis.document.createElement = () => ({ click() {} });
  globalThis.document.body = { appendChild() {}, removeChild() {} };
  globalThis.window.prompt = () => {
    prompts += 1;
    if (prompts === 2) {
      // The clock moves on between taking the content and the edit.
      for (const start = Date.now(); Date.now() - start < 5;);
      during();
    }
    return 'passphrase-1234';
  };
  // Wired the way the app wires it.
  const exporter = renderHook(() => useExport(tab.current.state, {
    currentEvent: tab.current.currentEvent,
    requestConfirm: async () => {
      whileChoosing();
      return true;
    },
    takeBackupBaseline: tab.current.getBackupBaseline,
    onPortableSnapshotExported: (exportedAt, activityId, baseline) => {
      marking = tab.current.markBackedUp(activityId, exportedAt, baseline);
    },
  }), { runEffects: false });
  const result = await exporter.current.exportPortableSnapshot();
  assert.equal(result.status, 'success', String(result.error?.message));
  assert.equal((await marking).success, true);
  await tab.current.saveNow();
  await settle();
}

test('edits made while an encrypted export runs are not counted as backed up', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await edit(tab, addGuests('乙'));
  await exportEncrypted(tab, () => tab.current.setState(addGuests('匯出期間新增')));
  assert.equal(storedCount(profile), 1);
});

test('an edit made while the export dialog is open is not counted as backed up', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await exportEncrypted(tab, () => {}, () => tab.current.setState(addGuests('對話框開啟時新增')));
  assert.equal(storedCount(profile), 1);
});

test('a large import made while an encrypted export runs still reminds', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await exportEncrypted(tab, () => tab.current.setState(addGuests('匯出期間匯入'), { largeImportRows: 25 }));
  assert.equal(largeImportRows(tab), 25);
  assert.equal(largeImportRows(await openTab(profile)), 25, 'after reload');
});

// ── old global keys ─────────────────────────────────────────────

test('the old backup time moves to the only activity, then the old keys go', async () => {
  const profile = createProfile();
  const seed = await openTab(profile);
  await edit(seed, addGuests('甲'));
  seed.unmount();
  profile.local.setItem(LEGACY_TIME_KEY, '2026-01-05T08:00:00.000Z');
  profile.local.setItem(LEGACY_COUNT_KEY, '3');

  const tab = await openTab(profile);
  assert.equal(tab.current.backup.lastExportedAt, '2026-01-05T08:00:00.000Z');
  assert.equal(storedEvent(profile).lastExportedAt, '2026-01-05T08:00:00.000Z');
  assert.equal(profile.local.getItem(LEGACY_TIME_KEY), null);
  assert.equal(profile.local.getItem(LEGACY_COUNT_KEY), null);
  assert.equal(tab.current.conflict, null);
});

test('with several activities the old backup time is not guessed', async () => {
  const profile = createProfile();
  const seed = await openTab(profile);
  await seed.current.createEvent({ name: '第二場' });
  seed.unmount();
  profile.local.setItem(LEGACY_TIME_KEY, '2026-01-05T08:00:00.000Z');

  await openTab(profile);
  assert.deepEqual([...profile.stores.events.values()].map(event => event.lastExportedAt), [null, null]);
  assert.equal(profile.local.getItem(LEGACY_TIME_KEY), null);
});

test('records without the new fields still load', async () => {
  const profile = createProfile();
  const state = addGuests('舊資料')(buildInitialState());
  profile.stores.events.set('default-event', { id: 'default-event', name: '舊活動', updatedAt: '2025-01-01T00:00:00.000Z' });
  profile.stores.eventSnapshots.set('default-event', { id: 'default-event', eventId: 'default-event', appState: state });
  const tab = await openTab(profile);
  assert.equal(tab.current.state.guests[0].name, '舊資料');
  assert.deepEqual(tab.current.backup, { lastExportedAt: null, changeCount: 0, largeImport: null, restorePoint: null });
});

// ── restore points ──────────────────────────────────────────────

test('a restore point keeps the content before clearing, latest only', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  assert.deepEqual(await tab.current.createRestorePoint('clear'), { success: true });
  await edit(tab, () => buildInitialState());
  assert.equal(tab.current.backup.restorePoint.guestCount, 1);
  assert.equal((await tab.current.readRestorePoint()).appState.guests[0].name, '甲');

  // Clearing an already blank activity must not replace the useful restore point.
  assert.deepEqual(await tab.current.createRestorePoint('clear'), { success: true, skipped: true });
  assert.equal((await tab.current.readRestorePoint()).appState.guests.length, 1);

  await edit(tab, addGuests('乙', '丙'));
  await tab.current.createRestorePoint('large-import');
  assert.equal((await tab.current.readRestorePoint()).appState.guests.length, 2);
  assert.equal(restorePointKeys(profile).length, 1);
});

test('a restore point that cannot be saved is reported', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  profile.control.failRestorePoints = true;
  const result = await tab.current.createRestorePoint('clear');
  assert.equal(result.success, false);
  assert.equal(result.reason, 'storage');
  assert.equal(storedEvent(profile).restorePoint, undefined);
  assert.equal(tab.current.conflict, null);
});

test('deleting an activity and clearing all data delete restore points', async () => {
  const profile = createProfile();
  const tab = await openTab(profile);
  await edit(tab, addGuests('甲'));
  await tab.current.createRestorePoint('clear');
  const { event: second } = await tab.current.createEvent({ name: '第二場' });
  await settle();
  await edit(tab, addGuests('乙'));
  await tab.current.createRestorePoint('clear');
  assert.equal(restorePointKeys(profile).length, 2);

  await tab.current.deleteEvent(second.id);
  assert.deepEqual(restorePointKeys(profile), ['restore-point:default-event']);

  profile.local.setItem(LEGACY_TIME_KEY, '2026-01-05T08:00:00.000Z');
  await tab.current.clearAllLocalData();
  assert.deepEqual(restorePointKeys(profile), []);
  assert.equal(profile.local.getItem(LEGACY_TIME_KEY), null);
});

// ── persistent storage ──────────────────────────────────────────

test('persistent storage is requested once, after the first real edit, and never throws', async () => {
  let requests = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { storage: { persist: async () => { requests += 1; throw new Error('denied'); } } },
  });
  try {
    const profile = createProfile();
    const tab = await openTab(profile);
    await edit(tab, state => ({ ...state, lastSaved: new Date().toISOString() }));
    assert.equal(requests, 0);
    await edit(tab, addGuests('甲'));
    await edit(tab, addGuests('乙'));
    const reloaded = await openTab(profile);
    await edit(reloaded, addGuests('丙'));
    assert.equal(requests, 1);
    assert.equal(reloaded.current.saveFailure, null);
  } finally {
    Object.defineProperty(globalThis, 'navigator', original);
  }
});

// ── runner ──────────────────────────────────────────────────────

const failures = [];
for (const { name, run } of cases) {
  installBrowserGlobals();
  try {
    await Promise.race([
      run(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), 8000).unref()),
    ]);
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`  FAIL ${name}: ${String(error.message).split('\n')[0]}`);
  }
  openTabs.forEach(tab => tab.unmount());
  openTabs.clear();
  await settle();
}
await harness.close();

if (failures.length > 0) {
  console.log(`Backup safety check failed: ${failures.length}/${cases.length}`);
  process.exit(1);
}
console.log(`Backup safety check passed (${cases.length} cases).`);
process.exit(0);
