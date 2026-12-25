import {
  addBackedUpImports,
  pickBackupMeta,
  restorePointSettingId,
  withoutBackupMeta,
  withoutLargeImport,
} from './backupState.js';
import { DEFAULT_TABLE_CAPACITY, DEFAULT_TABLE_COUNT, DEFAULT_TABLE_TYPE, normalizeTableCapacity, normalizeTableType } from './constants.js';

export const LOCAL_FIRST_DB_NAME = 'wedding-seating-local-first';
export const LOCAL_FIRST_DB_VERSION = 1;
export const DEFAULT_EVENT_ID = 'default-event';
export const CURRENT_SNAPSHOT_ID = 'current';
export const LOCAL_FIRST_SCHEMA_VERSION = 1;
export const CURRENT_EVENT_SETTING_ID = 'current-event-id';
const WRITERS_KEPT = 20;

export const LOCAL_FIRST_STORE_NAMES = {
  events: 'events',
  eventSnapshots: 'eventSnapshots',
  settings: 'settings',
};

export const SAVE_CONFLICT_CODE = 'SAVE_CONFLICT';
export const isSaveConflict = error => error?.code === SAVE_CONFLICT_CODE;

/** Another tab changed or deleted the activity since this tab last read it. */
export class SaveConflictError extends Error {
  constructor(reason, eventId) {
    super(reason === 'deleted'
      ? '這個活動已在其他分頁刪除，請先處理上方提示'
      : '這個活動已在其他分頁更新，請先處理上方提示');
    this.name = 'SaveConflictError';
    this.code = SAVE_CONFLICT_CODE;
    this.reason = reason;
    this.eventId = eventId;
  }
}

