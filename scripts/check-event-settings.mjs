/**
 * Per-activity settings: migration from the old global copy, isolation between
 * activities through every activity flow, backups, and the couple-name font.
 * Runs the real coordinator, IndexedDB adapter (memory driver) and hooks.
 */
import assert from 'node:assert/strict';
import { brotliDecompressSync } from 'node:zlib';
import { createHarness, renderHook, sleep } from './lib/component-harness.mjs';

const harness = await createHarness();
const settings = await harness.load('/src/utils/eventSettings.js');
const workspace = await harness.load('/src/utils/workspaceSettings.js');
const persistence = await harness.load('/src/utils/indexedDbPersistence.js');
const { createLocalSaveCoordinator } = await harness.load('/src/utils/localSaveCoordinator.js');
const { useWorkspaceSettings } = await harness.load('/src/hooks/useWorkspaceSettings.js');
const snapshots = await harness.load('/src/utils/portableSnapshot.js');
const typography = await harness.load('/src/utils/weddingFloorTypography.js');
const { buildInitialState } = await harness.load('/src/utils/seatingStateCore.js');
const labels = await harness.load('/src/utils/floorDesignLabelOverrides.js');

console.warn = () => {};
console.error = () => {};

const LEGACY = workspace.WORKSPACE_SETTINGS_STORAGE_KEY;
const OVERRIDE_KEY = labels.buildFloorDesignLabelOverrideStorageKey('layout-a');

function createLocalStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    failOn: null,
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem(key, value) {
      if (this.failOn?.(key)) throw new Error('QuotaExceededError');
      items.set(key, String(value));
    },
    removeItem: key => { items.delete(key); },
  };
}

const useGlobalStorage = storage => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });

const legacySettings = (groomName, brideName) => JSON.stringify({
  coupleNames: { groomName, brideName },
  floorPlan: { zoom: 0.9, canvasWidth: 2000, canvasHeight: 2600, tablesLocked: true },
  floorDesignExport: { horizontal: 12, vertical: 8 },
});

const guest = { id: 'g1', name: '測試賓客', category: '其他', diet: '', tableId: null };
const stateWithGuest = () => ({ ...buildInitialState(), guests: [guest], unassignedGuestIds: ['g1'] });
const names = (storage, id) => settings.readEventSettings(id, storage).coupleNames;
const keysOf = (storage, id) => [...storage.items.keys()]
  .filter(key => key.startsWith(`${settings.EVENT_STORAGE_PREFIX}${encodeURIComponent(id)}:`));

async function open({ driver, storage }) {
  useGlobalStorage(storage);
  const adapter = persistence.createIndexedDbPersistenceAdapter({ driver });
  const coordinator = createLocalSaveCoordinator({
    adapter,
    storage,
    createChannel: () => null,
    requestPersistence: () => {},
    debounceMs: 5,
  });
  coordinator.start();
  await sleep(20);
  return { coordinator, adapter, current: () => coordinator.getSnapshot().currentEvent };
}

/** A profile as the previous version left it: activities, one global settings copy. */
async function oldProfile(initial, eventNames = ['婚禮 A', '婚禮 B']) {
  const driver = persistence.createMemoryPersistenceDriver();
  const adapter = persistence.createIndexedDbPersistenceAdapter({ driver });
  const ids = [];
  for (const name of eventNames) ids.push((await adapter.createEvent({ name, appState: stateWithGuest() })).event.id);
  return { driver, storage: createLocalStorage(initial), ids };
}

