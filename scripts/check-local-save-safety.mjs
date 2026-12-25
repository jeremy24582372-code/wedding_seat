/**
 * Local save safety: autosave, retry and multiple tabs must never overwrite good data,
 * and leaving the page must not lose an edit.
 *
 * The real `usePersistedSeatingStore` hook runs here on a minimal React stand-in,
 * each mounted instance being one browser tab: its own adapter, one shared store.
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
  createIndexedDbDriver,
  createIndexedDbPersistenceAdapter,
  createMemoryPersistenceDriver,
} from '../src/utils/indexedDbPersistence.js';
import { buildPortableSnapshot } from '../src/utils/portableSnapshot.js';
import { AUTOSAVE_DEBOUNCE_MS, buildInitialState } from '../src/utils/seatingStateCore.js';

const REACT_STUB_URL = 'data:text/javascript,' + encodeURIComponent(
  ['useState', 'useRef', 'useCallback', 'useMemo', 'useEffect']
    .map(name => `export const ${name} = (...args) => globalThis.__hookRuntime.${name}(...args);`)
    .join('\n')
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react') return { url: REACT_STUB_URL, shortCircuit: true };
    // Vite resolves extensionless relative imports; plain Node does not.
    if (specifier.startsWith('.') && !/\.[cm]?jsx?$/.test(specifier)) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

/** A `window` or `document` that remembers its listeners, so a tab can be left. */
function createEventTarget(properties = {}) {
  const listeners = new Map();
  const of = type => listeners.get(type) ?? listeners.set(type, new Set()).get(type);
  return {
    ...properties,
    addEventListener: (type, listener) => of(type).add(listener),
    removeEventListener: (type, listener) => of(type).delete(listener),
    emit: (type, event = {}) => [...of(type)].forEach(listener => listener(event)),
  };
}

/** The browser's localStorage, shared by all tabs of one store. */
function createLocalStorage() {
  const items = new Map();
  return {
    full: false,
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw new Error('QuotaExceededError');
      items.set(key, String(value));
    },
    removeItem: key => { items.delete(key); },
  };
}

/** What the browser hands to unload listeners; `preventDefault` asks "leave this page?". */
function createUnloadEvent() {
  return {
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
  };
}

const useStorage = descriptor => Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
console.error = () => {};
console.warn = () => {};

const { usePersistedSeatingStore } = await import('../src/hooks/usePersistedSeatingStore.js');

// ─── Harness ────────────────────────────────────────────────────────────────

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const settle = () => sleep(20);
const AFTER_AUTOSAVE = AUTOSAVE_DEBOUNCE_MS + 150;
const openTabs = new Set();

function renderHook(hook, { strict = false } = {}) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  let value;
  let queued = false;
  let mounted = true;

  const memo = (factory, deps) => {
    const index = cursor++;
    const slot = slots[index];
    if (!slot || deps.some((dep, i) => !Object.is(dep, slot.deps[i]))) {
      slots[index] = { value: factory(), deps };
    }
    return slots[index].value;
  };
  const runtime = {
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) {
        const slot = { value: typeof initial === 'function' ? initial() : initial };
        slot.set = next => {
          const resolved = typeof next === 'function' ? next(slot.value) : next;
          if (Object.is(resolved, slot.value)) return;
          slot.value = resolved;
          schedule();
        };
        slots[index] = slot;
      }
      return [slots[index].value, slots[index].set];
    },
    useRef(initial) {
      return memo(() => ({ current: initial }), []);
    },
    useMemo: memo,
    useCallback: (callback, deps) => memo(() => callback, deps),
    useEffect(effect, deps) {
      const index = cursor++;
      const slot = slots[index];
      if (!slot || deps.some((dep, i) => !Object.is(dep, slot.deps[i]))) effects.push({ index, effect, deps });
    },
  };

  function render() {
    queued = false;
    if (!mounted) return;
    cursor = 0;
    effects = [];
    globalThis.__hookRuntime = runtime;
    value = hook();
    for (const { index, effect, deps } of effects) {
      slots[index]?.cleanup?.();
      slots[index] = { deps, effect, cleanup: effect() };
    }
  }

  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(render);
  }

  render();
  if (strict) {
    // React StrictMode: mount, unmount, mount again.
    const mountedEffects = slots.filter(slot => slot?.effect);
    mountedEffects.forEach(slot => slot.cleanup?.());
    mountedEffects.forEach(slot => { slot.cleanup = slot.effect(); });
  }

  const tab = {
    get current() { return value; },
    unmount() {
      slots.forEach(slot => slot?.cleanup?.());
      mounted = false;
      openTabs.delete(tab);
    },
  };
  openTabs.add(tab);
  return tab;
}

/** Shared "browser storage" whose writes and reads can be slowed down or broken. */
function createStore() {
  const memory = createMemoryPersistenceDriver();
  const control = { saveDelay: 0, failSaves: 0, failReads: 0, writes: 0 };
  const driver = {
    ...memory,
    async loadSnapshot(id) {
      if (control.failReads > 0) {
        control.failReads -= 1;
        throw new Error('模擬讀取失敗');
      }
      return memory.loadSnapshot(id);
    },
    async saveSnapshot(args) {
      control.writes += 1;
      if (control.saveDelay) await sleep(control.saveDelay);
      if (control.failSaves > 0) {
        control.failSaves -= 1;
        throw new Error('模擬寫入失敗');
      }
      return memory.saveSnapshot(args);
    },
  };
  return { driver, control, stores: memory.stores, local: createLocalStorage() };
}

const never = () => new Promise(() => {});

/**
 * One tab: its own window, document and database connection. `page` can freeze it
 * (back/forward cache) or end it, after which nothing asynchronous ever finishes.
 */