export function createIndexedDbPersistenceAdapter({
  driver = createIndexedDbDriver(),
  eventId = DEFAULT_EVENT_ID,
} = {}) {
  let currentEventId = eventId;
  // Revision of the stored data behind what this tab shows, per activity. Entries are
  // kept after a delete on purpose, so a late save cannot bring the activity back.
  const knownRevisions = new Map();

  async function loadCurrentEvent() {
    const settingEventId = await driver.getSetting?.(CURRENT_EVENT_SETTING_ID);
    const events = await driver.listEvents();
    const selectedEvent = events.find(event => event.id === settingEventId)
      ?? events.find(event => event.id === currentEventId)
      ?? events[0]
      ?? null;

    if (selectedEvent) {
      const snapshot = await driver.loadSnapshot(selectedEvent.id);
      currentEventId = selectedEvent.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      knownRevisions.set(currentEventId, revisionOf(snapshot));
      return {
        event: selectedEvent,
        events,
        appState: snapshot?.appState ?? null,
      };
    }

    const legacySnapshot = await driver.loadSnapshot(CURRENT_SNAPSHOT_ID);
    const now = new Date().toISOString();
    const defaultEvent = buildEventRecord({ id: currentEventId, name: '預設婚禮排座' }, now);

    try {
      await saveEventSnapshot(defaultEvent, legacySnapshot?.appState ?? null, now, null);
    } catch (error) {
      // Another tab created it between our read and write: show theirs.
      if (!isSaveConflict(error)) throw error;
      return loadCurrentEvent();
    }
    await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, defaultEvent.id);

    return {
      event: defaultEvent,
      events: await driver.listEvents(),
      appState: legacySnapshot?.appState ?? null,
    };
  }

  async function saveEventSnapshot(event, appState, timestamp, expectedRevision, { writer, editsOnly, backup } = {}) {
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

    const written = await driver.saveSnapshot({
      event: nextEvent,
      snapshot,
      expectedRevision,
      writer,
      editsOnly,
      backup,
    });
    // A skipped write may sit under newer data this tab has never shown.
    if (!written.skipped) knownRevisions.set(nextEvent.id, written.revision);
    return { event: written.event, snapshot };
  }

  async function createEvent(input = {}) {
    const now = new Date().toISOString();
    const event = buildEventRecord(input, now);
    const appState = input.appState ?? null;
    await saveEventSnapshot(event, appState, now, null);
    currentEventId = event.id;
    await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
    return { event, events: await driver.listEvents(), appState };
  }

  async function updateEvent(eventId, input = {}, { writer } = {}) {
    const existing = normalizeEventRecord(await driver.loadEvent(eventId));
    if (!existing) {
      if (eventId === currentEventId && knownRevisions.has(eventId)) {
        throw new SaveConflictError('deleted', eventId);
      }
      throw new Error('找不到要編輯的活動');
    }

    const snapshot = await driver.loadSnapshot(existing.id);
    const now = new Date().toISOString();
    const event = buildEventRecord({
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      defaultTableSize: input.defaultTableSize ?? existing.defaultTableSize,
    }, now);

    // For the open activity, the stored data must still be what is on screen.
    const expectedRevision = (existing.id === currentEventId ? knownRevisions.get(existing.id) : undefined)
      ?? revisionOf(snapshot);
    const saved = await saveEventSnapshot(event, snapshot?.appState ?? null, now, expectedRevision, { writer });
    if (currentEventId === existing.id) {
      currentEventId = event.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
    }

    return {
      event: saved.event,
      events: await driver.listEvents(),
      appState: snapshot?.appState ?? null,
    };
  }

  /** Changes backup fields only: no new revision, so no tab sees a version conflict. */
  async function updateBackupMeta(eventId, change, setting) {
    const event = await driver.updateEventMeta(eventId, change, setting);
    if (!event) throw new Error('找不到指定活動');
    return { event, events: await driver.listEvents() };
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
    /**
     * `writer` is `{ tab, seq }` of the edit being saved. `expectedRevision` defaults to
     * what this adapter last read; a recovered edit passes the revision it was based on.
     * `backup.edits` lists `[tab, seq]` per user edit to count towards the next backup.
     */
    async saveState(appState, {
      eventId: targetEventId = currentEventId,
      expectedRevision = knownRevisions.get(targetEventId) ?? null,
      writer,
      backup,
    } = {}) {
      const now = new Date().toISOString();
      // Used only when the activity has never been stored; otherwise its details are kept.
      const fallback = buildEventRecord({ id: targetEventId, name: '預設婚禮排座' }, now);
      const saved = await saveEventSnapshot(fallback, appState, now, expectedRevision, {
        writer,
        editsOnly: true,
        backup,
      });
      if (saved.event.id === currentEventId) {
        await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      }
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
    /** Reads another activity's data without making it the open one. */
    async loadEventState(readEventId) {
      return (await driver.loadSnapshot(readEventId))?.appState ?? null;
    },
    createEvent,
    updateEvent,
    async switchEvent(nextEventId) {
      const event = normalizeEventRecord(await driver.loadEvent(nextEventId));
      if (!event) throw new Error('找不到指定活動');
      const snapshot = await driver.loadSnapshot(event.id);
      currentEventId = event.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      const events = await driver.listEvents();
      knownRevisions.set(event.id, revisionOf(snapshot));
      return { event, events, appState: snapshot?.appState ?? null };
    },
    async duplicateEvent(sourceEventId, input = {}) {
      const sourceEvent = normalizeEventRecord(await driver.loadEvent(sourceEventId));
      if (!sourceEvent) throw new Error('找不到要複製的活動');
      const sourceSnapshot = await driver.loadSnapshot(sourceEventId);
      return createEvent({
        ...withoutBackupMeta(sourceEvent),
        ...input,
        id: input.id ?? createLocalId(),
        name: input.name ?? `${sourceEvent.name} 複本`,
        appState: withoutLargeImport(sourceSnapshot?.appState ?? null),
        lastExportedAt: null,
      });
    },
    async deleteEvent(deletedEventId, { writer } = {}) {
      const previousCurrentEventId = currentEventId;
      // Deleting the open activity must not destroy newer data this tab never showed.
      await driver.deleteEvent(deletedEventId, {
        expectedRevision: deletedEventId === previousCurrentEventId
          ? knownRevisions.get(deletedEventId)
          : undefined,
        writer,
      });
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
      const snapshot = await driver.loadSnapshot(nextEvent.id);
      currentEventId = nextEvent.id;
      await driver.setSetting?.(CURRENT_EVENT_SETTING_ID, currentEventId);
      // Staying on the same activity leaves the screen, and so its revision, unchanged.
      if (nextEvent.id !== previousCurrentEventId) {
        knownRevisions.set(nextEvent.id, revisionOf(snapshot));
      }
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
    async checkEventVersion(checkedEventId, { tab } = {}) {
      if (!await driver.loadEvent(checkedEventId)) return 'deleted';
      if (!knownRevisions.has(checkedEventId)) return 'current';
      const snapshot = await driver.loadSnapshot(checkedEventId);
      // Another tab may have stored this tab's own unload edits for it.
      if (tab && snapshot?.lastWriter === tab) return 'current';
      return revisionOf(snapshot) === knownRevisions.get(checkedEventId) ? 'current' : 'stale';
    },
    /**
     * Records a downloaded backup. `includedChanges` and `includedImports` describe
     * what the file contains; anything later stays counted.
     */
    markBackedUp(eventId, { exportedAt, includedChanges = 0, includedImports = [] } = {}) {
      return updateBackupMeta(eventId, event => {
        const { changeCountSinceBackup = 0, backedUpImports, ...rest } = event;
        const lastExportedAt = String(event.lastExportedAt ?? '') > exportedAt ? event.lastExportedAt : exportedAt;
        return {
          ...rest,
          lastExportedAt,
          ...pickBackupMeta({
            changeCountSinceBackup: changeCountSinceBackup - includedChanges,
            backedUpImports: addBackedUpImports(backedUpImports, includedImports),
          }),
        };
      });
    },
    /**
     * Keeps the latest restore point only, one per activity. `eventBundle` holds the
     * activity's settings, for operations that replace them too.
     */
    saveRestorePoint(eventId, { appState, reason, eventBundle, createdAt = new Date().toISOString() }) {
      const restorePoint = {
        createdAt,
        reason,
        guestCount: appState.guests?.length ?? 0,
        tableCount: appState.tables?.length ?? 0,
      };
      return updateBackupMeta(eventId, event => ({ ...event, restorePoint }), {
        id: restorePointSettingId(eventId),
        value: { eventId, createdAt, reason, appState, ...(eventBundle ? { eventBundle } : {}) },
      });
    },
    async loadRestorePoint(eventId) {
      return driver.getSetting(restorePointSettingId(eventId));
    },
    getKnownRevision(knownEventId) {
      return knownRevisions.get(knownEventId);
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

    const attempt = new Promise((resolve, reject) => {
      const request = indexedDBFactory.open(dbName, version);

      request.onupgradeneeded = () => {
        const db = request.result;
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.events);
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.eventSnapshots);
        ensureObjectStore(db, LOCAL_FIRST_STORE_NAMES.settings);
      };

      request.onsuccess = () => {
        const db = request.result;
        // Let other tabs upgrade or delete the database; the next call reopens it.
        db.onversionchange = () => {
          db.close();
          forget(attempt);
        };
        db.onclose = () => forget(attempt);
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error('IndexedDB 開啟失敗'));
      request.onblocked = () => {
        console.warn('[indexedDbPersistence] IndexedDB upgrade is blocked by another tab.');
      };
    });

    dbPromise = attempt;
    // A failed open must not be cached, or every retry would fail until reload.
    attempt.catch(() => forget(attempt));
    return attempt;
  }

  function forget(attempt) {
    if (dbPromise === attempt) dbPromise = null;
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
    async saveSnapshot({ event, snapshot, expectedRevision, writer, editsOnly, backup }) {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          [LOCAL_FIRST_STORE_NAMES.events, LOCAL_FIRST_STORE_NAMES.eventSnapshots],
          'readwrite'
        );
        const events = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.events);
        const snapshots = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.eventSnapshots);
        const storedEvent = events.get(event.id);
        const storedSnapshot = snapshots.get(snapshot.id);
        let outcome;
        let written;
        let writeError;

        // Requests finish in order, so both reads are done here. Comparing and writing
        // in one readwrite transaction keeps another tab from slipping in between.
        storedSnapshot.onsuccess = () => {
          outcome = planWrite(storedEvent.result, storedSnapshot.result, { expectedRevision, writer, editsOnly });
          written = outcome.skipped
            ? normalizeEventRecord(storedEvent.result)
            : addEdits(eventToStore(storedEvent.result, event, editsOnly), storedSnapshot.result, backup);
          if (outcome.conflict || outcome.skipped) return;
          try {
            events.put(written);
            snapshots.put(stampSnapshot(snapshot, storedSnapshot.result, writer, outcome.revision));
            // Nothing else to read, so commit without waiting for another callback.
            transaction.commit?.();
          } catch (error) {
            // Keep the real reason, and never leave one record written without the other.
            writeError = error;
            transaction.abort();
          }
        };

        transaction.oncomplete = () => (outcome.conflict
          ? reject(new SaveConflictError(outcome.conflict, event.id))
          : resolve({ revision: outcome.revision, skipped: outcome.skipped, event: written }));
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 儲存失敗'));
        transaction.onabort = () => reject(writeError ?? transaction.error ?? new Error('IndexedDB 儲存已取消'));
      });
    },
    async deleteEvent(eventId, { expectedRevision, writer } = {}) {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          Object.values(LOCAL_FIRST_STORE_NAMES),
          'readwrite'
        );
        const events = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.events);
        const snapshots = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.eventSnapshots);
        const settings = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.settings);
        const stored = snapshots.get(eventId);
        let stale = false;

        stored.onsuccess = () => {
          stale = isStaleDelete(stored.result, expectedRevision, writer);
          if (stale) return;
          events.delete(eventId);
          snapshots.delete(eventId);
          settings.delete(restorePointSettingId(eventId));
        };

        transaction.oncomplete = () => (stale
          ? reject(new SaveConflictError('stale', eventId))
          : resolve());
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 刪除活動失敗'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 刪除活動已取消'));
      });
    },
    /** Rewrites one event record, plus an optional setting, in a single transaction. */
    async updateEventMeta(eventId, change, setting) {
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(
          [LOCAL_FIRST_STORE_NAMES.events, LOCAL_FIRST_STORE_NAMES.settings],
          'readwrite'
        );
        const events = transaction.objectStore(LOCAL_FIRST_STORE_NAMES.events);
        const stored = events.get(eventId);
        let written = null;
        let writeError;

        stored.onsuccess = () => {
          if (!stored.result) return;
          try {
            written = change(normalizeEventRecord(stored.result));
            events.put(written);
            if (setting) transaction.objectStore(LOCAL_FIRST_STORE_NAMES.settings).put(setting);
            transaction.commit?.();
          } catch (error) {
            writeError = error;
            transaction.abort();
          }
        };

        transaction.oncomplete = () => resolve(written);
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 儲存失敗'));
        transaction.onabort = () => reject(writeError ?? transaction.error ?? new Error('IndexedDB 儲存已取消'));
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
    async saveSnapshot({ event, snapshot, expectedRevision, writer, editsOnly, backup }) {
      const storedEvent = stores.events.get(event.id);
      const storedSnapshot = stores.eventSnapshots.get(snapshot.id);
      const { conflict, skipped, revision } = planWrite(storedEvent, storedSnapshot, {
        expectedRevision,
        writer,
        editsOnly,
      });
      if (conflict) throw new SaveConflictError(conflict, event.id);
      const written = skipped
        ? normalizeEventRecord(storedEvent)
        : addEdits(eventToStore(storedEvent, event, editsOnly), storedSnapshot, backup);
      if (!skipped) {
        stores.events.set(event.id, written);
        stores.eventSnapshots.set(snapshot.id, stampSnapshot(snapshot, storedSnapshot, writer, revision));
      }
      return { revision, skipped, event: written };
    },
    async deleteEvent(eventId, { expectedRevision, writer } = {}) {
      if (isStaleDelete(stores.eventSnapshots.get(eventId), expectedRevision, writer)) {
        throw new SaveConflictError('stale', eventId);
      }
      stores.events.delete(eventId);
      stores.eventSnapshots.delete(eventId);
      stores.settings.delete(restorePointSettingId(eventId));
    },
    async updateEventMeta(eventId, change, setting) {
      const stored = stores.events.get(eventId);
      if (!stored) return null;
      const written = change(normalizeEventRecord(stored));
      // Settings first: if it cannot be stored, the event must not point at it.
      if (setting) stores.settings.set(setting.id, structuredClone(setting));
      stores.events.set(eventId, written);
      return written;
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

function revisionOf(snapshot) {
  return Number.isInteger(snapshot?.revision) ? snapshot.revision : 0;
}

/**
 * Decides one write against what is stored. It runs inside the write transaction.
 *
 * `expectedRevision == null` means "create": the activity must not exist yet.
 * New records start from the clock so a reused id (clearing data recreates the
 * default activity) never repeats a revision another tab still remembers.
 * `writer` is `{ tab, seq }`: a tab's own last write never counts against it, and
 * edits that are already stored are not written (or reported as a conflict) again.
 */
function planWrite(storedEvent, storedSnapshot, { expectedRevision, writer, editsOnly }) {
  if (!storedEvent) {
    return expectedRevision == null ? { revision: Date.now() } : { conflict: 'deleted' };
  }
  const revision = revisionOf(storedSnapshot);
  if (editsOnly && writer && storedSnapshot?.writers?.[writer.tab] >= writer.seq) {
    return { skipped: true, revision };
  }
  if (expectedRevision == null) return { conflict: 'stale' };
  if (revision !== expectedRevision && !wroteLast(storedSnapshot, writer)) return { conflict: 'stale' };
  return { revision: revision + 1 };
}

function wroteLast(storedSnapshot, writer) {
  return Boolean(writer) && storedSnapshot?.lastWriter === writer.tab;
}

/**
 * Saving edits keeps the stored activity details; other writes replace them, but
 * never the backup fields, which only change through saved edits and `markBackedUp`.
 */
function eventToStore(storedEvent, event, editsOnly) {
  if (!storedEvent) return event;
  const stored = normalizeEventRecord(storedEvent);
  if (editsOnly) return { ...stored, updatedAt: event.updatedAt };
  return { ...withoutBackupMeta(event), lastExportedAt: stored.lastExportedAt, ...pickBackupMeta(stored) };
}

/** Counts the edits this write stores for the first time (a replayed edit counts once). */
function addEdits(event, storedSnapshot, { edits = [] } = {}) {
  const added = edits.filter(([tab, seq]) => !(storedSnapshot?.writers?.[tab] >= seq)).length;
  if (added === 0) return event;
  return { ...event, changeCountSinceBackup: (event.changeCountSinceBackup ?? 0) + added };
}

/** Records who wrote what, keeping the most recent tabs only. */
function stampSnapshot(snapshot, storedSnapshot, writer, revision) {
  const writers = { ...storedSnapshot?.writers };
  if (writer) {
    const seq = Math.max(writer.seq, writers[writer.tab] ?? 0);
    delete writers[writer.tab];
    writers[writer.tab] = seq;
  }
  return {
    ...snapshot,
    revision,
    lastWriter: writer?.tab ?? null,
    writers: Object.fromEntries(Object.entries(writers).slice(-WRITERS_KEPT)),
  };
}

/** Deleting something already gone is fine; deleting a newer version is not. */
function isStaleDelete(storedSnapshot, expectedRevision, writer) {
  return expectedRevision != null
    && Boolean(storedSnapshot)
    && revisionOf(storedSnapshot) !== expectedRevision
    && !wroteLast(storedSnapshot, writer);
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
    ...pickBackupMeta(input),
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

function normalizeSeatingMode() {
  return 'seat-level';
}