// ── Migration ──────────────────────────────────────────────────────────────
{
  const profile = await oldProfile({
    [LEGACY]: legacySettings('Jeremy', 'Yuri'),
    [OVERRIDE_KEY]: JSON.stringify({ g1: { x: 1, y: 2 } }),
  });
  const before = new Map(profile.storage.items);
  await open(profile);

  for (const id of profile.ids) {
    const migrated = settings.readEventSettings(id, profile.storage);
    assert.deepEqual(migrated.coupleNames, { groomName: 'Jeremy', brideName: 'Yuri' }, 'saved Jeremy/Yuri are kept');
    assert.equal(migrated.floorPlan.canvasWidth, 2000);
    assert.equal(migrated.floorPlan.tablesLocked, true);
    assert.equal(migrated.floorDesignExport.horizontal, 12);
    assert.deepEqual(
      labels.readFloorDesignLabelOverrides(OVERRIDE_KEY, settings.createEventStorage(id, profile.storage)),
      { g1: { x: 1, y: 2 } },
    );
  }
  for (const [key, value] of before) assert.equal(profile.storage.getItem(key), value, `legacy key ${key} is untouched`);

  // Idempotent: a second run neither overwrites edits nor brings removed overrides back.
  const [first, second] = profile.ids;
  settings.writeEventSettings(first, { coupleNames: { groomName: '阿明', brideName: '小美' } }, profile.storage);
  labels.persistFloorDesignLabelOverrides(OVERRIDE_KEY, {}, settings.createEventStorage(first, profile.storage));
  profile.storage.removeItem(settings.EVENT_SETTINGS_MIGRATION_KEY);
  await settings.migrateEventSettings({ events: profile.ids.map(id => ({ id })), storage: profile.storage });
  assert.deepEqual(names(profile.storage, first), { groomName: '阿明', brideName: '小美' });
  assert.deepEqual(
    labels.readFloorDesignLabelOverrides(OVERRIDE_KEY, settings.createEventStorage(first, profile.storage)),
    {},
  );
  assert.deepEqual(names(profile.storage, second), { groomName: 'Jeremy', brideName: 'Yuri' });
}

{
  // Interrupted part-way: the next load finishes, and meanwhile nothing looks different.
  const profile = await oldProfile({ [LEGACY]: legacySettings('大雄', '靜香') });
  const [first, second] = profile.ids;
  const events = profile.ids.map(id => ({ id }));
  profile.storage.failOn = key => key === settings.eventSettingsKey(second);

  const interrupted = await settings.migrateEventSettings({ events, storage: profile.storage });
  assert.equal(interrupted.status, 'failed');
  assert.equal(profile.storage.getItem(settings.EVENT_SETTINGS_MIGRATION_KEY), null);
  assert.equal(names(profile.storage, second).groomName, '大雄', 'unmigrated activity still shows the old names');

  profile.storage.failOn = null;
  settings.writeEventSettings(first, { coupleNames: { groomName: '改過', brideName: '靜香' } }, profile.storage);
  assert.equal((await settings.migrateEventSettings({ events, storage: profile.storage })).status, 'migrated');
  assert.equal(names(profile.storage, first).groomName, '改過');
  assert.equal(names(profile.storage, second).groomName, '大雄');
  assert.equal(profile.storage.getItem(LEGACY), legacySettings('大雄', '靜香'));
}

{
  // A new user: neutral names, also after reloading.
  const profile = { driver: persistence.createMemoryPersistenceDriver(), storage: createLocalStorage() };
  const tab = await open(profile);
  assert.deepEqual(names(profile.storage, tab.current().id), { groomName: '新郎', brideName: '新娘' });
  const again = await open(profile);
  assert.deepEqual(names(profile.storage, again.current().id), { groomName: '新郎', brideName: '新娘' });
}

{
  // Data whose old settings are gone showed the old defaults, so it keeps them.
  const profile = await oldProfile({}, ['有資料的活動']);
  await open(profile);
  assert.deepEqual(names(profile.storage, profile.ids[0]), { groomName: 'Jeremy', brideName: 'Yuri' });
}

{
  // An empty saved name was displayed as the old default.
  const profile = await oldProfile({ [LEGACY]: legacySettings('', '小美') }, ['A']);
  await open(profile);
  assert.deepEqual(names(profile.storage, profile.ids[0]), { groomName: 'Jeremy', brideName: '小美' });
}

