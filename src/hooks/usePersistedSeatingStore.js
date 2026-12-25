import { useEffect, useState } from 'react';
import { localFirstPersistenceAdapter } from '../utils/indexedDbPersistence';
import { createLocalSaveCoordinator } from '../utils/localSaveCoordinator';

/**
 * React binding for the local save coordinator, which owns loading, the save queue
 * and multi-tab conflicts.
 */
export function usePersistedSeatingStore({ adapter = localFirstPersistenceAdapter } = {}) {
  const [coordinator] = useState(() => createLocalSaveCoordinator({ adapter }));
  const [snapshot, setSnapshot] = useState(coordinator.getSnapshot);

  useEffect(() => {
    const unsubscribe = coordinator.subscribe(setSnapshot);
    coordinator.start();

    const onHide = () => {
      if (document.visibilityState === 'hidden') coordinator.suspend({ closing: false });
    };
    const onLeave = () => coordinator.suspend({ closing: true });
    const onBeforeUnload = event => {
      if (onLeave()) return;
      // Ask before leaving. The page is paused while asking; if the user stays, the flush finishes.
      event.preventDefault();
      event.returnValue = ''; // browsers that predate preventDefault()
    };
    const onShow = event => {
      if (event.persisted) coordinator.resume();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pageshow', onShow);

    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pageshow', onShow);
      unsubscribe();
      coordinator.stop();
    };
  }, [coordinator]);

  return {
    state: snapshot.state,
    stateRef: coordinator.stateRef,
    setState: coordinator.setState,
    events: snapshot.events,
    currentEvent: snapshot.currentEvent,
    createEvent: coordinator.createEvent,
    updateEvent: coordinator.updateEvent,
    switchEvent: coordinator.switchEvent,
    duplicateEvent: coordinator.duplicateEvent,
    deleteEvent: coordinator.deleteEvent,
    clearAllLocalData: coordinator.clearAllLocalData,
    storageReady: snapshot.storageReady,
    storageStatus: snapshot.storageStatus,
    saveNow: coordinator.saveNow,
    backup: snapshot.backup,
    markBackedUp: coordinator.markBackedUp,
    getBackupBaseline: coordinator.getBackupBaseline,
    createRestorePoint: coordinator.createRestorePoint,
    readRestorePoint: coordinator.readRestorePoint,
    verifyStored: coordinator.verifyStored,
    replaceContent: coordinator.replaceContent,
    saveFailure: snapshot.saveFailure,
    retryFailedSave: coordinator.retry,
    dismissSaveFailure: coordinator.dismissFailure,
    loadFailed: snapshot.loadFailed,
    conflict: snapshot.conflict,
    hasUnsavedChanges: snapshot.hasUnsavedChanges,
    loadLatestVersion: coordinator.loadLatestVersion,
    saveAsNewActivity: coordinator.saveAsNewActivity,
    getEditBlockReason: coordinator.getEditBlockReason,
  };
}
