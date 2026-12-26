import { useCallback, useEffect } from 'react';
import { useExport } from './useExport';
import { LARGE_IMPORT_ROWS } from '../utils/backupReminder';
import { sameSeatingContent } from '../utils/backupState';
import { applyGuestImport } from '../utils/importGuests';
import { normalizePortableSnapshot, parsePortableSnapshot } from '../utils/portableSnapshot';
import { isEncryptedPortableSnapshotFileName } from '../utils/encryptedPortableSnapshot';
import {
  buildImportedEventInput,
  buildRestorePointConfirmConfig,
  buildRestorePointFailedConfirmConfig,
  buildSnapshotImportConfirmConfig,
  decryptSnapshotFileText,
  describeReplaceFailure,
} from '../utils/appConfirmConfigs';

export function useBackupFlow({
  snapshotFileInputRef,
  state,
  currentEvent,
  workspaceSettings,
  requestConfirm,
  toast,
  markBackedUp,
  getBackupBaseline,
  createRestorePoint,
  readRestorePoint,
  verifyStored,
  replaceContent,
  getEditBlockReason,
  createEvent,
  reloadWorkspaceSettings,
  clearHistory,
  setActiveTab,
  retryFailedSave,
  dismissSaveFailure,
  loadLatestVersion,
  saveAsNewActivity,
  onOnboardingBackupComplete,
}) {
  // Best-effort request for persistent storage so browser eviction is less likely.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
    void navigator.storage.persist().catch(() => {});
  }, []);

  const handlePortableSnapshotExported = useCallback((exportedAt, activityId, baseline) => {
    void markBackedUp(activityId, exportedAt || new Date().toISOString(), baseline).then(recorded => {
      if (!recorded.success) toast.warn('備份檔已下載，但無法在瀏覽器記錄備份時間，提醒會繼續顯示。');
    });
    onOnboardingBackupComplete?.();
  }, [markBackedUp, onOnboardingBackupComplete, toast]);

  const exportHandlers = useExport(state, {
    requestConfirm,
    toast,
    workspaceSettings,
    currentEvent,
    onPortableSnapshotExported: handlePortableSnapshotExported,
    takeBackupBaseline: getBackupBaseline,
  });

  // Keeps a restore point before content gets replaced. When that fails, the user
  // decides whether to go on without one.
  const keepRestorePoint = useCallback(async (reason) => {
    const result = await createRestorePoint(reason);
    if (result.success) return { proceed: true, kept: !result.skipped };
    if (result.reason === 'blocked') {
      toast.error(getEditBlockReason() ?? '目前無法編輯，請稍後再試');
      return { proceed: false, kept: false };
    }
    const confirmed = await requestConfirm(buildRestorePointFailedConfirmConfig(reason, result.error));
    return { proceed: Boolean(confirmed), kept: false };
  }, [createRestorePoint, getEditBlockReason, requestConfirm, toast]);

  const handleRestorePoint = useCallback(async () => {
    try {
      const record = await readRestorePoint();
      if (!record) {
        toast.error('找不到可以還原的資料');
        return;
      }
      const confirmed = await requestConfirm(buildRestorePointConfirmConfig(currentEvent, record));
      if (!confirmed) return;

      const blockedReason = getEditBlockReason();
      if (blockedReason) {
        toast.error(blockedReason);
        return;
      }
      await replaceContent({ appState: record.appState, eventBundle: record.eventBundle });
      if (record.eventBundle) {
        reloadWorkspaceSettings();
        // Undo covers seating only, so it would bring back half of what was here.
        clearHistory();
        toast.success('已還原資料與這個活動的設定');
      } else {
        toast.success('已還原資料；如需回到還原前，可在座位圖按撤銷');
      }
    } catch (error) {
      toast.error(describeReplaceFailure('還原', error));
    }
  }, [
    clearHistory,
    currentEvent,
    getEditBlockReason,
    readRestorePoint,
    reloadWorkspaceSettings,
    replaceContent,
    requestConfirm,
    toast,
  ]);

  // An import only goes ahead while it can be saved. A large one also gets a restore
  // point first, unless it would change nothing.
  const beforeGuestImport = useCallback(async (guests, options) => {
    await verifyStored();
    const blockedReason = getEditBlockReason();
    if (blockedReason) {
      toast.error(`這次匯入沒有執行。${blockedReason}，再重新匯入。`);
      return false;
    }
    if ((options.sourceRowCount ?? guests.length) < LARGE_IMPORT_ROWS) return true;
    const { nextState } = applyGuestImport(state, guests, { sourceType: options.sourceType ?? 'google-sheets' });
    if (sameSeatingContent(state, nextState)) return true;
    const { proceed, kept } = await keepRestorePoint('large-import');
    if (kept) toast.info('已保留匯入前的資料，可在總覽的「資料安全」還原');
    return proceed;
  }, [getEditBlockReason, keepRestorePoint, state, toast, verifyStored]);

  const handleOpenSnapshotImport = useCallback(() => {
    snapshotFileInputRef.current?.click();
  }, [snapshotFileInputRef]);

  const handleSnapshotFileChange = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const isEncryptedImport = isEncryptedPortableSnapshotFileName(file.name);

    try {
      const fileText = await file.text();
      const parsed = isEncryptedImport
        ? await decryptSnapshotFileText(fileText)
        : parsePortableSnapshot(fileText);
      const portableSnapshot = normalizePortableSnapshot(parsed);
      const importChoice = await requestConfirm(buildSnapshotImportConfirmConfig(portableSnapshot, currentEvent));
      if (!importChoice) return;

      if (importChoice === 'secondary') {
        const blockedReason = getEditBlockReason();
        if (blockedReason) {
          toast.error(blockedReason);
          return;
        }
        const restorePoint = await keepRestorePoint('overwrite-import');
        if (!restorePoint.proceed) return;
        try {
          await replaceContent({
            appState: portableSnapshot.appState,
            eventBundle: {
              // A backup without settings leaves this activity's own in place.
              workspaceSettings: portableSnapshot.includesWorkspaceSettings
                ? portableSnapshot.workspaceSettings
                : null,
              floorDesignOverrides: {
                label: portableSnapshot.localStorage.floorDesignLabelOverrides,
                venue: portableSnapshot.localStorage.floorDesignVenueOverrides,
                table: portableSnapshot.localStorage.floorDesignTableOverrides,
              },
            },
          });
        } catch (error) {
          console.error('[App] Overwriting the activity failed:', error);
          toast.error(describeReplaceFailure('覆蓋', error));
          return;
        }
        reloadWorkspaceSettings();
        clearHistory();
        setActiveTab('overview');
        toast.success(isEncryptedImport ? '已解密並覆蓋目前活動' : '已覆蓋目前活動，排座資料與工作設定已還原');
        return;
      }

      const result = await createEvent(buildImportedEventInput(portableSnapshot));
      clearHistory();
      setActiveTab('overview');
      toast.success(isEncryptedImport
        ? '已解密並建立新活動「' + (result.event?.name ?? '匯入活動') + '」'
        : `已建立新活動「${result.event?.name ?? '匯入活動'}」`);
    } catch (error) {
      console.error('[App] Portable snapshot import failed:', error);
      toast.error(error.message ?? (isEncryptedImport ? '加密完整快照匯入失敗' : '完整備份匯入失敗'));
    }
  }, [
    clearHistory,
    createEvent,
    currentEvent,
    getEditBlockReason,
    keepRestorePoint,
    reloadWorkspaceSettings,
    replaceContent,
    requestConfirm,
    setActiveTab,
    toast,
  ]);

  const handleRetrySaveFailure = useCallback(async () => {
    const result = await retryFailedSave();

    if (result.reloaded) {
      if (result.success) {
        clearHistory();
        toast.success('已重新讀取本機資料');
      } else {
        toast.error(`重新讀取失敗：${result.error?.message ?? '未知錯誤'}`);
      }
    } else if (result.success) {
      dismissSaveFailure();
      toast.success('已重新儲存到此瀏覽器');
    } else if (result.error) {
      toast.error(`重試本機儲存失敗：${result.error.message ?? '未知錯誤'}`);
    }

    return result;
  }, [clearHistory, dismissSaveFailure, retryFailedSave, toast]);

  const handleLoadLatestVersion = useCallback(async () => {
    const result = await loadLatestVersion();

    if (result.success) {
      // Undo must not bring back the version that was just discarded.
      clearHistory();
      toast.success('已載入最新版');
    } else if (result.error) {
      toast.error(`載入最新版失敗：${result.error.message ?? '未知錯誤'}`);
    }
  }, [clearHistory, loadLatestVersion, toast]);

  const handleSaveAsNewActivity = useCallback(async () => {
    const result = await saveAsNewActivity({ workspaceSettings });

    if (result.success) {
      toast.success(`已另存為新活動「${result.event.name}」`);
    } else if (result.error) {
      toast.error(`另存為新活動失敗：${result.error.message ?? '未知錯誤'}`);
    }
  }, [saveAsNewActivity, toast, workspaceSettings]);

  return {
    ...exportHandlers,
    keepRestorePoint,
    handleRestorePoint,
    beforeGuestImport,
    handleOpenSnapshotImport,
    handleSnapshotFileChange,
    handleRetrySaveFailure,
    handleLoadLatestVersion,
    handleSaveAsNewActivity,
  };
}