async function openTab(store, { storage = { value: store.local }, ...options } = {}) {
  const window = createEventTarget();
  const document = createEventTarget({ visibilityState: 'visible' });
  const page = { fate: null, frozen: null, delay: 0 };
  const driver = {
    ...store.driver,
    async saveSnapshot(args) {
      // A write issued before the page ended may still commit; its callback never runs.
      const issuedAlive = page.fate === null;
      if (!issuedAlive && page.fate !== 'landed') return never();
      if (page.delay) await sleep(page.delay);
      await page.frozen;
      if (page.fate === 'lost') return never();
      const result = await store.driver.saveSnapshot(args);
      return page.fate === null ? result : never();
    },
  };
  const enter = () => {
    globalThis.window = window;
    globalThis.document = document;
    useStorage(storage);
  };

  enter();
  const adapter = createIndexedDbPersistenceAdapter({ driver });
  const tab = renderHook(() => usePersistedSeatingStore({ adapter }), options);
  const unmount = tab.unmount;
  Object.assign(tab, {
    page,
    unmount() { enter(); unmount(); openTabs.delete(tab); },
    hide(event = createUnloadEvent()) {
      enter();
      document.visibilityState = 'hidden';
      document.emit('visibilitychange', event);
      return event;
    },
    pagehide(event = createUnloadEvent()) { enter(); window.emit('pagehide', event); return event; },
    beforeunload(event = createUnloadEvent()) { enter(); window.emit('beforeunload', event); return event; },
    pageshow() { enter(); document.visibilityState = 'visible'; window.emit('pageshow', { persisted: true }); },
    /**
     * Reload or close. `flush` says whether the last writes still reach the database:
     * 'lost' (not even one already running), 'landed', or 'earlier' (only one
     * already running).
     */
    async leave(flush = 'lost') {
      enter();
      window.emit('beforeunload', createUnloadEvent());
      window.emit('pagehide', createUnloadEvent());
      document.visibilityState = 'hidden';
      document.emit('visibilitychange', createUnloadEvent());
      page.fate = flush;
      await sleep(5 + page.delay);
    },
  });
  await settle();
  return tab;
}

const RECORD_PREFIX = 'wedding-seating-recovery:';
const recordKeys = store => Array.from({ length: store.local.length }, (_, i) => store.local.key(i))
  .filter(key => key.startsWith(RECORD_PREFIX));
const count = (labels, label) => labels.filter(item => item === label).length;

/** Opens the app again and checks it shows `labels`, stored, with nothing left over. */
async function reopenAndExpect(store, labels, eventId = 'default-event') {
  const tab = await openTab(store);
  for (const label of labels) {
    assert.equal(count(screenLabels(tab), label), 1, `${label} must be on screen once`);
    assert.equal(count(storedLabels(store, eventId), label), 1, `${label} must be stored once`);
  }
  assert.equal(tab.current.conflict, null, 'no false conflict');
  assert.equal(tab.current.saveFailure, null);
  assert.equal(tab.current.storageStatus, 'saved');
  assert.deepEqual(recordKeys(store), [], 'the recovery record must be removed');
  return tab;
}

function seededStore(tableCount = 10) {
  const store = createStore();
  seedLegacyRecords(store, tableCount);
  return store;
}

function makeTable(label) {
  return { id: `table-${label}`, label, seats: 10, guestIds: Array(10).fill(null) };
}

function stateWithTables(prefix, count) {
  return {
    ...buildInitialState(),
    tables: Array.from({ length: count }, (_, i) => makeTable(`${prefix}-${i + 1}`)),
  };
}

async function addTables(tab, prefix, count = 1) {
  tab.current.setState(prev => ({
    ...prev,
    tables: [...prev.tables, ...Array.from({ length: count }, (_, i) => makeTable(`${prefix}-${i + 1}`))],
  }));
  await settle();
}

const storedSnapshot = (store, eventId = 'default-event') => store.stores.eventSnapshots.get(eventId);
const storedLabels = (store, eventId) => (storedSnapshot(store, eventId)?.appState?.tables ?? []).map(t => t.label);
const screenLabels = tab => tab.current.state.tables.map(t => t.label);

/** Data written by the previous release: no `revision` anywhere. */
function seedLegacyRecords(store, tableCount = 13, eventId = 'default-event') {
  const timestamp = '2026-08-01T00:00:00.000Z';
  store.stores.events.set(eventId, { id: eventId, name: '我的婚宴', createdAt: timestamp, updatedAt: timestamp });
  store.stores.eventSnapshots.set(eventId, {
    id: eventId,
    eventId,
    schemaVersion: 1,
    updatedAt: timestamp,
    appState: stateWithTables('舊', tableCount),
  });
}

const cases = [];
const test = (name, run) => cases.push({ name, run });

// ─── 1. Load failure ────────────────────────────────────────────────────────

test('load failure blocks every write, and retry re-reads the stored data', async () => {
  const store = createStore();
  seedLegacyRecords(store, 13);
  store.control.failReads = 1;
  const tab = await openTab(store);

  assert.ok(tab.current.saveFailure, 'a failed load must be reported');
  await addTables(tab, '誤編輯');
  await sleep(AFTER_AUTOSAVE);
  await tab.current.retryFailedSave();
  await settle();

  assert.equal(storedLabels(store).length, 13, 'retry after a failed load must not overwrite stored data');
  assert.equal(store.control.writes, 0, 'nothing may be written while the load has failed');
  assert.equal(screenLabels(tab).length, 13, 'retry must re-read the stored data');
  assert.equal(tab.current.loadFailed, false);
  assert.equal(tab.current.saveFailure, null);
  assert.equal(tab.current.storageStatus, 'saved');

  await addTables(tab, '恢復後');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store).length, 14, 'a successful re-read restores normal saving');
});

test('load failure: activity operations and manual save refuse, unmount writes nothing', async () => {
  const store = createStore();
  seedLegacyRecords(store, 13);
  store.control.failReads = 99;
  const tab = await openTab(store);

  await assert.rejects(async () => tab.current.createEvent({ name: '不應建立' }));
  await assert.rejects(async () => tab.current.saveNow());
  assert.equal((await tab.current.retryFailedSave()).success, false, 'a re-read that fails stays failed');
  tab.unmount();
  await settle();

  assert.equal(store.control.writes, 0);
  assert.equal(store.stores.events.size, 1);
  assert.equal(storedLabels(store).length, 13);
});