// ── Activity flows ─────────────────────────────────────────────────────────
{
  const profile = await oldProfile({ [LEGACY]: legacySettings('舊郎', '舊娘') }, ['婚禮 A']);
  const tab = await open(profile);
  const a = tab.current().id;
  const scoped = id => settings.createEventStorage(id, profile.storage);
  labels.persistFloorDesignLabelOverrides(OVERRIDE_KEY, { g1: { x: 3, y: 4 } }, scoped(a));

  const b = (await tab.coordinator.createEvent({ name: 'B' })).event.id;
  assert.deepEqual(names(profile.storage, b), { groomName: '新郎', brideName: '新娘' });
  assert.deepEqual(labels.readAllFloorDesignLabelOverrides(scoped(b)), {});

  settings.writeEventSettings(b, { coupleNames: { groomName: 'B郎', brideName: 'B娘' } }, profile.storage);
  assert.equal(names(profile.storage, a).groomName, '舊郎', 'changing B never affects A');

  // Duplicate: a copy that then diverges.
  const copy = (await tab.coordinator.duplicateEvent(a)).event.id;
  assert.equal(names(profile.storage, copy).groomName, '舊郎');
  assert.deepEqual(labels.readAllFloorDesignLabelOverrides(scoped(copy)), { [OVERRIDE_KEY]: { g1: { x: 3, y: 4 } } });
  settings.writeEventSettings(copy, { coupleNames: { groomName: '複本郎', brideName: '複本娘' } }, profile.storage);
  assert.equal(names(profile.storage, a).groomName, '舊郎');

  // Restore a backup as a new activity: others stay as they were.
  const restored = (await tab.coordinator.createEvent({
    name: '還原活動',
    workspaceBundle: {
      workspaceSettings: { coupleNames: { groomName: '備份郎', brideName: '備份娘' } },
      floorDesignOverrides: { label: { [OVERRIDE_KEY]: { g1: { x: 9, y: 9 } } } },
    },
  })).event.id;
  assert.equal(names(profile.storage, restored).groomName, '備份郎');
  assert.deepEqual(labels.readAllFloorDesignLabelOverrides(scoped(restored)), { [OVERRIDE_KEY]: { g1: { x: 9, y: 9 } } });
  assert.equal(names(profile.storage, a).groomName, '舊郎');
  assert.equal(names(profile.storage, b).groomName, 'B郎');
  assert.deepEqual(labels.readAllFloorDesignLabelOverrides(scoped(a)), { [OVERRIDE_KEY]: { g1: { x: 3, y: 4 } } });

  // A backup of one activity holds only its own settings and overrides.
  useGlobalStorage(profile.storage);
  const backup = snapshots.buildPortableSnapshot(
    stateWithGuest(),
    settings.readEventSettings(copy, profile.storage),
    undefined,
    { activity: { id: copy, name: '複本' } },
  );
  assert.equal(backup.workspaceSettings.coupleNames.groomName, '複本郎');
  assert.deepEqual(backup.localStorage.floorDesignLabelOverrides, { [OVERRIDE_KEY]: { g1: { x: 3, y: 4 } } });

  // Clearing and large imports change no settings, so their points hold none and
  // restoring one keeps what the user changed afterwards.
  await tab.coordinator.switchEvent(a);
  tab.coordinator.setState(stateWithGuest());
  for (const reason of ['clear', 'large-import']) {
    assert.equal((await tab.coordinator.createRestorePoint(reason)).success, true);
    assert.equal((await tab.coordinator.readRestorePoint()).eventBundle, undefined, reason);
  }
  tab.coordinator.setState(buildInitialState()); // what "clear current activity" does
  settings.writeEventSettings(a, { coupleNames: { groomName: '清除後改的', brideName: '舊娘' } }, profile.storage);
  const point = await tab.coordinator.readRestorePoint();
  await tab.coordinator.replaceContent({ appState: point.appState, eventBundle: point.eventBundle });
  assert.equal(tab.coordinator.getSnapshot().state.guests.length, 1);
  assert.equal(names(profile.storage, a).groomName, '清除後改的');
  assert.deepEqual(labels.readAllFloorDesignLabelOverrides(scoped(a)), { [OVERRIDE_KEY]: { g1: { x: 3, y: 4 } } });
  settings.writeEventSettings(a, { coupleNames: { groomName: '舊郎', brideName: '舊娘' } }, profile.storage);

  // Delete removes only that activity's keys.
  await tab.coordinator.deleteEvent(copy);
  assert.deepEqual(keysOf(profile.storage, copy), []);
  assert.equal(names(profile.storage, a).groomName, '舊郎');

  // A failed create leaves nothing behind.
  const keysBefore = profile.storage.length;
  const saveSnapshot = profile.driver.saveSnapshot;
  profile.driver.saveSnapshot = async () => { throw new Error('boom'); };
  await assert.rejects(tab.coordinator.createEvent({ name: '失敗' }));
  profile.driver.saveSnapshot = saveSnapshot;
  assert.equal(profile.storage.length, keysBefore);

  // Clearing everything removes every copy, the legacy ones included.
  await tab.coordinator.clearAllLocalData();
  assert.deepEqual(
    [...profile.storage.items.keys()].filter(key => key !== settings.EVENT_SETTINGS_MIGRATION_KEY),
    [],
  );
  assert.deepEqual(names(profile.storage, tab.current().id), { groomName: '新郎', brideName: '新娘' });
}

