/**
 * One tab's saving session, independent of any UI framework.
 *
 * - Every read/write of the store runs on one queue, one at a time.
 * - Unsaved edits remember which activity they belong to.
 * - While loading has failed nothing is written; after a version conflict nothing is
 *   autosaved until the user picks what to keep.
 * - IndexedDB cannot finish a write while the page is going away, so unsaved edits are
 *   first copied to localStorage ("recovery records") and replayed by the next load
 *   through the same version check.
 */
import { hasMeaningfulActivityData, LARGE_IMPORT_ROWS } from './backupReminder.js';
import {
  getBackupStatus,
  LEGACY_CHANGE_COUNT_KEY,
  LEGACY_LAST_BACKUP_KEY,
  markLargeImport,
  pickBackupMeta,
  sameSeatingContent,
  withoutBackupMeta,
} from './backupState.js';
import { isSaveConflict, SaveConflictError } from './indexedDbPersistence.js';
import { normalizeSeatingState } from './seatingIntegrity.js';
import { AUTOSAVE_DEBOUNCE_MS, buildInitialState } from './seatingStateCore.js';
import { requestPersistentStorage } from './storagePersistence.js';
import {
  isNeutralEventBundle,
  migrateEventSettings,
  readEventBundle,
  removeAllEventData,
  removeEventData,
  replaceEventBundle,
  writeEventBundle,
} from './eventSettings.js';

export const SAVE_CHANNEL_NAME = 'wedding-seating-local-save';
export const RECOVERY_KEY_PREFIX = 'wedding-seating-recovery:v1:';
/** Restore points made before these also keep the activity's settings. */
const SETTINGS_REPLACING_REASONS = new Set(['overwrite-import']);