test('load failure: clearing all local data is still possible', async () => {
  const store = createStore();
  seedLegacyRecords(store, 13);
  store.control.failReads = 1;
  const tab = await openTab(store);

  await tab.current.clearAllLocalData();
  await settle();

  assert.equal(tab.current.loadFailed, false);
  assert.equal(tab.current.saveFailure, null);
  assert.equal(storedLabels(store).length, 0);
  await addTables(tab, '清除後');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store).length, buildInitialState().tables.length + 1);
  assert.ok(storedLabels(store).includes('清除後-1'));
});

// ─── 2. Serialized saves bound to their activity ────────────────────────────

test('an edit made during a slow save stays with its activity after switching', async () => {
  const store = createStore();
  const tab = await openTab(store);
  const b = (await tab.current.createEvent({ name: 'B', appState: stateWithTables('B', 2) })).event;
  const a = (await tab.current.createEvent({ name: 'A', appState: stateWithTables('A', 1) })).event;
  await settle();

  store.control.saveDelay = 400;
  await addTables(tab, 'edit1');
  await sleep(AUTOSAVE_DEBOUNCE_MS + 30); // the first save is now in flight
  await addTables(tab, 'edit2');
  await sleep(400); // the first save has finished, the second is still debounced
  await tab.current.switchEvent(b.id);
  await sleep(AFTER_AUTOSAVE + 400);

  assert.deepEqual(storedLabels(store, a.id), ['A-1', 'edit1-1', 'edit2-1'], 'activity A must be complete');
  assert.deepEqual(storedLabels(store, b.id), ['B-1', 'B-2'], 'activity B must be untouched');
  assert.deepEqual(screenLabels(tab), ['B-1', 'B-2']);
});

test('switching while a save is in flight waits for it and for later edits', async () => {
  const store = createStore();
  const tab = await openTab(store);
  const b = (await tab.current.createEvent({ name: 'B', appState: stateWithTables('B', 2) })).event;
  const a = (await tab.current.createEvent({ name: 'A', appState: stateWithTables('A', 1) })).event;
  await settle();

  store.control.saveDelay = 300;
  await addTables(tab, 'edit1');
  await sleep(AUTOSAVE_DEBOUNCE_MS + 30);
  await addTables(tab, 'edit2');
  const switching = tab.current.switchEvent(b.id); // while edit1 is still being written
  await addTables(tab, 'edit3'); // still looking at A
  await switching;
  await sleep(AFTER_AUTOSAVE + 300);

  assert.deepEqual(storedLabels(store, a.id), ['A-1', 'edit1-1', 'edit2-1', 'edit3-1']);
  assert.deepEqual(storedLabels(store, b.id), ['B-1', 'B-2']);
  assert.deepEqual(screenLabels(tab), ['B-1', 'B-2']);
});

test('an edit made while activity details are being saved is not lost', async () => {
  const store = createStore();
  const tab = await openTab(store);
  store.control.saveDelay = 150;

  const updating = tab.current.updateEvent(undefined, { name: '新名稱' });
  await sleep(30);
  await addTables(tab, '途中編輯');
  await updating;
  await settle();
  assert.ok(screenLabels(tab).includes('途中編輯-1'), 'the edit must stay on screen');
  await sleep(AFTER_AUTOSAVE + 150);

  assert.ok(storedLabels(store).includes('途中編輯-1'), 'the edit must be saved');
  assert.equal(store.stores.events.get('default-event').name, '新名稱');
  assert.ok(!tab.current.conflict);
});

test('a failed save keeps its pending data and retry writes it', async () => {
  const store = createStore();
  const tab = await openTab(store);
  store.control.failSaves = 1;
  await addTables(tab, '未存');
  await sleep(AFTER_AUTOSAVE);

  assert.equal(tab.current.storageStatus, 'error');
  assert.ok(tab.current.saveFailure);
  assert.equal(storedLabels(store).includes('未存-1'), false);

  const result = await tab.current.retryFailedSave();
  await settle();
  assert.equal(result.success, true);
  assert.ok(storedLabels(store).includes('未存-1'));
  assert.equal(tab.current.storageStatus, 'saved');
  assert.equal(tab.current.saveFailure, null);
});

test('dismissing a save failure hides the banner but stays unsaved', async () => {
  const store = createStore();
  const tab = await openTab(store);
  store.control.failSaves = 1;
  await addTables(tab, '未存');
  await sleep(AFTER_AUTOSAVE);

  tab.current.dismissSaveFailure();
  await settle();
  assert.equal(tab.current.saveFailure, null);
  assert.equal(tab.current.storageStatus, 'error', 'unsaved data must not be reported as saved');
  assert.equal(tab.current.hasUnsavedChanges, true);
});

test('a failed save blocks switching but not clearing all local data', async () => {
  const store = createStore();
  const tab = await openTab(store);
  const other = (await tab.current.createEvent({ name: 'B', appState: stateWithTables('B', 1) })).event;
  await tab.current.switchEvent('default-event');
  await settle();
  store.control.failSaves = 2;
  await addTables(tab, '未存');
  await sleep(AFTER_AUTOSAVE);

  await assert.rejects(async () => tab.current.switchEvent(other.id));
  await settle();
  assert.ok(screenLabels(tab).includes('未存-1'), 'unsaved data stays on screen');

  await tab.current.clearAllLocalData();
  await sleep(AFTER_AUTOSAVE);
  assert.equal(store.stores.events.size, 1);
  assert.deepEqual(storedLabels(store), [], 'discarded edits must not come back after clearing');
});

// ─── 3. Two tabs ────────────────────────────────────────────────────────────

async function twoTabs({ withChannel }) {
  const channel = globalThis.BroadcastChannel;
  if (!withChannel) globalThis.BroadcastChannel = undefined;
  try {
    const store = createStore();
    seedLegacyRecords(store, 10);
    const tabB = await openTab(store);
    const tabA = await openTab(store);
    return { store, tabA, tabB };
  } finally {
    globalThis.BroadcastChannel = channel;
  }
}