{
  // Deleting the only activity recreates the default id: it must start neutral.
  const profile = { driver: persistence.createMemoryPersistenceDriver(), storage: createLocalStorage() };
  const tab = await open(profile);
  const id = tab.current().id;
  settings.writeEventSettings(id, { coupleNames: { groomName: '前任', brideName: '前任' } }, profile.storage);
  await tab.coordinator.deleteEvent(id);
  assert.equal(tab.current().id, id);
  assert.equal(names(profile.storage, id).groomName, '新郎');
}

{
  // "Save as new activity" keeps what is on screen even if the source was deleted elsewhere.
  const profile = { driver: persistence.createMemoryPersistenceDriver(), storage: createLocalStorage() };
  const tab = await open(profile);
  const other = persistence.createIndexedDbPersistenceAdapter({ driver: profile.driver });
  await other.loadCurrentEvent();
  await other.saveState(stateWithGuest());
  tab.coordinator.setState(stateWithGuest());
  await tab.coordinator.flush();
  assert.ok(tab.coordinator.getSnapshot().conflict);
  const saved = await tab.coordinator.saveAsNewActivity({
    workspaceSettings: { coupleNames: { groomName: '畫面郎', brideName: '畫面娘' } },
  });
  assert.equal(names(profile.storage, saved.event.id).groomName, '畫面郎');
}