export function createLocalSaveCoordinator({
  adapter,
  debounceMs = AUTOSAVE_DEBOUNCE_MS,
  createChannel = createBroadcastChannel,
  storage = defaultStorage(),
  requestPersistence = requestPersistentStorage,
} = {}) {
  const tabId = globalThis.crypto?.randomUUID?.() ?? `tab-${Date.now()}-${Math.random()}`;
  const listeners = new Set();
  let snapshot = {
    state: buildInitialState(),
    events: [],
    currentEvent: null,
    storageReady: false,
    storageStatus: 'loading',
    saveFailure: null,
    loadFailed: false,
    conflict: null,
    hasUnsavedChanges: false,
    backup: getBackupStatus(null),
  };
  // Not written yet: { eventId, appState, writer: { tab, seq }, edits }.
  // `edits` holds one `[tab, seq]` per user edit, to count changes since the last backup.
  // An edit recovered from an earlier page also carries the `baseRevision` it was made
  // on and its `source` record.
  let pending = null;
  let editSeq = 0;
  let batchSeq = null;
  let persistenceRequested = false;
  const recovery = createRecoveryStore(storage);
  let timer = null;
  let queue = Promise.resolve();
  let loading = null;
  let channel = null;

  const openEventId = () => snapshot.currentEvent?.id;
  const canWrite = () => snapshot.storageReady && !snapshot.loadFailed && !snapshot.conflict;
  const currentWriter = () => ({ tab: tabId, seq: editSeq });
  const ownRecordKey = eventId => recovery.keyFor(eventId, tabId);

  function editOf(eventId, appState) {
    const prior = pending?.eventId === eventId ? pending : null;
    // A further edit on top of a recovered one is still based on the same stored version.
    const base = prior?.source
      ? { baseRevision: prior.baseRevision, source: prior.source }
      : {};
    return {
      ...base,
      eventId,
      appState,
      writer: currentWriter(),
      edits: prior?.edits ?? [],
    };
  }

  /** One user action may update the state several times in a row; it counts once. */
  function countEdit() {
    const last = pending.edits.at(-1);
    const sameAction = batchSeq !== null && last?.[0] === tabId && last[1] === batchSeq;
    pending.edits = [...(sameAction ? pending.edits.slice(0, -1) : pending.edits), [tabId, editSeq]];
    if (batchSeq === null) queueMicrotask(() => { batchSeq = null; });
    batchSeq = editSeq;
    if (!persistenceRequested) {
      persistenceRequested = true;
      void requestPersistence?.();
    }
  }

  /**
   * Synchronous on purpose: this is all that is guaranteed to run while the page closes.
   * Returns false only when an edit worth keeping could not be recorded.
   */
  function keepForNextLoad() {
    if (!pending || pending.untouched) return true; // an untouched recovered edit is still stored
    // Edits to an activity the user deleted elsewhere are not written back.
    if (snapshot.conflict?.reason === 'deleted' && !pending.source) return true;

    const key = ownRecordKey(pending.eventId);
    const written = recovery.write(key, {
      version: 1,
      eventId: pending.eventId,
      baseRevision: pending.baseRevision ?? adapter.getKnownRevision?.(pending.eventId) ?? -1,
      writer: pending.writer,
      event: snapshot.events.find(event => event.id === pending.eventId) ?? snapshot.currentEvent,
      appState: pending.appState,
      edits: pending.edits,
      savedAt: new Date().toISOString(),
    });
    if (written && pending.source && pending.source.key !== key) {
      recovery.remove(pending.source.key, pending.source.seq);
    }
    return written;
  }

  /** Drops the records of an edit that is now stored, or that the user gave up. */
  function forgetRecords(item, eventId = item?.eventId, upToSeq = item?.writer.seq) {
    recovery.remove(ownRecordKey(eventId), upToSeq);
    if (item?.source) recovery.remove(item.source.key, item.source.seq);
  }

  function publish(patch) {
    snapshot = { ...snapshot, ...patch, hasUnsavedChanges: pending !== null };
    snapshot.backup = getBackupStatus(snapshot.currentEvent, pending, snapshot.state);
    listeners.forEach(listener => listener(snapshot));
  }

  function enqueue(task) {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  }

  function cancelTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function scheduleSave() {
    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      void flush('autosave');
    }, debounceMs);
  }

  function announce(type, eventId) {
    channel?.postMessage({ type, eventId, source: tabId });
  }

  function recordFailure(error, source) {
    console.error(`[localSave] Local ${source} failed:`, error);
    publish({
      storageStatus: 'error',
      saveFailure: {
        title: '最近變更尚未儲存在本機',
        message: `目前資料仍保留在畫面狀態中；請確認瀏覽器允許 IndexedDB 本機儲存後重試。錯誤：${error?.message ?? '未知錯誤'}`,
        source,
        failedAt: new Date().toISOString(),
      },
    });
  }

  function enterConflict(reason) {
    if (snapshot.conflict?.reason === 'deleted' || snapshot.conflict?.reason === reason) return;
    cancelTimer();
    publish({
      conflict: { reason, recovered: Boolean(pending?.source) },
      saveFailure: null,
      storageStatus: 'error',
    });
  }

  function applyResult(result = {}, { replaceScreen = false } = {}) {
    const events = Array.isArray(result.events) ? result.events : result.event ? [result.event] : [];
    const event = result.event ?? events[0] ?? null;
    // Results for the activity already open never overwrite what is on screen.
    const replace = replaceScreen || event?.id !== openEventId();
    const state = replace
      ? normalizeSeatingState(result.appState ?? buildInitialState())
      : snapshot.state;
    if (replace) {
      cancelTimer();
      pending = null;
    }

    publish({
      state,
      events,
      currentEvent: event,
      storageReady: true,
      loadFailed: false,
      conflict: null,
      saveFailure: null,
      storageStatus: pending ? 'saving' : 'saved',
    });
    return { ...result, events, event, appState: state };
  }

  function failLoad(error) {
    console.error('[localSave] Local load failed:', error);
    cancelTimer();
    pending = null;
    publish({
      storageReady: true,
      loadFailed: true,
      conflict: null,
      storageStatus: 'error',
      saveFailure: {
        kind: 'load',
        title: '讀取本機資料失敗',
        message: `瀏覽器裡已儲存的資料沒有被更動。畫面上的空白內容不是你的資料，讀取成功前無法編輯。錯誤：${error?.message ?? '未知錯誤'}`,
        source: 'load',
        failedAt: new Date().toISOString(),
      },
    });
  }

  /**
   * Replays recovery records, oldest first, without touching the screen. Returns what
   * to show, plus the first record that could not be stored (it stays where it is).
   * Only call from inside a queued task, with nothing unsaved.
   */
  async function recoverUnsaved(opened) {
    const openId = opened.event?.id;
    let held = null;
    let openChanged = false;

    for (const record of recovery.list()) {
      try {
        await adapter.saveState(record.appState, {
          eventId: record.eventId,
          expectedRevision: record.baseRevision,
          writer: record.writer,
          backup: { edits: recordedEdits(record) },
        });
        recovery.remove(record.key, record.writer.seq);
        announce('saved', record.eventId);
        openChanged ||= record.eventId === openId;
      } catch (error) {
        held ??= { record, error };
      }
    }
    if (!held && !openChanged) return { result: opened, held };

    const showId = held?.record.eventId ?? openId;
    const events = await adapter.listEvents();
    if (held && !events.some(event => event.id === showId)) {
      // Its activity is gone: show the edit with the details it was saved with.
      const event = { ...held.record.event, id: showId };
      return { result: { event, events, appState: held.record.appState }, held, deleted: true };
    }
    return { result: await adapter.switchEvent(showId), held };
  }

  function show({ result, held, deleted }) {
    applyResult(result, { replaceScreen: true });
    if (!held) return;

    const { record, error } = held;
    pending = {
      eventId: record.eventId,
      appState: normalizeSeatingState(record.appState),
      writer: record.writer,
      baseRevision: record.baseRevision,
      source: { key: record.key, seq: record.writer.seq },
      edits: recordedEdits(record),
      untouched: true,
    };
    publish({ state: pending.appState, storageStatus: 'error' });
    if (isSaveConflict(error)) {
      publish({ conflict: { reason: deleted ? 'deleted' : error.reason, recovered: true } });
    } else {
      recordFailure(error, 'recover');
    }
  }

  /** After a conflict is resolved, brings up the next record that still needs a decision. */
  async function showNextRecovery() {
    if (recovery.list().length === 0) return;
    try {
      await drain();
      const opened = { event: snapshot.currentEvent, events: snapshot.events, appState: snapshot.state };
      const next = await recoverUnsaved(opened);
      if (next.result !== opened || next.held) show(next);
    } catch (error) {
      // The screen may now be behind what was just written, so stop editing.
      failLoad(error);
    }
  }

  function load() {
    loading ??= enqueue(async () => {
      try {
        const opened = adapter.loadCurrentEvent
          ? await adapter.loadCurrentEvent()
          : { appState: await adapter.loadState(), events: [], event: null };
        const recovered = await recoverUnsaved(await adoptLegacyBackupTime(opened));
        // Before the first render, so every activity has its own settings when shown.
        await migrateEventSettings({
          events: recovered.result.events,
          hasContent: async event => {
            const appState = await adapter.loadEventState?.(event.id);
            return Boolean(appState?.guests?.length || appState?.venueElements?.length);
          },
          storage,
        });
        show(recovered);
        return { success: true };
      } catch (error) {
        failLoad(error);
        return { success: false, error };
      }
    }).finally(() => { loading = null; });
    return loading;
  }

  /**
   * Older versions kept one backup time for all activities. It can only be attributed
   * when there is exactly one; either way the old keys are then dropped.
   */
  async function adoptLegacyBackupTime(opened) {
    try {
      const time = storage?.getItem(LEGACY_LAST_BACKUP_KEY) ?? null;
      const count = storage?.getItem(LEGACY_CHANGE_COUNT_KEY) ?? null;
      if (time === null && count === null) return opened;
      let adopted = opened;
      if (opened.events?.length === 1 && Number.isFinite(Date.parse(time)) && adapter.markBackedUp) {
        const { event, events } = await adapter.markBackedUp(opened.events[0].id, {
          exportedAt: new Date(time).toISOString(),
        });
        adopted = { ...opened, event, events };
      }
      removeLegacyBackupKeys();
      return adopted;
    } catch (error) {
      // The keys stay, so the next load tries again.
      console.warn('[localSave] Could not move the old backup time:', error);
      return opened;
    }
  }

  function removeLegacyBackupKeys() {
    try {
      storage?.removeItem(LEGACY_LAST_BACKUP_KEY);
      storage?.removeItem(LEGACY_CHANGE_COUNT_KEY);
    } catch {
      // Storage is blocked; there is nothing to remove from it.
    }
  }

  // Only call from inside a queued task.
  async function savePending(source) {
    if (snapshot.conflict) {
      return { success: false, reason: 'conflict', error: new SaveConflictError(snapshot.conflict.reason, openEventId()) };
    }
    if (!canWrite()) return { success: false, reason: 'not-loaded' };

    const item = pending;
    if (!item) return { success: true, reason: 'no-pending-state' };

    publish({ storageStatus: 'saving' });
    try {
      const result = await adapter.saveState(item.appState, {
        eventId: item.eventId,
        writer: item.writer,
        backup: { edits: item.edits },
        ...(item.source ? { expectedRevision: item.baseRevision } : {}),
      });
      // A newer edit made during the write stays queued, now based on what was written.
      if (pending === item) pending = null;
      else if (pending?.eventId === item.eventId) {
        pending = {
          ...pending,
          source: undefined,
          baseRevision: undefined,
          edits: pending.edits.slice(item.edits.length),
        };
      }
      forgetRecords(item);
      announce('saved', item.eventId);
      publish({
        ...(result?.event && result.event.id === openEventId() ? { currentEvent: result.event } : {}),
        ...(Array.isArray(result?.events) ? { events: result.events } : {}),
        saveFailure: null,
        storageStatus: pending ? 'saving' : 'saved',
      });
      return { success: true, ...result };
    } catch (error) {
      if (isSaveConflict(error)) enterConflict(error.reason);
      else recordFailure(error, source);
      return { success: false, error };
    }
  }

  // Only call from inside a queued task.
  async function drain() {
    while (pending || snapshot.conflict) {
      const result = await savePending('flush');
      if (!result.success) throw result.error ?? new Error('目前無法儲存');
    }
  }

  // Only call from inside a queued task. Throws unless what is on screen is stored.
  async function requireStoredScreen() {
    if (!canWrite()) throw new Error('目前無法寫入本機資料');
    await drain();
    if (!adapter.checkEventVersion) return;
    const version = await adapter.checkEventVersion(openEventId(), { tab: tabId });
    if (version !== 'current') {
      enterConflict(version);
      throw new SaveConflictError(version, openEventId());
    }
  }

  function flush(source = 'flush') {
    cancelTimer();
    return enqueue(() => savePending(source));
  }

  function saveCurrent(source) {
    cancelTimer();
    return enqueue(() => {
      if (canWrite()) pending ??= editOf(openEventId(), snapshot.state);
      return savePending(source);
    });
  }

  /**
   * Activity operations. They wait for unsaved edits first, except `force`
   * (clearing everything), which must work even when nothing else can.
   */
  function runOperation(source, operation, { force = false, discardsOpenActivity = () => false, change, cleanUp } = {}) {
    return enqueue(async () => {
      if (!force) {
        if (!snapshot.storageReady || snapshot.loadFailed) throw new Error('本機資料尚未讀取成功，請先重新讀取');
        await drain();
      }

      const discards = discardsOpenActivity();
      let result;
      publish({ storageStatus: 'saving' });
      try {
        result = await operation();
      } catch (error) {
        if (isSaveConflict(error)) enterConflict(error.reason);
        else if (snapshot.loadFailed || snapshot.conflict) publish({ storageStatus: 'error' });
        else recordFailure(error, source);
        throw error;
      }
      cleanUp?.();
      if (change) announce(change.type, change.eventId);

      // Edits made while this ran still belong to the activity on screen.
      if (!discards && result.event?.id !== openEventId()) {
        try {
          await drain();
        } catch (error) {
          publish({ events: result.events });
          throw error;
        }
      }
      return applyResult(result, { replaceScreen: discards });
    });
  }

  async function checkRemoteChange({ type, eventId }) {
    const openId = openEventId();
    if (!openId || snapshot.loadFailed || !adapter.checkEventVersion) return;
    if (type !== 'cleared' && eventId !== openId) return;
    try {
      // Another tab recorded a backup or restore point: refresh those fields only.
      if (type === 'meta') {
        showBackupMeta(await adapter.listEvents());
        return;
      }
      // The message is only a hint; storage decides whether this tab is outdated.
      const version = await adapter.checkEventVersion(openId, { tab: tabId });
      if (version === 'current') return;
      const reason = type === 'saved' ? version : 'deleted';
      enterConflict(reason);
      // Deleted or cleared on purpose elsewhere: do not write the edit back to localStorage.
      if (reason === 'deleted' && pending?.source) pending = { ...pending, source: undefined };
    } catch {
      // The version check on the next save still protects the data.
    }
  }

  /** Takes over the stored backup fields without touching anything else on screen. */
  function showBackupMeta(events) {
    const stored = events.find(event => event.id === openEventId());
    if (!stored) return;
    publish({
      events,
      currentEvent: {
        ...withoutBackupMeta(snapshot.currentEvent),
        lastExportedAt: stored.lastExportedAt,
        ...pickBackupMeta(stored),
      },
    });
  }

  /** What a backup of `eventId` made from the screen right now would contain. */
  function backupBaseline(eventId) {
    if (eventId !== openEventId()) {
      const stored = snapshot.events.find(event => event.id === eventId);
      return { includedChanges: stored?.changeCountSinceBackup ?? 0, includedImports: [] };
    }
    return {
      includedChanges: snapshot.backup.changeCount,
      includedImports: snapshot.state.largeImport?.includes ?? [],
    };
  }

  /**
   * Stores a new activity's settings before the activity exists, so it is never shown
   * without them, and drops them again if creating it fails.
   */
  async function withEventData(eventId, bundle, create) {
    writeEventBundle(eventId, bundle, storage);
    try {
      return await create();
    } catch (error) {
      removeEventData(eventId, storage);
      throw error;
    }
  }

  function requireAdapter(method, label) {
    if (!adapter[method]) throw new Error(`目前的持久化 adapter 不支援${label}`);
  }

  return {
    stateRef: {
      get current() { return snapshot.state; },
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    start() {
      if (!channel) {
        channel = createChannel(SAVE_CHANNEL_NAME);
        if (channel) {
          channel.onmessage = ({ data }) => {
            if (data && data.source !== tabId) void enqueue(() => checkRemoteChange(data));
          };
        }
      }
      if (!snapshot.storageReady) void load();
    },
    stop() {
      void flush();
      channel?.close();
      channel = null;
    },
    /**
     * The page is being hidden (`closing: false`) or left. After a conflict only leaving
     * keeps a record, so switching tabs does not copy edits the user can still see.
     * Returns false if closing now could lose an edit.
     */
    suspend({ closing }) {
      const kept = closing || !snapshot.conflict ? keepForNextLoad() : true;
      void flush();
      return kept;
    },
    /** Back from the back/forward cache: others may have written while frozen. */
    resume() {
      void flush();
      void enqueue(() => checkRemoteChange({ type: 'saved', eventId: openEventId() }));
    },
    /** `largeImportRows` marks an edit that brought in that many imported rows. */
    setState(valueOrUpdater, { largeImportRows = 0 } = {}) {
      const prev = snapshot.state;
      if (!snapshot.storageReady || snapshot.loadFailed) return prev;
      let next = typeof valueOrUpdater === 'function' ? valueOrUpdater(prev) : valueOrUpdater;
      if (Object.is(next, prev)) return next;

      const changed = !sameSeatingContent(prev, next);
      if (changed && largeImportRows >= LARGE_IMPORT_ROWS) next = markLargeImport(next, largeImportRows);
      editSeq += 1;
      pending = editOf(openEventId(), next);
      if (changed) countEdit();
      if (snapshot.conflict) {
        publish({ state: next });
      } else {
        scheduleSave();
        publish({ state: next, storageStatus: 'saving' });
      }
      return next;
    },
    flush,
    async saveNow() {
      const result = await saveCurrent('manual');
      if (!result.success) throw result.error ?? new Error('目前無法儲存');
      return result;
    },
    async retry() {
      if (snapshot.loadFailed) return { ...await load(), reloaded: true };
      if (!snapshot.saveFailure) return { success: false, reason: 'no-failure' };
      return saveCurrent('retry');
    },
    dismissFailure() {
      // Hides the banner only: the status keeps saying the data is not saved.
      if (!snapshot.loadFailed) publish({ saveFailure: null });
    },
    getEditBlockReason() {
      if (snapshot.loadFailed) return '本機資料尚未讀取成功，請先重新讀取';
      if (snapshot.conflict) return '請先處理上方的分頁版本提示';
      return null;
    },

    /**
     * Take this together with the content of a backup file, then hand it to
     * `markBackedUp`: edits made while the file is being produced are not in it.
     */
    getBackupBaseline() {
      return backupBaseline(openEventId());
    },
    /**
     * Call after a backup of the open activity was downloaded. Resolves with
     * `success: false` if that could not be recorded.
     */
    markBackedUp(eventId = openEventId(), exportedAt = new Date().toISOString(), baseline = backupBaseline(eventId)) {
      const { includedChanges, includedImports } = baseline;
      return enqueue(async () => {
        try {
          requireAdapter('markBackedUp', '記錄備份時間');
          if (eventId === openEventId()) await requireStoredScreen();
          const { events } = await adapter.markBackedUp(eventId, { exportedAt, includedChanges, includedImports });
          if (eventId === openEventId()) showBackupMeta(events);
          else publish({ events });
          announce('meta', eventId);
          return { success: true };
        } catch (error) {
          console.error('[localSave] Recording the backup failed:', error);
          return { success: false, error };
        }
      });
    },
    /**
     * Keeps a copy of the open activity before something replaces its content.
     * `skipped` means there was nothing worth keeping (an earlier point stays).
     * `reason: 'blocked'` means editing is not possible anyway.
     */
    createRestorePoint(reason) {
      return enqueue(async () => {
        const eventId = openEventId();
        try {
          requireAdapter('saveRestorePoint', '建立還原點');
          if (!canWrite()) return { success: false, reason: 'blocked' };
          const eventBundle = SETTINGS_REPLACING_REASONS.has(reason)
            ? readEventBundle(eventId, storage)
            : undefined;
          let point = { appState: snapshot.state, reason, eventBundle };
          if (!hasMeaningfulActivityData(snapshot.state, snapshot.currentEvent)) {
            if (!eventBundle || isNeutralEventBundle(eventBundle)) return { success: true, skipped: true };
            // Only settings would be lost. An earlier point that holds data stays,
            // and takes them over.
            const earlier = await adapter.loadRestorePoint?.(eventId);
            if (earlier?.appState && hasMeaningfulActivityData(earlier.appState, snapshot.currentEvent)) {
              point = { ...earlier, eventBundle };
            }
          }
          await requireStoredScreen();
          const { events } = await adapter.saveRestorePoint(eventId, point);
          showBackupMeta(events);
          announce('meta', eventId);
          return { success: true };
        } catch (error) {
          console.error('[localSave] Saving a restore point failed:', error);
          return { success: false, reason: snapshot.conflict ? 'blocked' : 'storage', error };
        }
      });
    },
    /** The open activity's restore point, or null. */
    readRestorePoint() {
      return enqueue(async () => {
        const record = await adapter.loadRestorePoint?.(openEventId());
        return record?.appState
          ? { ...record, appState: normalizeSeatingState(record.appState) }
          : null;
      });
    },

    /**
     * Stores what is on screen and checks that no other tab has changed the activity.
     * A version conflict found here shows like any other (`getEditBlockReason`).
     */
    verifyStored() {
      return enqueue(async () => {
        try {
          await requireStoredScreen();
          return { success: true };
        } catch (error) {
          return { success: false, error };
        }
      });
    },
    /**
     * Replaces the open activity's data, and with `eventBundle` its settings too, as one
     * step: both are stored or neither is, and the screen only changes once they are.
     * Throws when nothing was replaced.
     */
    replaceContent({ appState, eventBundle } = {}) {
      return enqueue(async () => {
        await requireStoredScreen();
        const eventId = openEventId();
        const next = { ...normalizeSeatingState(appState), lastSaved: new Date().toISOString() };
        const changed = !sameSeatingContent(snapshot.state, next);
        editSeq += 1;
        const undoSettings = eventBundle ? replaceEventBundle(eventId, eventBundle, storage) : null;
        let result;
        try {
          result = await adapter.saveState(next, {
            eventId,
            writer: currentWriter(),
            backup: { edits: changed ? [[tabId, editSeq]] : [] },
          });
        } catch (error) {
          if (isSaveConflict(error)) enterConflict(error.reason);
          try {
            undoSettings?.();
          } catch {
            const partial = new Error('排座資料沒有寫入，但這個活動的設定可能已經改變，請檢查活動的名稱與匯出設定。', { cause: error });
            partial.partialWrite = true;
            throw partial;
          }
          throw error;
        }
        // Anything typed during the write belonged to the replaced content.
        cancelTimer();
        pending = null;
        announce('saved', eventId);
        publish({
          state: next,
          ...(result?.event ? { currentEvent: result.event } : {}),
          ...(Array.isArray(result?.events) ? { events: result.events } : {}),
          saveFailure: null,
          storageStatus: 'saved',
        });
        return { success: true };
      });
    },

    /** `input.workspaceBundle` sets the new activity's settings; defaults are neutral. */
    createEvent(input = {}) {
      requireAdapter('createEvent', '建立活動');
      const { workspaceBundle, ...eventInput } = input;
      const id = eventInput.id ?? createEventId();
      return runOperation('create-event', () => withEventData(id, workspaceBundle, () => adapter.createEvent({
        ...eventInput,
        id,
        appState: eventInput.appState ?? buildInitialState(eventInput),
      })));
    },
    updateEvent(eventId = openEventId(), input = {}) {
      requireAdapter('updateEvent', '編輯活動');
      if (!eventId) throw new Error('缺少要編輯的活動 ID');
      return runOperation('update-event', () => adapter.updateEvent(eventId, input, { writer: currentWriter() }), {
        change: { type: 'saved', eventId },
      });
    },
    async switchEvent(eventId) {
      requireAdapter('switchEvent', '切換活動');
      if (!eventId) throw new Error('缺少活動 ID');
      if (eventId === openEventId()) {
        const result = await flush();
        if (!result.success) throw result.error ?? new Error('目前無法儲存');
        return { event: snapshot.currentEvent, events: snapshot.events, appState: snapshot.state };
      }
      return runOperation('switch-event', () => adapter.switchEvent(eventId));
    },
    duplicateEvent(sourceEventId = openEventId(), input = {}) {
      requireAdapter('duplicateEvent', '複製活動');
      if (!sourceEventId) throw new Error('缺少要複製的活動 ID');
      const id = createEventId();
      return runOperation('duplicate-event', () => withEventData(
        id,
        readEventBundle(sourceEventId, storage),
        () => adapter.duplicateEvent(sourceEventId, { ...input, id }),
      ));
    },
    deleteEvent(eventId) {
      requireAdapter('deleteEvent', '刪除活動');
      if (!eventId) throw new Error('缺少要刪除的活動 ID');
      return runOperation('delete-event', () => adapter.deleteEvent(eventId, { writer: currentWriter() }), {
        discardsOpenActivity: () => eventId === openEventId(),
        // Records hold guest names, so they go with the activity.
        cleanUp: () => {
          recovery.removeActivity(eventId);
          removeEventData(eventId, storage);
        },
        change: { type: 'deleted', eventId },
      });
    },
    clearAllLocalData() {
      requireAdapter('clearAllLocalData', '清除全部本機資料');
      return runOperation('clear-all-local-data', () => adapter.clearAllLocalData(), {
        force: true,
        discardsOpenActivity: () => true,
        cleanUp: () => {
          recovery.removeAll();
          removeLegacyBackupKeys();
          removeAllEventData(storage);
        },
        change: { type: 'cleared' },
      });
    },

    /** Conflict choice 1: drop this tab's edits and show what is stored. */
    loadLatestVersion() {
      return enqueue(async () => {
        if (!snapshot.conflict) return { success: false, reason: 'no-conflict' };
        // A deleted activity has no latest version; a recovered edit of it can still be discarded.
        const gone = snapshot.conflict.reason === 'deleted';
        if (gone && !snapshot.conflict.recovered) return { success: false, reason: 'deleted' };
        const eventId = openEventId();
        const discarded = pending;
        try {
          let result;
          if (gone) {
            result = await adapter.loadCurrentEvent();
          } else {
            const events = await adapter.listEvents();
            if (!events.some(event => event.id === eventId)) {
              publish({ events });
              enterConflict('deleted');
              return { success: false, reason: 'deleted' };
            }
            result = await adapter.switchEvent(eventId);
          }
          forgetRecords(discarded, eventId, Infinity);
          applyResult(result, { replaceScreen: true });
          await showNextRecovery();
          return { success: true };
        } catch (error) {
          console.error('[localSave] Loading the latest version failed:', error);
          return { success: false, error };
        }
      });
    },
    /**
     * Conflict choice 2: keep what is on screen as a separate activity. Pass the settings
     * on screen: another tab may have deleted the stored ones.
     */
    saveAsNewActivity({ workspaceSettings } = {}) {
      return enqueue(async () => {
        if (!snapshot.conflict) return { success: false, reason: 'no-conflict' };
        const source = snapshot.currentEvent;
        const appState = snapshot.state;
        const kept = pending;
        try {
          const id = createEventId();
          const bundle = readEventBundle(source?.id, storage);
          const result = await withEventData(id, {
            ...bundle,
            workspaceSettings: workspaceSettings ?? bundle.workspaceSettings,
          }, () => adapter.createEvent({
            ...withoutBackupMeta(source ?? {}),
            id,
            name: `${source?.name ?? '未命名活動'}（另存）`,
            createdAt: undefined,
            lastExportedAt: null,
            appState,
          }));
          forgetRecords(kept, source?.id, Infinity);
          // Edits made during the write are newer than what was just stored.
          pending = snapshot.state === appState
            ? null
            : {
              eventId: result.event.id,
              appState: snapshot.state,
              writer: currentWriter(),
              edits: [[tabId, editSeq]],
            };
          if (pending) scheduleSave();
          publish({
            events: result.events,
            currentEvent: result.event,
            conflict: null,
            saveFailure: null,
            storageStatus: pending ? 'saving' : 'saved',
          });
          const saved = result.event;
          await showNextRecovery();
          return { success: true, event: saved };
        } catch (error) {
          console.error('[localSave] Saving as a new activity failed:', error);
          return { success: false, error };
        }
      });
    },
  };
}