for (const withChannel of [false, true]) {
  const label = withChannel ? 'with BroadcastChannel' : 'without BroadcastChannel';

  test(`an outdated tab is found out before it replaces anything (${label})`, async () => {
    const { store, tabA, tabB } = await twoTabs({ withChannel });
    assert.equal((await tabB.current.verifyStored()).success, true);
    await addTables(tabA, 'A', 1);
    await sleep(AFTER_AUTOSAVE);
    assert.equal((await tabB.current.verifyStored()).success, false);
    assert.equal(tabB.current.conflict?.reason, 'stale');
    await assert.rejects(tabB.current.replaceContent({ appState: stateWithTables('B', 1) }));
    assert.equal(storedLabels(store).includes('B-1'), false);
  });

  test(`two tabs conflict instead of overwriting (${label})`, async () => {
    const { store, tabA, tabB } = await twoTabs({ withChannel });
    await addTables(tabA, 'A', 3);
    await sleep(AFTER_AUTOSAVE);
    if (withChannel) {
      assert.equal(tabB.current.conflict?.reason, 'stale', 'the other tab is told right away');
      assert.ok(!tabA.current.conflict, 'a tab must not react to its own save');
    }

    await addTables(tabB, 'B');
    await sleep(AFTER_AUTOSAVE);

    assert.equal(storedLabels(store).length, 13, 'tab A’s tables must survive');
    assert.equal(tabB.current.conflict?.reason, 'stale');
    assert.equal(tabB.current.storageStatus, 'error');
    assert.ok(screenLabels(tabB).includes('B-1'), 'unsaved edits stay on screen');
    await assert.rejects(async () => tabB.current.saveNow());
    await assert.rejects(async () => tabB.current.createEvent({ name: '擋下' }));
    await assert.rejects(async () => tabB.current.updateEvent(undefined, { name: '擋下' }));
    await assert.rejects(async () => tabB.current.deleteEvent('default-event'));
    assert.equal(storedLabels(store).length, 13);
  });
}

test('conflict: load latest discards this tab’s edits and saving works again', async () => {
  const { store, tabA, tabB } = await twoTabs({ withChannel: true });
  await addTables(tabA, 'A', 3);
  await sleep(AFTER_AUTOSAVE);
  await addTables(tabB, 'B');

  assert.equal((await tabB.current.loadLatestVersion()).success, true);
  await settle();
  assert.equal(tabB.current.conflict, null);
  assert.equal(tabB.current.storageStatus, 'saved');
  assert.equal(screenLabels(tabB).length, 13);

  await addTables(tabB, 'B2');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store).length, 14);
  assert.ok(!tabB.current.conflict, 'no false conflict after loading the latest version');
  assert.equal(tabA.current.conflict?.reason, 'stale', 'tab A is now the outdated one');
});

test('conflict: save as new keeps both versions', async () => {
  const { store, tabA, tabB } = await twoTabs({ withChannel: false });
  await addTables(tabA, 'A', 3);
  await sleep(AFTER_AUTOSAVE);
  await addTables(tabB, 'B');
  await sleep(AFTER_AUTOSAVE);

  assert.equal((await tabB.current.saveAsNewActivity()).success, true);
  await settle();
  const newId = tabB.current.currentEvent.id;
  assert.notEqual(newId, 'default-event');
  assert.equal(tabB.current.conflict, null);
  assert.equal(storedLabels(store).length, 13, 'the other tab’s activity is unchanged');
  assert.equal(storedLabels(store, newId).length, 11);
  assert.ok(storedLabels(store, newId).includes('B-1'));

  await addTables(tabB, 'B2');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store, newId).length, 12);
});

for (const withChannel of [false, true]) {
  test(`a deleted activity is never recreated (${withChannel ? 'with' : 'without'} BroadcastChannel)`, async () => {
    const { store, tabA, tabB } = await twoTabs({ withChannel });
    await tabA.current.createEvent({ name: '另一場', appState: stateWithTables('C', 1) });
    await tabA.current.deleteEvent('default-event');
    await settle();
    await addTables(tabB, 'B');
    await sleep(AFTER_AUTOSAVE);

    assert.equal(store.stores.events.has('default-event'), false, 'the deleted activity must stay deleted');
    assert.equal(store.stores.eventSnapshots.has('default-event'), false);
    assert.equal(tabB.current.conflict?.reason, 'deleted');
    const loaded = await tabB.current.loadLatestVersion();
    assert.equal(loaded.success, false);
    assert.ok(screenLabels(tabB).includes('B-1'), 'edits stay on screen');

    assert.equal((await tabB.current.saveAsNewActivity()).success, true);
    await settle();
    assert.ok(storedLabels(store, tabB.current.currentEvent.id).includes('B-1'));
    assert.equal(store.stores.events.has('default-event'), false);
  });

  test(`clear-all in one tab is not undone by another (${withChannel ? 'with' : 'without'} BroadcastChannel)`, async () => {
    const { store, tabA, tabB } = await twoTabs({ withChannel });
    await tabA.current.clearAllLocalData();
    await settle();
    await addTables(tabB, 'B');
    await sleep(AFTER_AUTOSAVE);

    assert.deepEqual(storedLabels(store), [], 'cleared data must not be written back');
    assert.ok(tabB.current.conflict);
    await tabB.current.clearAllLocalData();
    await settle();
    assert.equal(tabB.current.conflict, null, 'clear-all is an escape hatch from a conflict');
  });
}

// ─── 4. No false conflicts in one tab ───────────────────────────────────────

test('StrictMode double load and same-tab operations never raise a conflict', async () => {
  const store = createStore();
  const tab = await openTab(store, { strict: true });
  const assertHealthy = async step => {
    await addTables(tab, step);
    await sleep(AFTER_AUTOSAVE);
    assert.ok(!tab.current.conflict, `false conflict after ${step}`);
    assert.equal(tab.current.saveFailure, null, `failure after ${step}`);
    assert.ok(storedLabels(store, tab.current.currentEvent.id).includes(`${step}-1`), `not saved after ${step}`);
  };

  await assertHealthy('load');
  await tab.current.updateEvent(undefined, { name: '改名' });
  await assertHealthy('rename');
  await tab.current.createEvent({ name: 'B' });
  await assertHealthy('create');
  await tab.current.switchEvent('default-event');
  await assertHealthy('switch');
  tab.current.setState(stateWithTables('backup', 2)); // restore a backup over the current activity
  await assertHealthy('restore');
  await tab.current.duplicateEvent();
  await assertHealthy('duplicate');
  await tab.current.deleteEvent(tab.current.currentEvent.id);
  await settle();
  await assertHealthy('delete');
  await tab.current.saveNow();
  await assertHealthy('saveNow');
  await tab.current.clearAllLocalData();
  await assertHealthy('clear');
  for (const event of [...tab.current.events]) await tab.current.deleteEvent(event.id);
  await settle();
  await assertHealthy('delete-last');
});

