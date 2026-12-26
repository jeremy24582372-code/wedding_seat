import { useCallback } from 'react';
import { createEventStorage } from '../utils/eventSettings';
import { DEFAULT_WORKSPACE_SETTINGS } from '../utils/workspaceSettings';
import {
  buildBuiltInExampleEventInput,
  buildBuiltInExampleWorkspaceSettings,
  installBuiltInExampleLocalStorage,
} from '../utils/builtInExampleActivity';
import {
  buildClearAllLocalDataConfirmConfig,
  buildClearCurrentEventConfirmConfig,
  buildEventDeleteConfirmConfig,
  buildTableDeleteConfirmConfig,
  buildTemplateEventInput,
  buildUseExampleConfirmConfig,
  buildVenueDeleteConfirmConfig,
} from '../utils/appConfirmConfigs';

export function useEventActions({
  state,
  events,
  currentEvent,
  latestRef,
  loadFailed,
  tablesLocked,
  workspaceSettings,
  onboardingActiveRef,
  createEvent,
  updateEvent,
  switchEvent,
  duplicateEvent,
  deleteEvent,
  clearAllLocalData,
  resetAll,
  addGuest,
  removeTable,
  removeVenueElement,
  getEditBlockReason,
  keepRestorePoint,
  clearHistory,
  setActiveTab,
  requestConfirm,
  toast,
}) {
  const handleCreateEvent = useCallback(async (eventInput) => {
    try {
      // The tour asks for the names before this activity exists, so they come along.
      const result = await createEvent(onboardingActiveRef.current
        ? {
          ...eventInput,
          workspaceBundle: {
            workspaceSettings: { ...DEFAULT_WORKSPACE_SETTINGS, coupleNames: workspaceSettings.coupleNames },
          },
        }
        : eventInput);
      clearHistory();
      setActiveTab('overview');
      toast.success(`已建立活動「${result.event?.name ?? eventInput.name ?? '新活動'}」`);
      return result;
    } catch (error) {
      toast.error(`建立活動失敗：${error.message ?? '未知錯誤'}`);
      throw error;
    }
  }, [clearHistory, createEvent, onboardingActiveRef, setActiveTab, toast, workspaceSettings.coupleNames]);

  const handleCreateTemplateEvent = useCallback(async (templateId) => {
    const templateInput = buildTemplateEventInput(templateId);
    return handleCreateEvent(templateInput);
  }, [handleCreateEvent]);

  const handleUseExample = useCallback(async (options = {}) => {
    const { skipConfirm = false, preserveCoupleNames = false } = options;
    if (!skipConfirm) {
      const confirmed = await requestConfirm(buildUseExampleConfirmConfig());
      if (!confirmed) return null;
    }

    try {
      const eventInput = buildBuiltInExampleEventInput();
      const exampleWorkspaceSettings = buildBuiltInExampleWorkspaceSettings();
      const nextWorkspaceSettings = preserveCoupleNames
        ? {
            ...exampleWorkspaceSettings,
            coupleNames: { ...workspaceSettings.coupleNames },
          }
        : exampleWorkspaceSettings;
      const result = await createEvent({
        ...eventInput,
        workspaceBundle: { workspaceSettings: nextWorkspaceSettings },
      });

      installBuiltInExampleLocalStorage({
        appState: eventInput.appState,
        workspaceSettings: nextWorkspaceSettings,
        overrideStorage: createEventStorage(result.event.id),
      });
      clearHistory();
      setActiveTab('seating');
      toast.success(`已建立「${result.event?.name ?? eventInput.name}」`);
      return result;
    } catch (error) {
      console.error('[App] Built-in example load failed:', error);
      toast.error(error.message ?? '建立匯入範例失敗');
      return null;
    }
  }, [clearHistory, createEvent, requestConfirm, setActiveTab, toast, workspaceSettings.coupleNames]);

  const handleUpdateEvent = useCallback(async (eventId, eventInput) => {
    try {
      const result = await updateEvent(eventId, eventInput);
      toast.success(`已更新活動「${result.event?.name ?? eventInput.name ?? '目前活動'}」`);
      return result;
    } catch (error) {
      toast.error(`編輯活動失敗：${error.message ?? '未知錯誤'}`);
      throw error;
    }
  }, [toast, updateEvent]);

  const handleSwitchEvent = useCallback(async (eventId) => {
    try {
      const result = await switchEvent(eventId);
      clearHistory();
      setActiveTab('overview');
      toast.success(`已切換到「${result.event?.name ?? '活動'}」`);
      return result;
    } catch (error) {
      toast.error(`切換活動失敗：${error.message ?? '未知錯誤'}`);
      throw error;
    }
  }, [clearHistory, setActiveTab, switchEvent, toast]);

  const handleDuplicateEvent = useCallback(async (sourceEventId, eventInput = {}) => {
    try {
      const result = await duplicateEvent(sourceEventId, eventInput);
      clearHistory();
      setActiveTab('overview');
      toast.success(`已複製為「${result.event?.name ?? '活動複本'}」`);
      return result;
    } catch (error) {
      toast.error(`複製活動失敗：${error.message ?? '未知錯誤'}`);
      throw error;
    }
  }, [clearHistory, duplicateEvent, setActiveTab, toast]);

  const handleClearCurrentEvent = useCallback(async () => {
    const confirmed = await requestConfirm(buildClearCurrentEventConfirmConfig(currentEvent, state));
    if (!confirmed) return;

    const blockedReason = getEditBlockReason();
    if (blockedReason) {
      toast.error(blockedReason);
      return;
    }

    const restorePoint = await keepRestorePoint('clear');
    if (!restorePoint.proceed) return;

    resetAll();
    clearHistory();
    setActiveTab('overview');
    toast.success(restorePoint.kept
      ? '已清除目前活動資料，可在總覽的「資料安全」還原'
      : '已清除目前活動資料');
  }, [clearHistory, currentEvent, getEditBlockReason, keepRestorePoint, requestConfirm, resetAll, setActiveTab, state, toast]);

  const handleDeleteEvent = useCallback(async (eventId) => {
    const targetEvent = events.find(event => event.id === eventId) ?? currentEvent;
    const confirmed = await requestConfirm(buildEventDeleteConfirmConfig(targetEvent, events.length));
    if (!confirmed) return null;

    try {
      const result = await deleteEvent(eventId);
      clearHistory();
      setActiveTab('overview');
      toast.success(
        events.length <= 1
          ? '已刪除活動，並建立新的空白活動'
          : `已刪除活動「${targetEvent?.name ?? '未命名活動'}」`
      );
      return result;
    } catch (error) {
      toast.error(`刪除活動失敗：${error.message ?? '未知錯誤'}`);
      throw error;
    }
  }, [clearHistory, currentEvent, deleteEvent, events, requestConfirm, setActiveTab, toast]);

  const handleClearAllLocalData = useCallback(async () => {
    const confirmed = await requestConfirm(buildClearAllLocalDataConfirmConfig(events, loadFailed));
    if (!confirmed) return;

    try {
      await clearAllLocalData();
      clearHistory();
      setActiveTab('overview');
      toast.success('已清除所有本機資料並建立新的空白活動');
    } catch (error) {
      console.error('[App] Clear all local data failed:', error);
      toast.error(error.message ?? '清除所有本機資料失敗');
    }
  }, [clearAllLocalData, clearHistory, events, loadFailed, requestConfirm, setActiveTab, toast]);

  const handleRemoveTableRequest = useCallback(async (tableId) => {
    if (tablesLocked) return;

    const targetTable = latestRef.current.state.tables.find(table => table.id === tableId);
    if (!targetTable) return;

    const confirmed = await requestConfirm(buildTableDeleteConfirmConfig(targetTable));
    if (!confirmed) return;

    removeTable(tableId);
  }, [latestRef, removeTable, requestConfirm, tablesLocked]);

  const handleRemoveVenueElementRequest = useCallback(async (elementId) => {
    const targetElement = (latestRef.current.state.venueElements ?? []).find(element => element.id === elementId);
    if (!targetElement) return;

    const confirmed = await requestConfirm(buildVenueDeleteConfirmConfig(targetElement));
    if (!confirmed) return;
    removeVenueElement(elementId);
  }, [latestRef, removeVenueElement, requestConfirm]);

  const handleDuplicateGuest = useCallback((guest) => {
    if (!guest) return;
    addGuest({
      name: `${guest.name ?? '賓客'} 複本`,
      category: guest.category,
      diet: guest.diet,
    });
    toast.success('已複製賓客到未分配清單');
  }, [addGuest, toast]);

  return {
    handleCreateEvent,
    handleCreateTemplateEvent,
    handleUseExample,
    handleUpdateEvent,
    handleSwitchEvent,
    handleDuplicateEvent,
    handleClearCurrentEvent,
    handleDeleteEvent,
    handleClearAllLocalData,
    handleRemoveTableRequest,
    handleRemoveVenueElementRequest,
    handleDuplicateGuest,
  };
}
