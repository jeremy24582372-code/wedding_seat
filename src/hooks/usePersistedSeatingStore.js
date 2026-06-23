import { useCallback, useEffect, useRef, useState } from 'react';
import { localFirstPersistenceAdapter } from '../utils/indexedDbPersistence';
import { normalizeSeatingState } from '../utils/seatingIntegrity';
import { AUTOSAVE_DEBOUNCE_MS, buildInitialState } from '../utils/seatingStateCore';

export function usePersistedSeatingStore({ adapter = localFirstPersistenceAdapter } = {}) {
  const [state, setStateRaw] = useState(buildInitialState);
  const [events, setEvents] = useState([]);
  const [currentEvent, setCurrentEvent] = useState(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState('loading');
  const [saveFailure, setSaveFailure] = useState(null);
  const stateRef = useRef(state);
  const saveTimer = useRef(null);
  const pendingState = useRef(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const recordLocalSaveFailure = useCallback((error, source) => {
    const message = error?.message ?? '未知錯誤';
    setStorageStatus('error');
    setSaveFailure({
      title: '最近變更尚未儲存在本機',
      message: `目前資料仍保留在畫面狀態中；請確認瀏覽器允許 IndexedDB 本機儲存後重試。錯誤：${message}`,
      source,
      failedAt: new Date().toISOString(),
    });
  }, []);

  const normalizeLoadedState = useCallback((persistedState) => (
    normalizeSeatingState(persistedState ?? buildInitialState())
  ), []);

  const applyPersistedEventResult = useCallback((result = {}) => {
    const nextState = normalizeLoadedState(result.appState);
    const nextEvents = Array.isArray(result.events)
      ? result.events
      : result.event
        ? [result.event]
        : [];

    stateRef.current = nextState;
    setStateRaw(nextState);
    setCurrentEvent(result.event ?? nextEvents[0] ?? null);
    setEvents(nextEvents);
    setStorageStatus('saved');
    setSaveFailure(null);

    return {
      ...result,
      events: nextEvents,
      event: result.event ?? nextEvents[0] ?? null,
      appState: nextState,
    };
  }, [normalizeLoadedState]);

  useEffect(() => {
    let active = true;

    async function loadPersistedState() {
      try {
        const persistedResult = adapter.loadCurrentEvent
          ? await adapter.loadCurrentEvent()
          : { appState: await adapter.loadState(), events: [], event: null };
        if (!active) return;

        applyPersistedEventResult(persistedResult);
      } catch (error) {
        if (!active) return;
        recordLocalSaveFailure(error, 'load');
        console.error('[useSeatingState] Local load failed:', error);
      } finally {
        if (active) setStorageReady(true);
      }
    }

    void loadPersistedState();

    return () => {
      active = false;
    };
  }, [adapter, applyPersistedEventResult, recordLocalSaveFailure]);

  const commitLocalSave = useCallback(async (next, source) => {
    try {
      setStorageStatus('saving');
      const result = await adapter.saveState(next);

      if (result?.event) setCurrentEvent(result.event);
      if (Array.isArray(result?.events)) setEvents(result.events);

      setStorageStatus('saved');
      setSaveFailure(null);
      return { success: true, ...result };
    } catch (error) {
      recordLocalSaveFailure(error, source);
      console.error(`[useSeatingState] Local ${source} failed:`, error);
      return { success: false, error };
    }
  }, [adapter, recordLocalSaveFailure]);

  const flushToLocal = useCallback(async () => {
    const pending = pendingState.current;

    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }

    pendingState.current = null;

    if (!pending) return { success: true, reason: 'no-pending-state' };
    return commitLocalSave(pending, 'flush');
  }, [commitLocalSave]);

  const scheduleLocalSave = useCallback((next) => {
    pendingState.current = next;
    setStorageStatus('saving');

    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await commitLocalSave(next, 'autosave');
      saveTimer.current = null;
      pendingState.current = null;
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [commitLocalSave]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushToLocal();
    };
    const onUnload = () => { void flushToLocal(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      void flushToLocal();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [flushToLocal]);

  const setState = useCallback((valueOrUpdater) => {
    const prev = stateRef.current;
    const next = typeof valueOrUpdater === 'function' ? valueOrUpdater(prev) : valueOrUpdater;

    if (Object.is(next, prev)) return next;

    stateRef.current = next;
    scheduleLocalSave(next);
    setStateRaw(next);
    return next;
  }, [scheduleLocalSave]);

  const saveNow = useCallback(async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      pendingState.current = null;
    }

    const result = await commitLocalSave(stateRef.current, 'manual');
    if (!result.success) throw result.error;
    return result;
  }, [commitLocalSave]);

  const runEventOperation = useCallback(async (source, operation) => {
    const flushResult = await flushToLocal();
    if (!flushResult.success) throw flushResult.error;

    try {
      setStorageStatus('saving');
      const result = await operation();
      return applyPersistedEventResult(result);
    } catch (error) {
      recordLocalSaveFailure(error, source);
      console.error(`[useSeatingState] Local ${source} failed:`, error);
      throw error;
    }
  }, [applyPersistedEventResult, flushToLocal, recordLocalSaveFailure]);

  const createEvent = useCallback((input = {}) => {
    if (!adapter.createEvent) throw new Error('目前的持久化 adapter 不支援建立活動');
    return runEventOperation('create-event', () => adapter.createEvent({
      ...input,
      appState: input.appState ?? buildInitialState(input),
    }));
  }, [adapter, runEventOperation]);

  const updateEvent = useCallback((eventId = currentEvent?.id, input = {}) => {
    if (!adapter.updateEvent) throw new Error('目前的持久化 adapter 不支援編輯活動');
    if (!eventId) throw new Error('缺少要編輯的活動 ID');
    return runEventOperation('update-event', () => adapter.updateEvent(eventId, input));
  }, [adapter, currentEvent, runEventOperation]);

  const switchEvent = useCallback(async (eventId) => {
    if (!adapter.switchEvent) throw new Error('目前的持久化 adapter 不支援切換活動');
    if (!eventId) throw new Error('缺少活動 ID');

    const flushResult = await flushToLocal();
    if (!flushResult.success) throw flushResult.error;

    if (eventId === currentEvent?.id) {
      return {
        event: currentEvent,
        events,
        appState: stateRef.current,
      };
    }

    return runEventOperation('switch-event', () => adapter.switchEvent(eventId));
  }, [adapter, currentEvent, events, flushToLocal, runEventOperation]);

  const duplicateEvent = useCallback((sourceEventId = currentEvent?.id, input = {}) => {
    if (!adapter.duplicateEvent) throw new Error('目前的持久化 adapter 不支援複製活動');
    if (!sourceEventId) throw new Error('缺少要複製的活動 ID');
    return runEventOperation('duplicate-event', () => adapter.duplicateEvent(sourceEventId, input));
  }, [adapter, currentEvent, runEventOperation]);

  const deleteEvent = useCallback((eventId) => {
    if (!adapter.deleteEvent) throw new Error('目前的持久化 adapter 不支援刪除活動');
    if (!eventId) throw new Error('缺少要刪除的活動 ID');
    return runEventOperation('delete-event', () => adapter.deleteEvent(eventId));
  }, [adapter, runEventOperation]);

  const clearAllLocalData = useCallback(() => {
    if (!adapter.clearAllLocalData) throw new Error('目前的持久化 adapter 不支援清除全部本機資料');
    return runEventOperation('clear-all-local-data', () => adapter.clearAllLocalData());
  }, [adapter, runEventOperation]);

  const retryFailedSave = useCallback(async () => {
    if (!saveFailure) return { success: false, reason: 'no-failure' };
    return commitLocalSave(stateRef.current, 'retry');
  }, [commitLocalSave, saveFailure]);

  const dismissSaveFailure = useCallback(() => {
    setSaveFailure(null);
    setStorageStatus(status => (status === 'error' ? 'saved' : status));
  }, []);

  return {
    state,
    stateRef,
    setState,
    events,
    currentEvent,
    createEvent,
    updateEvent,
    switchEvent,
    duplicateEvent,
    deleteEvent,
    clearAllLocalData,
    storageReady,
    storageStatus,
    saveNow,
    saveFailure,
    retryFailedSave,
    dismissSaveFailure,
  };
}