// ─── 5. Stored data compatibility ───────────────────────────────────────────

test('records without revision load and save normally', async () => {
  const store = createStore();
  seedLegacyRecords(store, 13);
  const tab = await openTab(store);
  assert.equal(screenLabels(tab).length, 13);

  await addTables(tab, 'new');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store).length, 14);
  assert.equal(storedSnapshot(store).revision, 1, 'a missing revision counts as 0');
  assert.ok(Number.isInteger(storedSnapshot(store).revision));
  assert.equal('revision' in tab.current.state, false, 'revision must not leak into the portable state');
  assert.equal('revision' in storedSnapshot(store).appState, false);
});

// ─── 6. Database connection ─────────────────────────────────────────────────

function createFakeIndexedDb({ failures = 0 } = {}) {
  const log = { opens: 0, closes: 0, connections: [] };
  return {
    log,
    open() {
      log.opens += 1;
      const request = {};
      queueMicrotask(() => {
        if (log.opens <= failures) {
          request.error = new Error('模擬開啟失敗');
          request.onerror();
          return;
        }
        let closed = false;
        request.result = {
          close() { closed = true; log.closes += 1; },
          transaction() {
            if (closed) throw new Error('InvalidStateError');
            const transaction = {};
            transaction.objectStore = () => ({
              getAll() {
                const read = { result: [] };
                queueMicrotask(() => read.onsuccess());
                return read;
              },
            });
            return transaction;
          },
        };
        log.connections.push(request.result);
        request.onsuccess();
      });
      return request;
    },
  };
}

test('a rejected database open is retried successfully', async () => {
  const factory = createFakeIndexedDb({ failures: 1 });
  const driver = createIndexedDbDriver({ indexedDBFactory: factory });
  await assert.rejects(driver.listEvents(), /模擬開啟失敗/);
  assert.deepEqual(await driver.listEvents(), []);
  assert.equal(factory.log.opens, 2);
});

test('versionchange closes the connection and the next call reopens it', async () => {
  const factory = createFakeIndexedDb();
  const driver = createIndexedDbDriver({ indexedDBFactory: factory });
  await driver.listEvents();
  factory.log.connections[0].onversionchange?.();
  assert.equal(factory.log.closes, 1, 'the connection must be closed so an upgrade can proceed');
  assert.deepEqual(await driver.listEvents(), []);
  assert.equal(factory.log.opens, 2);
});

// ─── 7. Leaving the page before the save finishes ───────────────────────────

test('an edit made just before leaving is saved by the next load', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '離開前');
  await tab.leave('lost');
  assert.equal(storedLabels(store).length, 10, 'precondition: the flush never reached the database');
  assert.equal(recordKeys(store).length, 1);

  const next = await reopenAndExpect(store, ['離開前-1']);
  await addTables(next, '之後');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(storedLabels(store).length, 12, 'saving keeps working afterwards');
});

test('hiding the page is enough to keep the edit, even if nothing else fires', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '切走');
  tab.hide();
  tab.page.fate = 'lost';
  await reopenAndExpect(store, ['切走-1']);
});

test('a flush that did land is recognised and the record dropped', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '已寫入');
  await tab.leave('landed');
  assert.equal(recordKeys(store).length, 1, 'precondition: the record was not removed');
  const { revision } = storedSnapshot(store);

  await reopenAndExpect(store, ['已寫入-1']);
  assert.equal(storedSnapshot(store).revision, revision, 'nothing is written twice');
});

test('a stored edit is not reported as a conflict after another tab saved on top', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  const other = await openTab(store);
  await addTables(tab, '甲');
  await tab.leave('landed'); // the write lands, but the other tab is never told
  const [key] = recordKeys(store);
  const record = store.local.getItem(key);
  await addTables(other, '被擋下');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(other.current.conflict?.reason, 'stale');
  assert.equal((await other.current.loadLatestVersion()).success, true);
  await addTables(other, '乙');
  await sleep(AFTER_AUTOSAVE);
  // Resolving already dropped the stored edit's record; put it back as if it never had.
  store.local.setItem(key, record);

  await reopenAndExpect(store, ['甲-1', '乙-1']);
});

for (const flush of ['lost', 'earlier', 'landed']) {
  test(`an edit made while an earlier save runs survives leaving (flush: ${flush})`, async () => {
    const store = seededStore();
    const tab = await openTab(store);
    tab.page.delay = 300;
    await addTables(tab, '第一筆');
    await sleep(AUTOSAVE_DEBOUNCE_MS + 30); // the first save is now running
    await addTables(tab, '第二筆');
    await tab.leave(flush);
    await sleep(700);

    await reopenAndExpect(store, ['第一筆-1', '第二筆-1']);
  });
}

test('a large plan (400 guests, 40 tables) is recovered complete', async () => {
  const store = createStore();
  seedLegacyRecords(store, 40);
  const guests = Array.from({ length: 400 }, (_, i) => ({
    id: `g${i}`, name: `賓客王小明${i}`, category: '新郎親友', diet: '不吃牛', tableId: null,
  }));
  Object.assign(storedSnapshot(store).appState, { guests, unassignedGuestIds: guests.map(g => g.id) });
  const tab = await openTab(store);
  await addTables(tab, '第41桌');
  await tab.leave('lost');

  const next = await reopenAndExpect(store, ['第41桌-1']);
  assert.equal(next.current.state.guests.length, 400);
  assert.equal(storedSnapshot(store).appState.guests.length, 400);
  assert.equal(storedSnapshot(store).appState.tables.length, 41);
});