function createEventId() {
  return globalThis.crypto?.randomUUID?.() ?? `event-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Recovery records written before edits were counted hold one unsaved edit. */
function recordedEdits(record) {
  return Array.isArray(record.edits) ? record.edits : [[record.writer.tab, record.writer.seq]];
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * One record per tab and activity. Every call tolerates storage that is full, blocked
 * or missing: the save then falls back to the best-effort flush alone.
 */
function createRecoveryStore(storage) {
  const activityPrefix = eventId => `${RECOVERY_KEY_PREFIX}${encodeURIComponent(eventId)}:`;

  function keys(prefix = RECOVERY_KEY_PREFIX) {
    try {
      return Array.from({ length: storage.length }, (_, index) => storage.key(index))
        .filter(key => key?.startsWith(prefix));
    } catch {
      return [];
    }
  }

  // Unreadable or malformed records are ignored.
  function read(key) {
    try {
      const record = JSON.parse(storage.getItem(key));
      const valid = record?.version === 1
        && typeof record.eventId === 'string'
        && Number.isInteger(record.baseRevision)
        && typeof record.writer?.tab === 'string'
        && Number.isInteger(record.writer.seq)
        // Junk entries would be silently dropped on apply, taking real data with them.
        && [record.appState?.tables, record.appState?.guests]
          .every(list => Array.isArray(list) && list.every(item => typeof item?.id === 'string'));
      if (!valid) return null;
      normalizeSeatingState(record.appState);
      return { ...record, key };
    } catch {
      return null;
    }
  }

  function drop(key) {
    try {
      storage.removeItem(key);
    } catch {
      // Nothing to do: a later load sees the edit is already stored and tries again.
    }
  }

  return {
    keyFor: (eventId, tab) => `${activityPrefix(eventId)}${tab}`,
    write(key, record) {
      try {
        storage.setItem(key, JSON.stringify(record));
        return true;
      } catch (error) {
        console.warn('[localSave] Could not keep a recovery record:', error);
        return false;
      }
    },
    list: () => keys()
      .map(read)
      .filter(Boolean)
      .sort((left, right) => String(left.savedAt).localeCompare(String(right.savedAt))),
    /** Removes a record unless it now holds a newer edit than `upToSeq`. */
    remove(key, upToSeq = Infinity) {
      if (read(key)?.writer.seq > upToSeq) return;
      drop(key);
    },
    removeActivity: eventId => keys(activityPrefix(eventId)).forEach(drop),
    removeAll: () => keys().forEach(drop),
  };
}

function createBroadcastChannel(name) {
  if (typeof globalThis.BroadcastChannel !== 'function') return null;
  try {
    return new globalThis.BroadcastChannel(name);
  } catch {
    return null;
  }
}
