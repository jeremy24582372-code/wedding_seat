import { DEFAULT_TABLE_CAPACITY, DEFAULT_TABLE_COUNT, DEFAULT_TABLE_TYPE, normalizeTableCapacity, normalizeTableType } from './constants.js';

export const LOCAL_FIRST_DB_NAME = 'wedding-seating-local-first';
export const LOCAL_FIRST_DB_VERSION = 1;
export const DEFAULT_EVENT_ID = 'default-event';
export const CURRENT_SNAPSHOT_ID = 'current';
export const LOCAL_FIRST_SCHEMA_VERSION = 1;
export const CURRENT_EVENT_SETTING_ID = 'current-event-id';

export const LOCAL_FIRST_STORE_NAMES = {
  events: 'events',
  eventSnapshots: 'eventSnapshots',
  settings: 'settings',
};

export function createIndexedDbPersistenceAdapter({
  driver = createIndexedDbDriver(),
  eventId = DEFAULT_EVENT_ID,
} = {}) {
  let currentEventId = eventId;

  async function loadCurrentEvent() {
    const settingEventId = await driver.getSetting?.(CURRENT_EVENT_SETTING_ID);
    const events = await driver.listEvents();
    const selectedEvent = events.find(event => event.id === settingEventId)
      ?? events.find(event => event.id === currentEventId)
      ?? events[0]
      ?? null;

    if (selectedEvent) {
      currentEventId = selectedEvent.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      const snapshot = await driver.loadSnapshot(currentEventId);
      return {
        event: selectedEvent,
        events,
        appState: snapshot?.appState ?? null,
      };
    }

    const legacySnapshot = await driver.loadSnapshot(CURRENT_SNAPSHOT_ID);
    const now = new Date().toISOString();
    const defaultEvent = buildEventRecord({ id: currentEventId, name: '預設婚禮排座' }, now);

    await saveEventSnapshot(defaultEvent, legacySnapshot?.appState ?? null, now);
    await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, defaultEvent.id);

    return {
      event: defaultEvent,
      events: await driver.listEvents(),
      appState: legacySnapshot?.appState ?? null,
    };
  }

  async function saveEventSnapshot(event, appState, timestamp = new Date().toISOString()) {
    const nextEvent = {
      ...event,
      updatedAt: timestamp,
    };
    const snapshot = {
      id: nextEvent.id,
      eventId: nextEvent.id,
      schemaVersion: LOCAL_FIRST_SCHEMA_VERSION,
      updatedAt: timestamp,
      appState,
    };

    await driver.saveSnapshot({ event: nextEvent, snapshot });
    return { event: nextEvent, snapshot };
  }

  async function createEvent(input = {}) {
    const now = new Date().toISOString();
    const event = buildEventRecord(input, now);
    const appState = input.appState ?? null;
    await saveEventSnapshot(event, appState, now);
    currentEventId = event.id;
    await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
    return { event, events: await driver.listEvents(), appState };
  }

  async function updateEvent(eventId, input = {}) {
    const existing = normalizeEventRecord(await driver.loadEvent(eventId));
    if (!existing) throw new Error('找不到要編輯的活動');

    const snapshot = await driver.loadSnapshot(existing.id);
    const now = new Date().toISOString();
    const event = buildEventRecord({
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      defaultTableSize: input.defaultTableSize ?? existing.defaultTableSize,
      lastExportedAt: input.lastExportedAt !== undefined ? input.lastExportedAt : existing.lastExportedAt,
    }, now);

    await saveEventSnapshot(event, snapshot?.appState ?? null, now);
    if (currentEventId === existing.id) {
      currentEventId = event.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
    }

    return {
      event,
      events: await driver.listEvents(),
      appState: snapshot?.appState ?? null,
    };
  }

  return {
    mode: 'indexeddb',
    async loadCurrentEvent() {
      return loadCurrentEvent();
    },
    async loadState() {
      const result = await loadCurrentEvent();
      return result.appState;
    },
    async saveState(appState) {
      const now = new Date().toISOString();
      const existing = normalizeEventRecord(await driver.loadEvent(currentEventId), now);
      const event = existing ?? buildEventRecord({ id: currentEventId, name: '預設婚禮排座' }, now);
      const saved = await saveEventSnapshot(event, appState, now);
      currentEventId = event.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      return {
        success: true,
        updatedAt: now,
        event: saved.event,
        events: await driver.listEvents(),
      };
    },
    async listEvents() {
      return driver.listEvents();
    },
    createEvent,
    updateEvent,
    async switchEvent(nextEventId) {
      const event = normalizeEventRecord(await driver.loadEvent(nextEventId));
      if (!event) throw new Error('找不到指定活動');
      currentEventId = event.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      const snapshot = await driver.loadSnapshot(currentEventId);
      return {
        event,
        events: await driver.listEvents(),
        appState: snapshot?.appState ?? null,
      };
    },
    async duplicateEvent(sourceEventId, input = {}) {
      const sourceEvent = normalizeEventRecord(await driver.loadEvent(sourceEventId));
      if (!sourceEvent) throw new Error('找不到要複製的活動');
      const sourceSnapshot = await driver.loadSnapshot(sourceEventId);
      return createEvent({
        ...sourceEvent,
        ...input,
        id: createLocalId(),
        name: input.name ?? `${sourceEvent.name} 複本`,
        appState: sourceSnapshot?.appState ?? null,
        lastExportedAt: null,
      });
    },
    async deleteEvent(deletedEventId) {
      const previousCurrentEventId = currentEventId;
      await driver.deleteEvent(deletedEventId);
      const events = await driver.listEvents();

      if (events.length === 0) {
        return createEvent({
          id: DEFAULT_EVENT_ID,
          name: '預設婚禮排座',
          appState: null,
        });
      }

      const nextEvent = deletedEventId === previousCurrentEventId
        ? events[0]
        : events.find(event => event.id === previousCurrentEventId) ?? events[0];
      currentEventId = nextEvent.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      const snapshot = await driver.loadSnapshot(currentEventId);
      return { event: nextEvent, events, appState: snapshot?.appState ?? null };
    },
    async clearAllLocalData() {
      if (!driver.clearAll) throw new Error('目前的持久化 driver 不支援清除全部本機資料');
      await driver.clearAll();
      currentEventId = DEFAULT_EVENT_ID;
      return createEvent({
        id: DEFAULT_EVENT_ID,
        name: '預設婚禮排座',
        appState: null,
      });
    },
    subscribe() {
      return () => {};
    },
  };
}