/** Several tabs on one activity, all closed with their own unsaved edit. */
async function closeTabsWithEdits(store, names) {
  const tabs = [];
  for (const name of names) tabs.push(await openTab(store));
  for (const [index, tab] of tabs.entries()) {
    await addTables(tab, names[index]);
    await tab.leave('lost');
  }
}

test('tabs closed with different edits: nothing is lost or overwritten', async () => {
  const store = seededStore();
  await closeTabsWithEdits(store, ['甲', '乙', '丙']);
  assert.equal(recordKeys(store).length, 3);

  const tab = await openTab(store);
  assert.ok(storedLabels(store).includes('甲-1'), 'the first edit is saved');
  assert.equal(storedLabels(store).length, 11);
  assert.deepEqual(tab.current.conflict, { reason: 'stale', recovered: true });
  assert.equal(tab.current.storageStatus, 'error');
  assert.ok(screenLabels(tab).includes('乙-1'), 'the second edit is on screen');
  assert.equal(recordKeys(store).length, 2);

  const saved = await tab.current.saveAsNewActivity();
  await settle();
  assert.equal(saved.success, true);
  assert.ok(storedLabels(store, saved.event.id).includes('乙-1'));
  assert.deepEqual(tab.current.conflict, { reason: 'stale', recovered: true }, 'the third edit comes next');
  assert.ok(screenLabels(tab).includes('丙-1'));

  assert.equal((await tab.current.loadLatestVersion()).success, true);
  await settle();
  assert.equal(tab.current.conflict, null);
  assert.ok(screenLabels(tab).includes('甲-1'));
  assert.equal(screenLabels(tab).length, 11);
  assert.deepEqual(recordKeys(store), []);
});

test('another tab loading while the writer is still alive causes no conflict', async () => {
  const store = seededStore();
  const writer = await openTab(store);
  writer.page.delay = 300;
  await addTables(writer, '進行中');
  writer.hide();
  const other = await openTab(store);
  await sleep(500);

  assert.equal(writer.current.conflict, null);
  assert.equal(other.current.conflict, null);
  assert.ok(screenLabels(other).includes('進行中-1'));
  assert.deepEqual(recordKeys(store), []);
  writer.page.delay = 0;
  await addTables(writer, '再一筆');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(writer.current.conflict, null);
  assert.equal(storedLabels(store).length, 12);
});

test('a cancelled unload leaves the tab saving normally', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '取消離開');
  tab.beforeunload();
  await sleep(AFTER_AUTOSAVE);
  assert.ok(storedLabels(store).includes('取消離開-1'));
  assert.deepEqual(recordKeys(store), []);

  await addTables(tab, '繼續');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(tab.current.conflict, null);
  assert.equal(storedLabels(store).length, 12);
});

test('restoring from the back/forward cache saves and stays usable', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '快取');
  tab.hide();
  tab.pagehide();
  tab.pageshow();
  await sleep(AFTER_AUTOSAVE);
  assert.equal(tab.current.conflict, null);
  assert.ok(storedLabels(store).includes('快取-1'));
  assert.deepEqual(recordKeys(store), []);
});

for (const otherEdits of [false, true]) {
  test(`a frozen tab restored after another tab ${otherEdits ? 'edited' : 'loaded'} does not overwrite`, async () => {
    const store = seededStore();
    const tab = await openTab(store);
    await addTables(tab, '凍結');
    let thaw;
    tab.page.frozen = new Promise(resolve => { thaw = resolve; });
    tab.hide();
    tab.pagehide();
    const other = await openTab(store);
    assert.ok(screenLabels(other).includes('凍結-1'));
    if (otherEdits) {
      await addTables(other, '另一頁');
      await sleep(AFTER_AUTOSAVE);
    }
    thaw();
    tab.page.frozen = null;
    tab.pageshow();
    await sleep(100);
    await addTables(tab, '回來');
    await sleep(AFTER_AUTOSAVE);

    assert.equal(count(storedLabels(store), '凍結-1'), 1);
    if (otherEdits) {
      assert.equal(tab.current.conflict?.reason, 'stale');
      assert.ok(storedLabels(store).includes('另一頁-1'), 'the other tab’s edit survives');
      assert.equal(storedLabels(store).includes('回來-1'), false);
    } else {
      assert.equal(tab.current.conflict, null);
      assert.ok(storedLabels(store).includes('回來-1'));
      assert.equal(other.current.conflict?.reason, 'stale');
    }
  });
}

test('full or unavailable localStorage falls back to the best-effort flush', async () => {
  const unavailable = { get() { throw new Error('SecurityError'); } };
  for (const [label, prepare] of [
    ['full', store => { store.local.full = true; return {}; }],
    ['unavailable', () => ({ storage: unavailable })],
    ['broken', () => ({ storage: { value: new Proxy({}, { get() { throw new Error('SecurityError'); } }) } })],
  ]) {
    const store = seededStore();
    const tab = await openTab(store, prepare(store));
    await addTables(tab, label);
    tab.hide();
    await sleep(100);
    assert.ok(storedLabels(store).includes(`${label}-1`), `${label}: hiding still flushes`);
    await addTables(tab, `${label}-關閉`);
    await tab.leave('landed');
    assert.ok(storedLabels(store).includes(`${label}-關閉-1`), `${label}: leaving still flushes`);
    assert.equal(tab.current.saveFailure, null);
    tab.unmount();
  }
});