// ── Restore points around an overwrite import ───────────────────────────────
{
  const tableOverrides = await harness.load('/src/utils/floorDesignTableOverrides.js');
  const venueOverrides = await harness.load('/src/utils/floorDesignVenueOverrides.js');
  const TABLE_KEY = tableOverrides.buildFloorDesignTableOverrideStorageKey('layout-a');
  const VENUE_KEY = venueOverrides.buildFloorDesignVenueOverrideStorageKey('layout-a');
  const bundle = (name, x) => ({
    workspaceSettings: {
      coupleNames: { groomName: `${name}郎`, brideName: `${name}娘` },
      floorPlan: { canvasWidth: 1600 + x * 100 },
      floorDesignExport: { horizontal: x },
    },
    floorDesignOverrides: {
      label: { [OVERRIDE_KEY]: { g1: { x, y: x } } },
      venue: { [VENUE_KEY]: { v1: { x, y: x } } },
      table: { [TABLE_KEY]: { t1: { x, y: x } } },
    },
  });
  const stored = (profile, id) => settings.readEventBundle(id, profile.storage);
  const summary = (profile, id) => {
    const { workspaceSettings, floorDesignOverrides } = stored(profile, id);
    return [
      workspaceSettings.coupleNames.groomName,
      workspaceSettings.floorPlan.canvasWidth,
      workspaceSettings.floorDesignExport.horizontal,
      floorDesignOverrides.label[OVERRIDE_KEY]?.g1.x,
      floorDesignOverrides.venue[VENUE_KEY]?.v1.x,
      floorDesignOverrides.table[TABLE_KEY]?.t1.x,
    ];
  };
  const ORIGINAL = ['甲郎', 1700, 1, 1, 1, 1];
  const IMPORTED = ['丙郎', 1800, 2, 2, 2, 2];
  const imported = () => ({ ...stateWithGuest(), guests: [{ ...guest, name: '匯入賓客' }] });
  const shownName = tab => tab.coordinator.getSnapshot().state.guests[0]?.name;

  async function overwritten() {
    const profile = { driver: persistence.createMemoryPersistenceDriver(), storage: createLocalStorage() };
    const tab = await open(profile);
    const id = tab.current().id;
    const other = (await tab.coordinator.createEvent({ name: '另一場', workspaceBundle: bundle('丁', 4) })).event.id;
    await tab.coordinator.switchEvent(id);
    settings.writeEventBundle(id, bundle('甲', 1), profile.storage);
    tab.coordinator.setState(stateWithGuest());
    assert.equal((await tab.coordinator.createRestorePoint('overwrite-import')).success, true);
    await tab.coordinator.replaceContent({ appState: imported(), eventBundle: bundle('丙', 2) });
    assert.deepEqual(summary(profile, id), IMPORTED);
    return { profile, tab, id, other };
  }
  const restore = async tab => {
    const point = await tab.coordinator.readRestorePoint();
    return tab.coordinator.replaceContent({ appState: point.appState, eventBundle: point.eventBundle });
  };

  {
    const { profile, tab, id, other } = await overwritten();
    const otherBefore = stored(profile, other);
    await restore(tab);
    assert.equal(shownName(tab), '測試賓客');
    assert.deepEqual(summary(profile, id), ORIGINAL, 'names, canvas, export settings and overrides come back');
    assert.deepEqual(stored(profile, other), otherBefore, 'only this activity is touched');
    const reloaded = await open(profile);
    assert.equal(shownName(reloaded), '測試賓客');
  }

  // All or nothing, whichever write fails.
  for (const failing of ['settings', 'override', 'database']) {
    const { profile, tab, id } = await overwritten();
    const saveSnapshot = profile.driver.saveSnapshot;
    let failures = 1;
    if (failing === 'database') {
      profile.driver.saveSnapshot = async () => { throw new Error('QuotaExceededError'); };
    } else {
      const match = failing === 'settings' ? 'workspace-settings:v1' : TABLE_KEY;
      // Fails once, so that putting the old values back still works.
      profile.storage.failOn = key => key.endsWith(match) && failures-- > 0;
    }
    await assert.rejects(restore(tab), /Quota/, failing);
    profile.driver.saveSnapshot = saveSnapshot;
    profile.storage.failOn = null;
    assert.equal(shownName(tab), '匯入賓客', `${failing}: the screen is unchanged`);
    assert.deepEqual(summary(profile, id), IMPORTED, `${failing}: the settings are unchanged`);
    await restore(tab);
    assert.deepEqual(summary(profile, id), ORIGINAL, `${failing}: it works on the next try`);
  }

  // When the old settings cannot be put back either, the error says so instead of
  // letting the caller claim that nothing changed.
  {
    const { profile, tab } = await overwritten();
    const saveSnapshot = profile.driver.saveSnapshot;
    profile.driver.saveSnapshot = async () => {
      profile.storage.failOn = () => true;
      throw new Error('QuotaExceededError');
    };
    await assert.rejects(restore(tab), error => error.partialWrite === true && /可能已經改變/.test(error.message));
    profile.driver.saveSnapshot = saveSnapshot;
    profile.storage.failOn = null;
    assert.equal(shownName(tab), '匯入賓客');
  }

  // A point made by the previous version holds seating only.
  {
    const { profile, tab, id } = await overwritten();
    await profile.driver.setSetting(`restore-point:${id}`, {
      eventId: id, createdAt: '2026-01-01T00:00:00.000Z', reason: 'overwrite-import', appState: stateWithGuest(),
    });
    await restore(tab);
    assert.equal(shownName(tab), '測試賓客');
    assert.deepEqual(summary(profile, id), IMPORTED);
  }

  // Another tab changed the activity: nothing is replaced, settings included.
  {
    const { profile, tab, id } = await overwritten();
    const elsewhere = persistence.createIndexedDbPersistenceAdapter({ driver: profile.driver });
    await elsewhere.loadCurrentEvent();
    await elsewhere.saveState(stateWithGuest());
    await assert.rejects(restore(tab), /其他分頁/);
    assert.equal(shownName(tab), '匯入賓客');
    assert.deepEqual(summary(profile, id), IMPORTED);
  }

  // Nothing on the floor yet, but settings to lose.
  {
    const profile = { driver: persistence.createMemoryPersistenceDriver(), storage: createLocalStorage() };
    const tab = await open(profile);
    const id = tab.current().id;
    assert.equal((await tab.coordinator.createRestorePoint('overwrite-import')).skipped, true, 'nothing at all to keep');
    settings.writeEventBundle(id, bundle('甲', 1), profile.storage);
    assert.equal((await tab.coordinator.createRestorePoint('overwrite-import')).skipped, undefined);
    assert.deepEqual((await tab.coordinator.readRestorePoint()).eventBundle.workspaceSettings.coupleNames.groomName, '甲郎');

    // Guests kept by clearing are not traded for an empty floor.
    tab.coordinator.setState(stateWithGuest());
    await tab.coordinator.createRestorePoint('clear');
    tab.coordinator.setState(buildInitialState());
    await tab.coordinator.createRestorePoint('overwrite-import');
    await tab.coordinator.replaceContent({ appState: imported(), eventBundle: bundle('丙', 2) });
    await restore(tab);
    assert.equal(shownName(tab), '測試賓客');
    assert.deepEqual(summary(profile, id), ORIGINAL);
  }
}