export function createIndexedDbDriver({
  indexedDBFactory = globalThis.indexedDB,
  dbName = LOCAL_FIRST_DB_NAME,
  version = LOCAL_FIRST_DB_VERSION,
} = {}) {
  let dbPromise = null;

  function openDatabase() {
    if (!indexedDBFactory?.open) {
      return Promise.reject(new Error('此瀏覽器不支援 IndexedDB 本機儲存'));
    }

    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDBFactory.open(dbName, version);

      request.onupgradeneeded = () => {
        const db = request.result;
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.events);
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.eventSnapshots);
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.settings);
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB 開啟失敗'));
      request.onblocked = () => {
        console.warn('[indexedDbPersistence] IndexedDB upgrade is blocked by another tab.');
      };
    });

    return dbPromise;
  }

  return {
    async listEvents() {
      const db = await openDatabase();
      return requestFromStore(
        db,
        LOCAL_FIRST_STORE_NAMES.events,
        'readonly',
        store => store.getAll()
      ).then(events => sortEvents(events ?? []));
    },
    async loadEvent(eventId) {
      const db = await openDatabase();
      return requestFromStore(
        db,
        LOCAL_FIRST_STORE_NAMES.events,
        'readonly',
        store => store.get(eventId)
      );
    },
    async loadSnapshot(snapshotId = CURRENT_SNAPSHOT_ID) {
      const db = await openDatabase();
      return requestFromStore(
        db,
        LOCAL_FIRST_STORE_NAMES.eventSnapshots,
        'readonly',
        store => store.get(snapshotId)
      );
    },
    async saveSnapshot({ event, snapshot }) {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          [
            LOCAL_FIRST_STORE_NAMES.events,
            LOCAL_FIRST_STORE_NAMES.eventSnapshots,
            LOCAL_FIRST_STORE_NAMES.settings,
          ],
          'readwrite'
        );

        transaction.objectStore(LOCAL_FIRST_STORE_NAMES.events).put(event);
        transaction.objectStore(LOCAL_FIRST_STORE_NAMES.eventSnapshots).put(snapshot);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 儲存失敗'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 儲存已取消'));
      });
    },
    async deleteEvent(eventId) {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          [LOCAL_FIRST_STORE_NAMES.events, LOCAL_FIRST_STORE_NAMES.eventSnapshots],
          'readwrite'
        );

        transaction.objectStore(LOCAL_FIRST_STORE_NAMES.events).delete(eventId);
        transaction.objectStore(LOCAL_FIRST_STORE_NAMES.eventSnapshots).delete(eventId);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 刪除活動失敗'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 刪除活動已取消'));
      });
    },
    async clearAll() {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          Object.values(LOCAL_FIRST_STORE_NAMES),
          'readwrite'
        );

        Object.values(LOCAL_FIRST_STORE_NAMES).forEach(storeName => {
          transaction.objectStore(storeName).clear();
        });

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 清除全部資料失敗'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 清除全部資料已取消'));
      });
    },
    async getSetting(settingId) {
      const db = await openDatabase();
      const record = await requestFromStore(
        db,
        LOCAL_FIRST_STORE_NAMES.settings,
        'readonly',
        store => store.get(settingId)
      );
      return record?.value ?? null;
    },
    async setSetting(settingId, value) {
      const db = await openDatabase();
      return requestFromStore(
        db,
        LOCAL_FIRST_STORE_NAMES.settings,
        'readwrite',
        store => store.put({ id: settingId, value })
      );
    },
  };
}