test('corrupt records are ignored and do not block loading', async () => {
  const store = seededStore();
  const valid = { version: 1, eventId: 'default-event', baseRevision: 0, writer: { tab: 'x', seq: 1 } };
  const garbage = [
    'not json',
    'null',
    '{}',
    JSON.stringify({ ...valid, appState: null }),
    JSON.stringify({ ...valid, appState: { tables: 'no', guests: [] } }),
    JSON.stringify({ ...valid, version: 99, appState: stateWithTables('壞', 1) }),
    JSON.stringify({ ...valid, baseRevision: 'x', appState: stateWithTables('壞', 1) }),
    JSON.stringify({ ...valid, appState: { tables: [null], guests: [null] } }),
  ];
  garbage.forEach((value, i) => store.local.setItem(`${RECORD_PREFIX}v1:default-event:bad${i}`, value));

  const tab = await openTab(store);
  assert.equal(tab.current.loadFailed, false);
  assert.equal(tab.current.conflict, null);
  assert.equal(screenLabels(tab).length, 10);
  assert.equal(storedLabels(store).length, 10);
  assert.equal(store.control.writes, 0);
  await tab.current.clearAllLocalData();
  assert.deepEqual(recordKeys(store), [], 'clearing also removes unreadable records');
});

test('load failure keeps the record, applies it only after a successful read', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '待套用');
  await tab.leave('lost');
  const writes = store.control.writes;
  store.control.failReads = 1;

  const next = await openTab(store);
  assert.equal(next.current.loadFailed, true);
  next.hide();
  next.pagehide();
  await settle();
  assert.equal(recordKeys(store).length, 1, 'kept');
  assert.equal(store.control.writes, writes, 'not applied');

  await next.current.retryFailedSave();
  await settle();
  assert.ok(screenLabels(next).includes('待套用-1'));
  assert.ok(storedLabels(store).includes('待套用-1'));
  assert.deepEqual(recordKeys(store), []);
});

for (const [label, remove] of [
  ['deleting the activity', tab => tab.current.deleteEvent('default-event')],
  ['clearing all local data', tab => tab.current.clearAllLocalData()],
]) {
  test(`${label} removes its recovery records`, async () => {
    const store = seededStore();
    const survivor = await openTab(store);
    const leaving = await openTab(store);
    await addTables(leaving, '刪除前');
    await leaving.leave('lost');
    assert.equal(recordKeys(store).length, 1);

    await remove(survivor);
    await settle();
    assert.deepEqual(recordKeys(store), []);
  });
}

test('clearing from the load-failed state removes recovery records', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '清除');
  await tab.leave('lost');
  store.control.failReads = 1;
  const next = await openTab(store);
  await next.current.clearAllLocalData();
  await settle();
  assert.deepEqual(recordKeys(store), []);
  assert.equal(screenLabels(next).includes('清除-1'), false);
});

/** A tab closes with an edit while another tab, unaware of it, saves a newer version. */
async function storeWithOutdatedRecord() {
  const store = seededStore();
  const newer = await openTab(store);
  const tab = await openTab(store);
  await addTables(tab, '舊分頁');
  await tab.leave('lost');
  await addTables(newer, '新版本');
  await sleep(AFTER_AUTOSAVE);
  newer.unmount();
  return store;
}

test('a newer version is never overwritten: the recovered edit waits for a decision', async () => {
  const store = await storeWithOutdatedRecord();
  const { revision } = storedSnapshot(store);

  for (let visit = 1; visit <= 2; visit += 1) {
    const tab = await openTab(store);
    assert.deepEqual(tab.current.conflict, { reason: 'stale', recovered: true }, `visit ${visit}`);
    assert.ok(screenLabels(tab).includes('舊分頁-1'));
    assert.equal(tab.current.hasUnsavedChanges, true);
    await assert.rejects(async () => tab.current.saveNow());
    tab.hide();
    await tab.leave('landed');
    assert.equal(storedSnapshot(store).revision, revision, 'nothing may be written');
    assert.equal(recordKeys(store).length, 1, 'the record stays until the user decides');
  }

  const tab = await openTab(store);
  assert.equal((await tab.current.loadLatestVersion()).success, true);
  await settle();
  assert.ok(screenLabels(tab).includes('新版本-1'));
  assert.equal(screenLabels(tab).includes('舊分頁-1'), false);
  assert.deepEqual(recordKeys(store), []);
  await reopenAndExpect(store, ['新版本-1']);
});

test('further edits on a recovered conflict survive leaving and still do not overwrite', async () => {
  const store = await storeWithOutdatedRecord();
  const tab = await openTab(store);
  await addTables(tab, '續改');
  await tab.leave('landed');
  assert.equal(recordKeys(store).length, 1, 'one record, not one per visit');
  assert.equal(storedLabels(store).includes('續改-1'), false);

  const next = await openTab(store);
  assert.deepEqual(next.current.conflict, { reason: 'stale', recovered: true });
  assert.ok(screenLabels(next).includes('舊分頁-1') && screenLabels(next).includes('續改-1'));
  const saved = await next.current.saveAsNewActivity();
  await settle();
  assert.ok(storedLabels(store, saved.event.id).includes('續改-1'));
  assert.ok(storedLabels(store).includes('新版本-1'));
  assert.deepEqual(recordKeys(store), []);
});

/** A tab closes with an edit after another tab deleted the activity without it knowing. */
async function storeWithOrphanRecord() {
  const channel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;
  try {
    const store = seededStore();
    const deleter = await openTab(store);
    const tab = await openTab(store);
    await deleter.current.createEvent({ name: '另一場', appState: stateWithTables('C', 1) });
    await deleter.current.deleteEvent('default-event');
    await addTables(tab, '孤兒');
    await tab.leave('lost');
    deleter.unmount();
    assert.equal(recordKeys(store).length, 1);
    return store;
  } finally {
    globalThis.BroadcastChannel = channel;
  }
}

for (const choice of ['save as new', 'discard']) {
  test(`a record for a deleted activity shows the deleted state (${choice})`, async () => {
    const store = await storeWithOrphanRecord();
    const tab = await openTab(store);
    assert.deepEqual(tab.current.conflict, { reason: 'deleted', recovered: true });
    assert.ok(screenLabels(tab).includes('孤兒-1'));
    assert.equal(store.stores.events.has('default-event'), false, 'not recreated');

    const result = choice === 'discard'
      ? await tab.current.loadLatestVersion()
      : await tab.current.saveAsNewActivity();
    await settle();
    assert.equal(result.success, true);
    assert.equal(tab.current.conflict, null);
    assert.equal(screenLabels(tab).includes('孤兒-1'), choice !== 'discard');
    assert.equal(store.stores.events.has('default-event'), false);
    assert.deepEqual(recordKeys(store), []);
  });
}