// ── Migration that cannot write the position overrides ──────────────────────
{
  const profile = await oldProfile({
    [LEGACY]: legacySettings('大雄', '靜香'),
    [OVERRIDE_KEY]: JSON.stringify({ g1: { x: 1, y: 2 } }),
  });
  const [first, second] = profile.ids;
  const events = profile.ids.map(id => ({ id }));
  const read = id => labels.readAllFloorDesignLabelOverrides(settings.createEventStorage(id, profile.storage));
  const move = (id, x) => labels.persistFloorDesignLabelOverrides(
    OVERRIDE_KEY, { g1: { x, y: x } }, settings.createEventStorage(id, profile.storage),
  );
  const legacyOverride = { [OVERRIDE_KEY]: { g1: { x: 1, y: 2 } } };

  profile.storage.failOn = key => key.endsWith(OVERRIDE_KEY);
  assert.equal((await settings.migrateEventSettings({ events, storage: profile.storage })).status, 'failed');
  assert.deepEqual(read(first), legacyOverride, 'old positions stay visible while the migration fails');
  assert.deepEqual(read(second), legacyOverride);

  // The user changes a setting first; that must not end the migration of this activity.
  profile.storage.failOn = null;
  settings.writeEventSettings(first, { coupleNames: { groomName: '改過', brideName: '靜香' } }, profile.storage);
  // And changes positions: a reset stays reset.
  move(second, 7);
  assert.deepEqual(read(second), { [OVERRIDE_KEY]: { g1: { x: 7, y: 7 } } });
  labels.persistFloorDesignLabelOverrides(OVERRIDE_KEY, {}, settings.createEventStorage(second, profile.storage));
  assert.deepEqual(read(second), {});

  // An activity created, or recreated, meanwhile starts without the old positions.
  settings.writeEventBundle('fresh', { workspaceSettings: workspace.DEFAULT_WORKSPACE_SETTINGS }, profile.storage);
  assert.deepEqual(read('fresh'), {});
  settings.removeEventData('reused', profile.storage);
  assert.deepEqual(read('reused'), {});
  assert.equal(names(profile.storage, 'reused').groomName, '新郎');

  assert.equal((await settings.migrateEventSettings({ events, storage: profile.storage })).status, 'migrated');
  assert.equal(names(profile.storage, first).groomName, '改過');
  assert.deepEqual(read(first), legacyOverride);
  assert.equal(names(profile.storage, second).groomName, '大雄');
  assert.deepEqual(read(second), {});
  assert.deepEqual(read('fresh'), {});
  assert.equal(profile.storage.getItem(OVERRIDE_KEY), JSON.stringify({ g1: { x: 1, y: 2 } }));
}