export function createMemoryPersistenceDriver() {
  const stores = {
    events: new Map(),
    eventSnapshots: new Map(),
    settings: new Map(),
  };

  return {
    stores,
    async listEvents() {
      return sortEvents([...stores.events.values()]);
    },
    async loadEvent(eventId) {
      return stores.events.get(eventId) ?? null;
    },
    async loadSnapshot(snapshotId = CURRENT_SNAPSHOT_ID) {
      return stores.eventSnapshots.get(snapshotId) ?? null;
    },
    async saveSnapshot({ event, snapshot }) {
      stores.events.set(event.id, event);
      stores.eventSnapshots.set(snapshot.id, snapshot);
    },
    async deleteEvent(eventId) {
      stores.events.delete(eventId);
      stores.eventSnapshots.delete(eventId);
    },
    async clearAll() {
      stores.events.clear();
      stores.eventSnapshots.clear();
      stores.settings.clear();
    },
    async getSetting(settingId) {
      return stores.settings.get(settingId)?.value ?? null;
    },
    async setSetting(settingId, value) {
      stores.settings.set(settingId, { id: settingId, value });
    },
  };
}

function buildEventRecord(input = {}, timestamp = new Date().toISOString()) {
  const id = String(input.id ?? createLocalId()).trim() || createLocalId();
  const defaultTableCapacity = normalizeTableCapacity(
    input.defaultTableCapacity ?? input.defaultTableSize,
    DEFAULT_TABLE_CAPACITY
  );
  return {
    id,
    schemaVersion: LOCAL_FIRST_SCHEMA_VERSION,
    name: String(input.name ?? '未命名活動').trim() || '未命名活動',
    eventType: normalizeEventType(input.eventType),
    eventDate: String(input.eventDate ?? ''),
    venueName: String(input.venueName ?? ''),
    estimatedGuestCount: normalizeOptionalInteger(input.estimatedGuestCount),
    tableCount: normalizeTableCount(input.tableCount),
    defaultTableSize: defaultTableCapacity,
    defaultTableCapacity,
    defaultTableType: normalizeTableType(input.defaultTableType ?? DEFAULT_TABLE_TYPE),
    seatingMode: normalizeSeatingMode(input.seatingMode),
    createdAt: input.createdAt ?? timestamp,
    updatedAt: timestamp,
    lastExportedAt: input.lastExportedAt ?? null,
  };
}

function normalizeEventRecord(record, fallbackTimestamp = new Date().toISOString()) {
  if (!record) return null;
  return buildEventRecord(
    record,
    record.updatedAt ?? record.createdAt ?? fallbackTimestamp
  );
}

function createLocalId() {
  return globalThis.crypto?.randomUUID?.() ?? `event-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sortEvents(events) {
  return [...events]
    .map(event => normalizeEventRecord(event))
    .filter(Boolean)
    .sort((left, right) =>
      String(right.updatedAt ?? '').localeCompare(String(left.updatedAt ?? ''))
    );
}

function ensureObjectStore(db, storeName) {
  if (!db.objectStoreNames.contains(storeName)) {
    db.createObjectStore(storeName, { keyPath: 'id' });
  }
}

function requestFromStore(db, storeName, mode, buildRequest) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = buildRequest(transaction.objectStore(storeName));

    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? transaction.error ?? new Error('IndexedDB 讀取失敗'));
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction 失敗'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction 已取消'));
  });
}

export const localFirstPersistenceAdapter = createIndexedDbPersistenceAdapter();

function normalizeOptionalInteger(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.floor(parsed));
}

function normalizeTableCount(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TABLE_COUNT;
  return Math.min(80, Math.max(1, Math.floor(parsed)));
}

function normalizeEventType(value) {
  const normalized = String(value ?? 'wedding').trim();
  return normalized || 'wedding';
}

function normalizeSeatingMode(value) {
  return value === 'table-only' ? 'table-only' : 'seat-level';
}