test('a recovered edit of an activity deleted elsewhere is not written back', async () => {
  const store = await storeWithOutdatedRecord();
  const tab = await openTab(store);
  const other = await openTab(store);
  await addTables(tab, '續改');
  await other.current.clearAllLocalData();
  await sleep(100);
  assert.equal(tab.current.conflict?.reason, 'deleted');
  await tab.leave('landed');
  assert.deepEqual(recordKeys(store), [], 'cleared guest names must stay cleared');
});

test('recovery records never reach a portable backup', async () => {
  const store = await storeWithOutdatedRecord();
  const tab = await openTab(store);
  const backup = JSON.stringify(buildPortableSnapshot(tab.current.state, {}, undefined, { activity: tab.current.currentEvent }));
  for (const word of ['wedding-seating-recovery', 'baseRevision', 'lastWriter', 'writers', 'revision']) {
    assert.equal(backup.includes(word), false, word);
  }
});

// ─── 8. Asking before leaving when the edit could not be kept ──────────────

/** Whether each way of leaving makes the browser ask first. */
function askedOnLeave(tab) {
  return {
    beforeunload: tab.beforeunload().defaultPrevented,
    pagehide: tab.pagehide().defaultPrevented,
    hidden: tab.hide().defaultPrevented,
  };
}
const NEVER_ASKS = { beforeunload: false, pagehide: false, hidden: false };
const ASKS = { ...NEVER_ASKS, beforeunload: true };

const refusedStorages = [
  ['full', store => { store.local.full = true; return {}; }],
  ['unavailable', () => ({ storage: { get() { throw new Error('SecurityError'); } } })],
  ['broken', () => ({ storage: { value: new Proxy({}, { get() { throw new Error('SecurityError'); } }) } })],
];

for (const [label, prepare] of refusedStorages) {
  test(`asks before leaving when localStorage is ${label}, and staying saves the edit`, async () => {
    const store = seededStore();
    const tab = await openTab(store, prepare(store));
    await addTables(tab, '留下');

    assert.equal(tab.beforeunload().defaultPrevented, true);
    await settle(); // the user chooses to stay: the page lives on and the flush finishes
    assert.ok(storedLabels(store).includes('留下-1'));
    assert.equal(tab.current.conflict, null);
    assert.deepEqual(askedOnLeave(tab), NEVER_ASKS, 'nothing is unsaved any more');

    await addTables(tab, '繼續');
    await sleep(AFTER_AUTOSAVE);
    assert.equal(storedLabels(store).length, 12, 'saving keeps working after a cancelled unload');
  });
}

test('asks while an earlier save is still running', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  store.local.full = true;
  tab.page.delay = 300;
  await addTables(tab, '第一筆');
  await sleep(AUTOSAVE_DEBOUNCE_MS + 30);
  assert.equal(tab.beforeunload().defaultPrevented, true, 'the running save is not stored yet');
  await addTables(tab, '第二筆');
  assert.equal(tab.beforeunload().defaultPrevented, true);
  await sleep(700);
  assert.ok(storedLabels(store).includes('第一筆-1') && storedLabels(store).includes('第二筆-1'));
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
});

test('does not ask when nothing is unsaved, even with no room for records', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  store.local.full = true;
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
  await addTables(tab, '已存');
  await sleep(AFTER_AUTOSAVE);
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
});

test('does not ask when the record was written', async () => {
  const store = seededStore();
  const tab = await openTab(store);
  await addTables(tab, '有紀錄');
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
  assert.equal(recordKeys(store).length, 1);
});

test('does not ask in the load-failed state', async () => {
  const store = seededStore();
  store.local.full = true;
  store.control.failReads = 1;
  const tab = await openTab(store);
  assert.equal(tab.current.loadFailed, true);
  await addTables(tab, '擋下');
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
});

test('does not ask for an edit whose activity was deleted elsewhere', async () => {
  const store = seededStore();
  const deleter = await openTab(store);
  const tab = await openTab(store);
  await deleter.current.createEvent({ name: '另一場', appState: stateWithTables('C', 1) });
  await deleter.current.deleteEvent('default-event');
  await sleep(100);
  assert.equal(tab.current.conflict?.reason, 'deleted');
  await addTables(tab, '不保留');
  store.local.full = true;
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
});

test('asks for an unsaved edit in a version conflict that cannot be recorded', async () => {
  const store = seededStore();
  const newer = await openTab(store);
  const tab = await openTab(store);
  await addTables(newer, '新版本');
  await sleep(AFTER_AUTOSAVE);
  await addTables(tab, '衝突中');
  await sleep(AFTER_AUTOSAVE);
  assert.equal(tab.current.conflict?.reason, 'stale');

  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS, 'recorded, so no need to ask');
  await addTables(tab, '再改');
  store.local.full = true;
  assert.deepEqual(askedOnLeave(tab), ASKS);
  assert.equal(storedLabels(store).includes('衝突中-1'), false, 'still no overwrite');
});

test('does not ask for a recovered edit that is still recorded', async () => {
  const store = await storeWithOutdatedRecord();
  const tab = await openTab(store);
  store.local.full = true;
  assert.deepEqual(askedOnLeave(tab), NEVER_ASKS);
  await addTables(tab, '續改');
  assert.deepEqual(askedOnLeave(tab), ASKS, 'the further edit is not recorded');
});

// ─── Runner ─────────────────────────────────────────────────────────────────

let failed = 0;
for (const { name, run } of cases) {
  let timeout;
  try {
    await Promise.race([
      run(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('timed out')), 20000); }),
    ]);
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL ${name}\n       ${String(error?.message ?? error).split('\n')[0]}`);
  } finally {
    clearTimeout(timeout);
    [...openTabs].forEach(tab => tab.unmount());
    await settle();
    openTabs.clear();
  }
}

if (failed > 0) {
  console.log(`Local save safety check FAILED: ${failed}/${cases.length}`);
  process.exit(1);
}
console.log(`Local save safety check passed (${cases.length} cases).`);