// ── Two tabs on one activity ────────────────────────────────────────────────
{
  const storage = createLocalStorage();
  useGlobalStorage(storage);
  const event = { id: 'shared', createdAt: '2026-01-01' };
  const one = renderHook(() => useWorkspaceSettings(event));
  const two = renderHook(() => useWorkspaceSettings(event));
  const act = async change => { change(); await sleep(0); };
  const name = field => value => current => ({ ...current, [field]: value });

  await act(() => one.current.updateCoupleNames(name('groomName')('分頁一')));
  await act(() => two.current.updateCoupleNames(name('brideName')('分頁二')));
  await act(() => one.current.updateFloorPlanSettings(current => ({ ...current, canvasWidth: 2000 })));
  await act(() => two.current.updateFloorPlanSettings(current => ({ ...current, zoom: 1.1 })));
  await act(() => two.current.updateFloorDesignExportSettings(current => ({ ...current, horizontal: 9 })));
  await act(() => one.current.updateFloorDesignExportSettings(current => ({ ...current, vertical: 3 })));

  const result = settings.readEventSettings('shared', storage);
  assert.deepEqual(result.coupleNames, { groomName: '分頁一', brideName: '分頁二' });
  assert.deepEqual([result.floorPlan.canvasWidth, result.floorPlan.zoom], [2000, 1.1]);
  assert.deepEqual([result.floorDesignExport.horizontal, result.floorDesignExport.vertical], [9, 3]);

  // Changing a field back is a change too.
  await act(() => one.current.updateCoupleNames(name('groomName')('新郎')));
  assert.deepEqual(names(storage, 'shared'), { groomName: '新郎', brideName: '分頁二' });
  one.unmount();
  two.unmount();
}

// ── Hook: settings follow the activity in the same render ───────────────────
{
  const storage = createLocalStorage();
  useGlobalStorage(storage);
  const eventA = { id: 'event-a', createdAt: '2026-01-01' };
  const eventB = { id: 'event-b', createdAt: '2026-01-02' };
  let event = eventA;
  let readOnly = false;
  const seen = [];
  const hook = renderHook(() => {
    const result = useWorkspaceSettings(event, { readOnly });
    seen.push([event.id, result.workspaceSettings.coupleNames.groomName]);
    return result;
  });
  const act = async change => { change(); await sleep(0); };
  const shown = () => hook.current.workspaceSettings.coupleNames.groomName;

  await act(() => hook.current.updateCoupleNames(current => ({ ...current, groomName: '甲' })));
  assert.equal(names(storage, 'event-a').groomName, '甲');

  await act(() => { event = eventB; hook.rerender(); });
  assert.equal(shown(), '新郎');
  assert.ok(!seen.some(([id, name]) => id === 'event-b' && name === '甲'), 'no render mixes two activities');
  await act(() => hook.current.updateFloorPlanSettings(current => ({ ...current, zoom: 1.2 })));
  assert.equal(settings.readEventSettings('event-a', storage).floorPlan.zoom, 0.65);
  assert.equal(settings.readEventSettings('event-b', storage).floorPlan.zoom, 1.2);

  await act(() => { event = eventA; hook.rerender(); });
  assert.equal(shown(), '甲');

  // During a version conflict changes stay on screen and are dropped afterwards.
  await act(() => { readOnly = true; hook.rerender(); });
  await act(() => hook.current.updateCoupleNames(current => ({ ...current, groomName: '衝突中' })));
  assert.equal(shown(), '衝突中');
  assert.equal(names(storage, 'event-a').groomName, '甲');
  await act(() => { readOnly = false; hook.rerender(); });
  assert.equal(shown(), '甲');
  hook.unmount();
}

