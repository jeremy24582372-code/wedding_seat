import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { saveStateToFirebase, useFirebaseListener } from './useFirebase';
import { normalizeSeatingStateFromFirebase } from '../utils/seatingIntegrity';
import { AUTOSAVE_DEBOUNCE_MS, buildInitialState } from '../utils/seatingStateCore';

export function usePersistedSeatingStore() {
  const [state, setStateRaw] = useState(buildInitialState);
  const [saveFailure, setSaveFailure] = useState(null);
  const stateRef = useRef(state);
  const saveTimer = useRef(null);
  const pendingState = useRef(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const recordFirebaseSaveFailure = useCallback((error, source) => {
    const message = error?.message ?? '未知錯誤';
    setSaveFailure({
      title: '最近變更尚未儲存到 Firebase',
      message: `目前資料仍保留在此瀏覽器；請確認網路或 Firebase 連線後重試。錯誤：${message}`,
      source,
      failedAt: new Date().toISOString(),
    });
  }, []);

  const commitFirebaseSave = useCallback(async (next, source) => {
    try {
      await saveStateToFirebase(next);
      setSaveFailure(null);
      return { success: true };
    } catch (error) {
      recordFirebaseSaveFailure(error, source);
      console.error(`[useSeatingState] Firebase ${source} failed:`, error);
      return { success: false, error };
    }
  }, [recordFirebaseSaveFailure]);

  const flushToFirebase = useCallback(() => {
    if (saveTimer.current && pendingState.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      void commitFirebaseSave(pendingState.current, 'flush');
      pendingState.current = null;
    }
  }, [commitFirebaseSave]);

  const scheduleFirebaseSave = useCallback((next) => {
    pendingState.current = next;

    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await commitFirebaseSave(next, 'autosave');
      saveTimer.current = null;
      pendingState.current = null;
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [commitFirebaseSave]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushToFirebase(); };
    const onUnload = () => flushToFirebase();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      flushToFirebase();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [flushToFirebase]);

  const setState = useCallback((valueOrUpdater) => {
    const prev = stateRef.current;
    const next = typeof valueOrUpdater === 'function' ? valueOrUpdater(prev) : valueOrUpdater;

    if (Object.is(next, prev)) return next;

    stateRef.current = next;
    scheduleFirebaseSave(next);
    setStateRaw(next);
    return next;
  }, [scheduleFirebaseSave]);

  const [fbReady, setFbReady] = useState(() => !db);

  useFirebaseListener((fbData) => {
    if (!fbData) {
      setFbReady(true);
      return;
    }

    const localLastSaved = stateRef.current.lastSaved;
    const remoteLastSaved = fbData.lastSaved ?? null;
    if (
      localLastSaved &&
      remoteLastSaved &&
      new Date(remoteLastSaved) < new Date(localLastSaved)
    ) {
      setFbReady(true);
      return;
    }

    const nextState = normalizeSeatingStateFromFirebase(fbData);

    stateRef.current = nextState;
    setStateRaw(nextState);
    setFbReady(true);
  });

  /** Immediately save current state to Firebase, bypassing debounce. */
  const saveNow = useCallback(async () => {
    // Flush any pending debounced save first
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      pendingState.current = null;
    }
    try {
      await saveStateToFirebase(stateRef.current);
      setSaveFailure(null);
    } catch (error) {
      recordFirebaseSaveFailure(error, 'manual');
      throw error;
    }
  }, [recordFirebaseSaveFailure]);

  const retryFailedSave = useCallback(async () => {
    if (!saveFailure) return { success: false, reason: 'no-failure' };
    const result = await commitFirebaseSave(stateRef.current, 'retry');
    return result;
  }, [commitFirebaseSave, saveFailure]);

  const dismissSaveFailure = useCallback(() => {
    setSaveFailure(null);
  }, []);

  return {
    state,
    stateRef,
    setState,
    fbReady,
    saveNow,
    saveFailure,
    retryFailedSave,
    dismissSaveFailure,
  };
}