// ── Couple names on documents ──────────────────────────────────────────────
assert.equal(workspace.usesDefaultCoupleNames({ groomName: '新郎', brideName: '小美' }), true);
assert.equal(workspace.usesDefaultCoupleNames({ groomName: ' ', brideName: '小美' }), true);
assert.equal(workspace.usesDefaultCoupleNames({ groomName: 'Jeremy', brideName: 'Yuri' }), false);

assert.equal(
  typography.WEDDING_FLOOR_SCRIPT_SUBSET,
  String.fromCodePoint(...fontCodePoints(Buffer.from(
    /base64,([^']+)'/.exec(typography.buildWeddingFloorFontFaces())[1],
    'base64',
  ))).replace('"', ''),
  'the declared subset must be exactly what the embedded font holds (besides the quote mark)',
);
assert.match(typography.resolveCoupleScriptFont('Jeremy & Yuri'), /^'Great Vibes'/);
for (const other of ['Amy & Ben', 'Jerry & Yuna', '王小明 & 陳美美', '新郎 & 新娘', 'Jeremy & 友里']) {
  assert.doesNotMatch(typography.resolveCoupleScriptFont(other), /Great Vibes/, other);
}
assert.match(typography.resolveCoupleScriptFont('新郎 & 新娘'), /Noto Sans TC/);

/** The characters mapped by a WOFF2 font's format 4 `cmap` table. */
function fontCodePoints(font) {
  const known = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB'];
  let position = 48;
  const readSize = () => {
    let value = 0;
    for (;;) {
      const byte = font[position++];
      value = value * 128 + (byte & 127);
      if (!(byte & 128)) return value;
    }
  };
  const tables = Array.from({ length: font.readUInt16BE(12) }, () => {
    const flags = font[position++];
    const index = flags & 63;
    let tag = known[index];
    if (index === 63) {
      tag = font.subarray(position, position + 4).toString();
      position += 4;
    }
    let length = readSize();
    const transformed = tag === 'glyf' || tag === 'loca' ? flags >> 6 !== 3 : flags >> 6 !== 0;
    if (transformed) length = readSize();
    return { tag, length };
  });
  const data = brotliDecompressSync(font.subarray(position, position + font.readUInt32BE(20)));
  let offset = 0;
  let cmap;
  for (const table of tables) {
    if (table.tag === 'cmap') cmap = data.subarray(offset, offset + table.length);
    offset += table.length;
  }
  const points = new Set();
  for (let record = 0; record < cmap.readUInt16BE(2); record += 1) {
    const start = cmap.readUInt32BE(8 + record * 8);
    if (cmap.readUInt16BE(start) !== 4) continue;
    const doubled = cmap.readUInt16BE(start + 6);
    for (let segment = 0; segment < doubled; segment += 2) {
      const last = cmap.readUInt16BE(start + 14 + segment);
      const first = cmap.readUInt16BE(start + 16 + doubled + segment);
      for (let code = first; code <= last && code !== 0xffff; code += 1) points.add(code);
    }
  }
  return [...points].sort((left, right) => left - right);
}

await harness.close();
console.log('Per-activity settings checks passed');
