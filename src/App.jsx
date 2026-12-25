import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
} from '@dnd-kit/core';

import './App.css';
import AppShell from './components/AppShell';
import EventManager from './components/EventManager';
import DashboardHome from './components/DashboardHome';
import GuestDashboard from './components/GuestDashboard';
import GroupManager from './components/GroupManager';
import Toolbar from './components/Toolbar';
import { useMediaQuery } from './hooks/useMediaQuery';
import UnassignedPool from './components/UnassignedPool';
import FloorPlan from './components/FloorPlan';
import DragGuestToken from './components/DragGuestToken';
import AddGuestModal from './components/AddGuestModal';
import AutoSeatRulesModal from './components/AutoSeatRulesModal';
import LazyStatus from './components/LazyStatus';
import { floorExportModule, onboardingModule, useLazyModule, xlsxModule } from './utils/lazyModule';
// The styles stay in the first stylesheet so that their cascade order does not change.
import './components/FloorDesignExportModal.css';
import ImportGuestsModal from './components/ImportGuestsModal';
import SeatMenu from './components/SeatMenu';
import SeatMoveDialog from './components/SeatMoveDialog';
import { createDndAnnouncements, dndScreenReaderInstructions } from './utils/dndAnnouncements';
import { findGuestSeat } from './utils/dndDrop';
import ToastContainer from './components/Toast';
import ConfirmDialog from './components/ConfirmDialog';
import './components/OnboardingOverlay.css';
import CanvasSettingsModal from './components/CanvasSettingsModal';
import MobileWorkspace, { MobileSheetHeader } from './components/MobileWorkspace';
import ExportOptionsDialog from './components/ExportOptionsDialog';
import ImportOptionsDialog from './components/ImportOptionsDialog';
import { useMobileWorkspaceMode } from './hooks/useMobileWorkspaceMode';
import MobileObjectInspector from './components/MobileObjectInspector';

import { useSeatingState } from './hooks/useSeatingState';
import { useGoogleSheets } from './hooks/useGoogleSheets';
import { useExport } from './hooks/useExport';
import { useToast } from './hooks/useToast';
import { useAutoSeatFlow } from './hooks/useAutoSeatFlow';
import { useGuestDragAndDrop } from './hooks/useGuestDragAndDrop';
import { useGuestImportFlow } from './hooks/useGuestImportFlow';
import { hasMeaningfulActivityData, LARGE_IMPORT_ROWS } from './utils/backupReminder';
import { sameSeatingContent } from './utils/backupState';
import { getHistoryShortcut, isHistoryShortcutBlocked } from './utils/historyShortcut';
import { applyGuestImport } from './utils/importGuests';
import { useLockedSeatMoves } from './hooks/useLockedSeatMoves';
import { useConfirmDialog } from './hooks/useConfirmDialog';
import { useWorkspaceSettings } from './hooks/useWorkspaceSettings';
import { useUndoRedo } from './hooks/useUndoRedo';
import {
  normalizePortableSnapshot,
  parsePortableSnapshot,
} from './utils/portableSnapshot';
import { guestCollisionDetection } from './utils/guestCollisionDetection';
import { createEventStorage } from './utils/eventSettings';
import { isWeddingEvent } from './utils/venueReports';
import { DEFAULT_WORKSPACE_SETTINGS } from './utils/workspaceSettings';
import { decryptPortableSnapshot, isEncryptedPortableSnapshotFileName } from './utils/encryptedPortableSnapshot';
import {
  buildBuiltInExampleEventInput,
  buildBuiltInExampleWorkspaceSettings,
  getBuiltInExampleMetrics,
  installBuiltInExampleLocalStorage,
} from './utils/builtInExampleActivity';
import {
  claimOnboardingIntent,
  createOnboardingIntent,
  createOnboardingResult,
  ONBOARDING_STORAGE_KEY,
} from './utils/onboardingCoordinator';

export default function App() {
  const {
    state,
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
    stats,
    getGuestById,
    addGuest,
    updateGuest,
    removeGuest,
    moveGuest,
    reorderUnassignedGuest,
    batchMoveGuests,
    swapGuestsBetweenSeats,
    addTable,
    removeTable,
    renameTable,
    updateTableSettings,
    importGuests,
    applyAutoSeatPlan,
    createGuestGroup,
    updateGuestGroup,
    addGuestToGroup,
    removeGuestFromGroup,
    removeGuestGroup,
    toggleGuestLock,
    toggleGroupLock,
    updateTablePosition,
    createVenueElement,
    updateVenueElement,
    duplicateVenueElement,
    removeVenueElement,
    reorderCanvasLayer,
    reorderCanvasLayerToIndex,
    restoreState,
    resetAll,
    saveFailure,
    retryFailedSave,
    dismissSaveFailure,
    loadFailed,
    conflict,
    hasUnsavedChanges,
    loadLatestVersion,
    saveAsNewActivity,
    getEditBlockReason,
    backup,
    markBackedUp,
    getBackupBaseline,
    createRestorePoint,
    readRestorePoint,
    verifyStored,
    replaceContent,
  } = useSeatingState();

  // ── Undo / Redo ───────────────────────────────────────────────
  const { capture, clearHistory, undo, redo, canUndo, canRedo, importSummary, recordImportSummary } = useUndoRedo();
  const {
    workspaceSettings,
    reloadWorkspaceSettings,
    updateFloorPlanSettings,
    updateFloorDesignExportSettings,
    updateCoupleNames,
  } = useWorkspaceSettings(currentEvent, { readOnly: Boolean(conflict) });
  const eventStorage = useMemo(() => createEventStorage(currentEvent?.id), [currentEvent?.id]);

  // Capture state snapshot after each mutation (debounced via state change)
  useEffect(() => {
    if (storageReady && !loadFailed) {
      capture(state, { floorPlanSettings: workspaceSettings.floorPlan });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.guests,
    state.tables,
    state.unassignedGuestIds,
    state.tablePositions,
    state.partyRows,
    state.guestGroups,
    state.seatingRules,
    state.lockedAssignments,
    state.venueElements,
    state.canvasLayerOrder,
    workspaceSettings.floorPlan,
    capture,
    storageReady,
    loadFailed,
  ]);

  const { fetchGuests, loading: importLoading } = useGoogleSheets();
  const { toasts, toast, removeDismissed, hold: holdToast, release: releaseToast } = useToast();
  const eventManagerRef = useRef(null);
  const toolbarRef = useRef(null);
  const floorExportRef = useRef(null);
  const onboardingTriggerRef = useRef(null);
  const onboardingPendingBackupRef = useRef(null);
  const onboardingCurrentStepRef = useRef(null);
  const onboardingCommandIdRef = useRef(0);
  const onboardingHandledCommandIdsRef = useRef(new Set());
  const onboardingTerminalResultIdsRef = useRef(new Set());
  const [onboardingRunId, setOnboardingRunId] = useState(0);
  const onboardingRunIdRef = useRef(0);
  const [onboardingStepId, setOnboardingStepId] = useState(null);
  const [onboardingResult, setOnboardingResult] = useState(null);
  const [onboardingActive, setOnboardingActive] = useState(() => {
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== 'true';
    } catch {
      return false;
    }
  });
  const onboardingActiveRef = useRef(onboardingActive);

  const reportOnboardingResult = useCallback((result) => {
    if (
      !result
      || !onboardingActiveRef.current
      || result.runId !== onboardingRunIdRef.current
    ) {
      return false;
    }

    queueMicrotask(() => {
      if (
        !onboardingActiveRef.current
        || result.runId !== onboardingRunIdRef.current
      ) {
        return;
      }
      const resultId = `${result.runId}:${result.commandId}`;
      if (result.status !== 'ready') {
        if (onboardingTerminalResultIdsRef.current.has(resultId)) return;
        onboardingTerminalResultIdsRef.current.add(resultId);
      }
      setOnboardingResult(result);
    });
    return true;
  }, []);

  const handlePortableSnapshotExported = useCallback((exportedAt, activityId, baseline) => {
    void markBackedUp(activityId, exportedAt || new Date().toISOString(), baseline).then(recorded => {
      if (!recorded.success) toast.warn('備份檔已下載，但無法在瀏覽器記錄備份時間，提醒會繼續顯示。');
    });

    const pendingIntent = onboardingPendingBackupRef.current;
    if (pendingIntent) {
      onboardingPendingBackupRef.current = null;
      reportOnboardingResult(createOnboardingResult(pendingIntent, 'success'));
    }
  }, [markBackedUp, reportOnboardingResult, toast]);

  const restoreHistorySnapshot = useCallback((snapshot) => {
    if (!snapshot?.appState) return false;

    restoreState({
      ...state,
      // A snapshot from before a large import has no mark, so the current one must go.
      largeImport: undefined,
      ...snapshot.appState,
    });

    if (snapshot.floorPlanSettings) {
      // Only the canvas size is in history; the current view settings stay.
      updateFloorPlanSettings(current => ({ ...current, ...snapshot.floorPlanSettings }));
    }

    return true;
  }, [restoreState, state, updateFloorPlanSettings]);

  const handleUndo = useCallback(() => {
    const snapshot = undo();
    if (restoreHistorySnapshot(snapshot)) {
      toast.success('已撤銷');
    }
  }, [restoreHistorySnapshot, toast, undo]);

  const handleRedo = useCallback(() => {
    const snapshot = redo();
    if (restoreHistorySnapshot(snapshot)) {
      toast.success('已重做');
    }
  }, [redo, restoreHistorySnapshot, toast]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y
  useEffect(() => {
    const handler = (e) => {
      const action = getHistoryShortcut(e);
      if (!action || isHistoryShortcutBlocked(e)) return;
      e.preventDefault();
      if (action === 'redo') handleRedo();
      else handleUndo();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleUndo, handleRedo]);
  const { requestConfirm, confirmConfig, resolveConfirm } = useConfirmDialog();
  const {
    exportJSON,
    exportPortableSnapshot,
    exportCSV,
    exportPDF,
    exportReceptionList,
    exportCateringList,
  } = useExport(state, {
    requestConfirm,
    toast,
    workspaceSettings,
    currentEvent,
    onPortableSnapshotExported: handlePortableSnapshotExported,
    takeBackupBaseline: getBackupBaseline,
  });

  // Modal state
  const snapshotFileInputRef = useRef(null);
  const [showAddGuest, setShowAddGuest] = useState(false);
  const [showImportGuests, setShowImportGuests] = useState(false);
  const [editingGuest, setEditingGuest] = useState(null); // Guest object being edited
  const [activeTab, setActiveTab] = useState('overview');
  const [mobilePanel, setMobilePanel] = useState('canvas');
  const [mobileSelection, setMobileSelection] = useState({ tableIds: [], venueElementIds: [] });
  const [mobileImportDialogOpen, setMobileImportDialogOpen] = useState(false);
  const [mobileExportDialogOpen, setMobileExportDialogOpen] = useState(false);
  const closeMobileWorkspace = useCallback(() => {
    setMobilePanel('canvas');
    setMobileImportDialogOpen(false);
    setMobileExportDialogOpen(false);
  }, []);
  const openMobileImportDialog = useCallback(() => {
    setMobileExportDialogOpen(false);
    setMobileImportDialogOpen(true);
  }, []);
  const openMobileExportDialog = useCallback(() => {
    setMobileImportDialogOpen(false);
    setMobileExportDialogOpen(true);
  }, []);
  const isMobileWorkspace = useMobileWorkspaceMode({ onExitMobile: closeMobileWorkspace });
  const isCompactToolbar = useMediaQuery('(760px < width <= 1180px)');
  const preloadExportTools = useCallback(() => {
    xlsxModule.preload();
    floorExportModule.preload();
  }, []);
  const [floorExportMode, setFloorExportMode] = useState(null);
  const floorExport = useLazyModule(floorExportModule, Boolean(floorExportMode));
  const onboarding = useLazyModule(onboardingModule, onboardingActive);
  const FloorDesignExportModal = floorExport.module?.default;
  const OnboardingOverlay = onboarding.module?.default;
  // The tour goes on to the floor export; the phone's export chooser offers it too.
  useEffect(() => {
    if (onboardingActive) floorExportModule.preload();
  }, [onboardingActive]);
  useEffect(() => {
    if (mobileExportDialogOpen) preloadExportTools();
  }, [mobileExportDialogOpen, preloadExportTools]);
  const [showCanvasSettings, setShowCanvasSettings] = useState(false);
  const [tableLockVersion, setTableLockVersion] = useState(0);
  const [poolCollapsed, setPoolCollapsed] = useState(false);
  const previousTablesLockedRef = useRef(workspaceSettings.floorPlan.tablesLocked);
  const tablesLocked = workspaceSettings.floorPlan.tablesLocked;

  // Search results and conflict links point at a seat, a table or an unassigned guest.
  const [locateRequest, setLocateRequest] = useState(null);
  const locateNonceRef = useRef(0);
  const handleLocate = useCallback(({ guestId = null, tableId = null }) => {
    const seatedAt = guestId ? state.tables.find(table => table.guestIds.includes(guestId)) : null;
    closeMobileWorkspace();
    setActiveTab('seating');
    if (guestId && !seatedAt) {
      setPoolCollapsed(false);
      setMobilePanel('guests');
    }
    locateNonceRef.current += 1;
    setLocateRequest({ guestId, tableId: seatedAt?.id ?? tableId, nonce: locateNonceRef.current });
  }, [closeMobileWorkspace, state.tables]);

  useEffect(() => {
    if (!locateRequest) return undefined;
    const timer = setTimeout(() => setLocateRequest(null), 5000);
    return () => clearTimeout(timer);
  }, [locateRequest]);

  // Keyboard menu and move dialog for one seated guest.
  const [seatMenu, setSeatMenu] = useState(null);
  const [movingGuestId, setMovingGuestId] = useState(null);
  const openSeatMenu = useCallback((guestId, seatElement) => {
    setSeatMenu({ guestId, seatElement, anchor: seatElement.getBoundingClientRect() });
  }, []);
  const closeSeatMenu = useCallback(({ restoreFocus = true } = {}) => {
    if (restoreFocus && seatMenu?.seatElement?.isConnected) seatMenu.seatElement.focus({ preventScroll: true });
    setSeatMenu(null);
  }, [seatMenu]);

  const handlePlannerTabChange = useCallback((nextTab) => {
    setSeatMenu(null);
    setMovingGuestId(null);
    setLocateRequest(null);
    closeMobileWorkspace();
    setActiveTab(nextTab);
  }, [closeMobileWorkspace]);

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
  }, [clearHistory, createEvent, toast, workspaceSettings.coupleNames]);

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
  }, [clearHistory, createEvent, requestConfirm, toast, workspaceSettings.coupleNames]);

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
  }, [clearHistory, switchEvent, toast]);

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
  }, [clearHistory, duplicateEvent, toast]);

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
  }, [clearHistory, currentEvent, getEditBlockReason, readRestorePoint, reloadWorkspaceSettings, replaceContent, requestConfirm, toast]);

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
  }, [clearHistory, currentEvent, getEditBlockReason, keepRestorePoint, requestConfirm, resetAll, state, toast]);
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
  }, [clearHistory, currentEvent, deleteEvent, events, requestConfirm, toast]);

  const handleRemoveTableRequest = useCallback(async (tableId) => {
    if (tablesLocked) return;

    const targetTable = state.tables.find(table => table.id === tableId);
    if (!targetTable) return;

    const confirmed = await requestConfirm(buildTableDeleteConfirmConfig(targetTable));
    if (!confirmed) return;

    removeTable(tableId);
  }, [removeTable, requestConfirm, state.tables, tablesLocked]);

  const handleRemoveVenueElementRequest = useCallback(async (elementId) => {
    const targetElement = (state.venueElements ?? []).find(element => element.id === elementId);
    if (!targetElement) return;

    const confirmed = await requestConfirm(buildVenueDeleteConfirmConfig(targetElement));
    if (!confirmed) return;
    removeVenueElement(elementId);
  }, [removeVenueElement, requestConfirm, state.venueElements]);

  useEffect(() => {
    if (!previousTablesLockedRef.current && tablesLocked) {
      setTableLockVersion(version => version + 1);
    }
    previousTablesLockedRef.current = tablesLocked;
  }, [tablesLocked]);

  const toggleTablesLocked = useCallback(() => {
    updateFloorPlanSettings(current => ({
      ...current,
      tablesLocked: !current.tablesLocked,
    }));
  }, [updateFloorPlanSettings]);

  const handleDuplicateGuest = useCallback((guest) => {
    if (!guest) return;
    addGuest({
      name: `${guest.name ?? '賓客'} 複本`,
      category: guest.category,
      diet: guest.diet,
    });
    toast.success('已複製賓客到未分配清單');
  }, [addGuest, toast]);
  const handleOpenEdit = (guest) => setEditingGuest(guest);
  const handleCloseEdit = () => setEditingGuest(null);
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
  const { handleImportRows } = useGuestImportFlow({
    importGuests,
    onImported: recordImportSummary,
    toast,
    beforeImport: beforeGuestImport,
  });
  const handleOpenImportGuests = useCallback(() => setShowImportGuests(true), []);
  const createIntent = useCallback((stepId, kind, targetStepId) => {
    const intent = createOnboardingIntent(
      onboardingRunIdRef.current,
      ++onboardingCommandIdRef.current,
      stepId,
      kind,
      targetStepId
    );
    if (!claimOnboardingIntent(intent, onboardingHandledCommandIdsRef.current)) return null;
    return intent;
  }, []);

  const reportIntent = useCallback((intent, status, error) => {
    if (!intent) return false;
    return reportOnboardingResult(createOnboardingResult(intent, status, {
      ...(error ? { error: error.message ?? String(error) } : {}),
    }));
  }, [reportOnboardingResult]);

  const prepareOnboardingStep = useCallback((stepId) => {
    const intent = createIntent(stepId, 'prepare');
    if (!intent) return null;
    onboardingCurrentStepRef.current = stepId;
    setOnboardingStepId(stepId);

    setShowAddGuest(false);
    setShowImportGuests(false);
    setEditingGuest(null);
    setShowCanvasSettings(false);
    setMobileImportDialogOpen(false);

    if (
      stepId === 'newlywed-setting'
      || stepId === 'activity-management'
      || stepId === 'activity-management-create'
      || stepId === 'activity-management-dialog'
      || stepId === 'main-menu'
      || stepId === 'seat-map'
      || stepId === 'backup-warning'
    ) {
      setActiveTab('overview');
      setMobilePanel('canvas');
      setMobileExportDialogOpen(false);
      setFloorExportMode(null);
    } else {
      setActiveTab('seating');
    }

    if (
      stepId === 'activity-management'
      || stepId === 'activity-management-create'
      || stepId === 'activity-management-dialog'
    ) {
      eventManagerRef.current?.handleOnboardingIntent(intent);
    } else if (stepId === 'import-example') {
      setMobilePanel('more');
      setMobileExportDialogOpen(false);
      toolbarRef.current?.closeMenus?.();
    } else if (stepId === 'export-menu-png' || stepId === 'export-menu-backup') {
      setMobilePanel('more');
      setMobileExportDialogOpen(false);
      toolbarRef.current?.handleOnboardingIntent(intent);
    } else if (stepId === 'floor-design-png' || stepId === 'portable-snapshot-export') {
      setMobilePanel('more');
      if (isMobileWorkspace) setMobileExportDialogOpen(true);
      toolbarRef.current?.openExport?.();
    } else if (
      stepId === 'floor-preview-generate'
      || stepId === 'floor-preview-download'
      || stepId === 'floor-preview-close'
    ) {
      if (stepId === 'floor-preview-generate') setFloorExportMode('png');
      floorExportRef.current?.handleOnboardingIntent(intent);
    }

    return intent;
  }, [createIntent, isMobileWorkspace]);

  const executeOnboardingStep = useCallback((stepId) => {
    const intent = createIntent(stepId, 'execute');
    if (!intent) return null;

    const componentForStep = (
      stepId === 'activity-management'
      || stepId === 'activity-management-create'
      || stepId === 'activity-management-dialog'
    )
      ? eventManagerRef.current
      : (stepId === 'export-menu-png' || stepId === 'export-menu-backup')
        ? toolbarRef.current
        : (
            stepId === 'floor-preview-generate'
            || stepId === 'floor-preview-download'
            || stepId === 'floor-preview-close'
          )
          ? floorExportRef.current
          : null;

    if (componentForStep) {
      componentForStep.handleOnboardingIntent(intent);
      return intent;
    }

    if (stepId === 'newlywed-setting' || stepId === 'main-menu' || stepId === 'backup-warning' || stepId === 'portable-snapshot-export') {
      reportIntent(intent, 'success');
      return intent;
    }

    if (stepId === 'seat-map') {
      setActiveTab('seating');
      setMobilePanel('canvas');
      reportIntent(intent, 'success');
      return intent;
    }

    if (stepId === 'import-example') {
      void handleUseExample({
        skipConfirm: true,
        preserveCoupleNames: true,
      }).then(result => {
        if (result?.event?.id) reportIntent(intent, 'success');
        else reportIntent(intent, 'error', new Error('範例活動建立失敗，請重試'));
      });
      return intent;
    }

    if (stepId === 'floor-design-png') {
      toolbarRef.current?.closeMenus?.();
      setMobileExportDialogOpen(false);
      setFloorExportMode('png');
      reportIntent(intent, 'success');
      return intent;
    }

    if (stepId === 'portable-snapshot-export') {
      toolbarRef.current?.closeMenus?.();
      setMobileExportDialogOpen(false);
      onboardingPendingBackupRef.current = intent;

      const reopenExportOptions = () => {
        setMobilePanel('more');
        if (isMobileWorkspace) setMobileExportDialogOpen(true);
        else toolbarRef.current?.openExport?.();
      };

      let exportOutcome;
      try {
        exportOutcome = exportPortableSnapshot();
      } catch (error) {
        onboardingPendingBackupRef.current = null;
        reportIntent(intent, 'error', error);
        reopenExportOptions();
        return intent;
      }

      void Promise.resolve(exportOutcome).then(outcome => {
        if (onboardingPendingBackupRef.current?.commandId !== intent.commandId) return;
        onboardingPendingBackupRef.current = null;
        if (outcome?.status === 'success') {
          reportIntent(intent, 'success');
          return;
        }
        if (outcome?.status === 'error') {
          reportIntent(intent, 'error', outcome.error ?? new Error('備份匯出失敗'));
        } else {
          reportIntent(intent, 'cancelled', new Error('備份尚未匯出，你可以重新嘗試。'));
        }
        reopenExportOptions();
      }).catch(error => {
        if (onboardingPendingBackupRef.current?.commandId !== intent.commandId) return;
        onboardingPendingBackupRef.current = null;
        reportIntent(intent, 'error', error);
        reopenExportOptions();
      });
      return intent;
    }

    reportIntent(intent, 'error', new Error('目前無法執行這個引導步驟'));
    return intent;
  }, [
    createIntent,
    exportPortableSnapshot,
    handleUseExample,
    isMobileWorkspace,
    reportIntent,
  ]);

  const reverseOnboardingStep = useCallback((stepId, targetStepId) => {
    const intent = createIntent(stepId, 'reverse', targetStepId);
    if (!intent) return null;

    if (
      stepId === 'activity-management-create'
      || stepId === 'activity-management-dialog'
    ) {
      eventManagerRef.current?.handleOnboardingIntent(intent);
    } else if (
      stepId === 'floor-preview-generate'
      || stepId === 'floor-preview-download'
      || stepId === 'floor-preview-close'
    ) {
      floorExportRef.current?.handleOnboardingIntent(intent);
    }

    if (targetStepId === 'main-menu' || targetStepId === 'seat-map') {
      setActiveTab('overview');
      setMobilePanel('canvas');
      setMobileExportDialogOpen(false);
      setFloorExportMode(null);
    } else if (targetStepId === 'export-menu-png' || targetStepId === 'export-menu-backup') {
      setActiveTab('seating');
      setMobilePanel('more');
      setMobileExportDialogOpen(false);
      setFloorExportMode(null);
      toolbarRef.current?.closeMenus?.();
    } else if (targetStepId === 'floor-design-png' || targetStepId === 'portable-snapshot-export') {
      setActiveTab('seating');
      setMobilePanel('more');
      setFloorExportMode(null);
      if (isMobileWorkspace) setMobileExportDialogOpen(true);
      else toolbarRef.current?.openExport?.();
    }

    return intent;
  }, [createIntent, isMobileWorkspace]);

  const finishOnboarding = useCallback(() => {
    onboardingActiveRef.current = false;
    const stepId = onboardingCurrentStepRef.current ?? 'newlywed-setting';
    const cancelIntent = createIntent(stepId, 'cancel');
    eventManagerRef.current?.handleOnboardingIntent(cancelIntent);
    toolbarRef.current?.handleOnboardingIntent(cancelIntent);
    floorExportRef.current?.handleOnboardingIntent(cancelIntent);
    onboardingPendingBackupRef.current = null;
    onboardingCurrentStepRef.current = null;
    setOnboardingStepId(null);
    setOnboardingResult(null);

    if (confirmConfig) resolveConfirm(false);
    setShowAddGuest(false);
    setShowImportGuests(false);
    setEditingGuest(null);
    setFloorExportMode(null);
    setShowCanvasSettings(false);
    setMobilePanel('canvas');
    setMobileImportDialogOpen(false);
    setMobileExportDialogOpen(false);
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Onboarding completion is a local preference only.
    }
    setOnboardingActive(false);

    const returnTarget = onboardingTriggerRef.current;
    window.requestAnimationFrame(() => {
      if (
        returnTarget instanceof HTMLElement
        && returnTarget.isConnected
        && returnTarget.getClientRects().length > 0
      ) {
        returnTarget.focus({ preventScroll: true });
        return;
      }
      const fallback = document.querySelector(
        '.app-shell__title, .app-shell__main h2, main, [role="main"]'
      );
      if (fallback instanceof HTMLElement) {
        if (!fallback.matches('button, a[href], input, select, textarea, [tabindex]')) {
          fallback.tabIndex = -1;
        }
        fallback.focus({ preventScroll: true });
      }
    });
  }, [confirmConfig, createIntent, resolveConfirm]);

  const startOnboarding = useCallback((triggerElement) => {
    if (confirmConfig) resolveConfirm(false);
    onboardingTriggerRef.current = triggerElement instanceof HTMLElement ? triggerElement : null;
    onboardingActiveRef.current = true;
    onboardingRunIdRef.current += 1;
    onboardingCommandIdRef.current = 0;
    onboardingHandledCommandIdsRef.current.clear();
    onboardingTerminalResultIdsRef.current.clear();
    onboardingPendingBackupRef.current = null;
    onboardingCurrentStepRef.current = null;
    setOnboardingRunId(onboardingRunIdRef.current);
    setOnboardingStepId(null);
    setOnboardingResult(null);
    setShowAddGuest(false);
    setShowImportGuests(false);
    setEditingGuest(null);
    setFloorExportMode(null);
    setShowCanvasSettings(false);
    setMobilePanel('canvas');
    setMobileImportDialogOpen(false);
    setMobileExportDialogOpen(false);
    setActiveTab('overview');
    setOnboardingActive(true);
  }, [confirmConfig, resolveConfirm]);

  const {
    showAutoSeatRules,
    autoSeatPreview,
    handleOpenAutoSeat,
    handleCloseAutoSeat,
    handleCreateAutoSeatPreview,
    handleApplyAutoSeatPreview,
    clearAutoSeatPreview,
  } = useAutoSeatFlow({
    state,
    applyAutoSeatPlan,
    setActiveTab,
    toast,
  });

  const { moveGuestWithLockPrompt, swapGuestsWithLockPrompt } = useLockedSeatMoves({
    state,
    getGuestById,
    moveGuest,
    swapGuestsBetweenSeats,
    requestConfirm,
    toast,
  });

  // Undo offers read the newest state, however long the toast stays up.
  const latestRef = useRef({ state, eventId: currentEvent?.id });
  useEffect(() => {
    latestRef.current = { state, eventId: currentEvent?.id };
  }, [currentEvent?.id, state]);

  // Every way of taking a guest off a seat goes through here, so each can be put back.
  const moveGuestWithUndoOffer = useCallback(async (guestId, targetTableId, seatIndex = null, { focusUndo = false } = {}) => {
    const from = targetTableId === null ? findGuestSeat(state.tables, guestId) : null;
    const eventId = currentEvent?.id;
    const result = await moveGuestWithLockPrompt(guestId, targetTableId, seatIndex);
    if (!from || !result?.success) return result;

    const name = getGuestById(guestId)?.name ?? '賓客';
    const table = state.tables.find(item => item.id === from.tableId);
    toast.action(`已將${name}從${table?.label ?? '座位'}移回未分配`, {
      label: '復原',
      autoFocus: focusUndo,
      onClick: () => {
        const latest = latestRef.current;
        if (latest.eventId !== eventId || findGuestSeat(latest.state.tables, guestId)) {
          toast.info(`${name}已重新安排或活動已切換，未變更座位`);
          return;
        }
        const restored = moveGuest(guestId, from.tableId, from.seatIndex);
        if (!restored.success) {
          toast.error(`無法復原：${restored.reason}`);
          return;
        }
        toast.success(`已復原${name}的座位`);
        // A keyboard removal started on that seat, so focus goes back to it.
        if (focusUndo) {
          requestAnimationFrame(() => document
            .querySelector(`[data-table-id="${CSS.escape(from.tableId)}"][data-seat-index="${from.seatIndex}"]`)
            ?.focus({ preventScroll: true }));
        }
      },
    });
    return result;
  }, [currentEvent?.id, getGuestById, moveGuest, moveGuestWithLockPrompt, state.tables, toast]);

  const {
    activeGuest,
    sensors,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
    dragOverlayModifiers,
  } = useGuestDragAndDrop({
    state,
    getGuestById,
    moveGuestWithLockPrompt: moveGuestWithUndoOffer,
    swapGuestsWithLockPrompt,
    reorderUnassignedGuest,
    toast,
  });

  const handleGuestDragStart = useCallback((event) => {
    handleDragStart(event);
    if (isMobileWorkspace) closeMobileWorkspace();
  }, [closeMobileWorkspace, handleDragStart, isMobileWorkspace]);

  const handleOpenSnapshotImport = useCallback(() => {
    snapshotFileInputRef.current?.click();
  }, []);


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
    toast,
  ]);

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
  }, [clearAllLocalData, clearHistory, events, loadFailed, requestConfirm, toast]);
  const handleRetrySaveFailure = async () => {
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
  };

  const handleLoadLatestVersion = async () => {
    const result = await loadLatestVersion();

    if (result.success) {
      // Undo must not bring back the version that was just discarded.
      clearHistory();
      toast.success('已載入最新版');
    } else if (result.error) {
      toast.error(`載入最新版失敗：${result.error.message ?? '未知錯誤'}`);
    }
  };

  const handleSaveAsNewActivity = async () => {
    const result = await saveAsNewActivity({ workspaceSettings });

    if (result.success) {
      toast.success(`已另存為新活動「${result.event.name}」`);
    } else if (result.error) {
      toast.error(`另存為新活動失敗：${result.error.message ?? '未知錯誤'}`);
    }
  };

  // Show loading overlay until local storage has responded
  if (!storageReady) {
    return (
      <div className="fb-loading" role="status" aria-label="載入中">
        <div className="fb-loading__shell" aria-hidden="true">
          <header className="fb-loading__header">
            <span className="fb-loading__brand-mark" />
            <div className="fb-loading__brand-copy">
              <span />
              <strong />
            </div>
            <span className="fb-loading__save" />
            <span className="fb-loading__connection" />
          </header>
          <nav className="fb-loading__tabs">
            <span />
            <span />
            <span />
            <span />
          </nav>
          <main className="fb-loading__content">
            <div className="fb-loading__title">
              <strong />
              <span />
            </div>
            <div className="fb-loading__metrics">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="fb-loading__panels">
              <span />
              <span />
            </div>
          </main>
        </div>
        <p>正在載入本機排座資料…</p>
      </div>
    );
  }

  const plannerTabs = [
    { id: 'overview', label: '總覽', meta: `${stats.assignedSeats}/${stats.seatTotal}` },
    { id: 'guests', label: '賓客', meta: `${stats.partyTotal} 筆` },
    { id: 'groups', label: '群組', meta: `${state.guestGroups?.length ?? 0} 組` },
    { id: 'seating', label: '座位圖', meta: `${state.tables.length} 桌` },
  ];

  return (
    <>
      <input
        ref={snapshotFileInputRef}
        type="file"
        accept="application/json,.json,.encrypted"
        onChange={handleSnapshotFileChange}
        aria-label="匯入備份"
        hidden
      />

      {/* Add Guest Modal */}
      {showAddGuest && (
        <AddGuestModal
          onAdd={addGuest}
          onClose={() => setShowAddGuest(false)}
        />
      )}

      {/* Edit Guest Modal */}
      {editingGuest && (
        <AddGuestModal
          initialGuest={editingGuest}
          onUpdate={updateGuest}
          onClose={handleCloseEdit}
        />
      )}

      {showImportGuests && (
        <ImportGuestsModal
          state={state}
          importLoading={importLoading}
          onImportPaste={handleImportRows}
          onFetchSheets={fetchGuests}
          onClose={() => setShowImportGuests(false)}
        />
      )}

      {showAutoSeatRules && (
        <AutoSeatRulesModal
          initialRules={state.seatingRules}
          preview={autoSeatPreview}
          canvasWidth={workspaceSettings.floorPlan.canvasWidth}
          canvasHeight={workspaceSettings.floorPlan.canvasHeight}
          onPreview={handleCreateAutoSeatPreview}
          onApply={handleApplyAutoSeatPreview}
          onDraftChange={clearAutoSeatPreview}
          onClose={handleCloseAutoSeat}
        />
      )}

      {floorExportMode && FloorDesignExportModal && (
        <FloorDesignExportModal
          ref={floorExportRef}
          state={state}
          mode={floorExportMode}
          settings={workspaceSettings.floorDesignExport}
          coupleNames={workspaceSettings.coupleNames}
          canvasWidth={workspaceSettings.floorPlan.canvasWidth}
          canvasHeight={workspaceSettings.floorPlan.canvasHeight}
          overrideStorage={eventStorage}
          eventType={currentEvent?.eventType}
          event={currentEvent}
          mobileWorkspace={isMobileWorkspace}
          onSettingsChange={updateFloorDesignExportSettings}
          onClose={() => setFloorExportMode(null)}
          onOnboardingResult={reportOnboardingResult}
        />
      )}

      {floorExportMode && !FloorDesignExportModal && (
        <LazyStatus
          label="桌次圖匯出"
          failed={floorExport.failed}
          stillFailing={floorExport.stillFailing}
          onRetry={floorExport.retry}
          onClose={() => setFloorExportMode(null)}
        />
      )}

      {showCanvasSettings && (
        <CanvasSettingsModal
          settings={workspaceSettings.floorPlan}
          onSettingsChange={updateFloorPlanSettings}
          onClose={() => setShowCanvasSettings(false)}
        />
      )}

      {isMobileWorkspace && mobileImportDialogOpen && (
        <ImportOptionsDialog
          onClose={() => setMobileImportDialogOpen(false)}
          onImportPortableSnapshot={handleOpenSnapshotImport}
        />
      )}

      {isMobileWorkspace && mobileExportDialogOpen && (
        <ExportOptionsDialog
          onClose={() => setMobileExportDialogOpen(false)}
          onExportJSON={exportJSON}
          onExportCSV={exportCSV}
          onExportPDF={exportPDF}
          onExportReceptionList={exportReceptionList}
          onExportCateringList={exportCateringList}
          onExportFloorPDF={() => setFloorExportMode('pdf')}
          onExportFloorDesignPNG={() => setFloorExportMode('png')}
          onExportFloorDesignSVG={() => setFloorExportMode('svg')}
          onExportPortableSnapshot={exportPortableSnapshot}
        />
      )}

      {/* Global toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={toast.dismiss} onDismissed={removeDismissed} onHold={holdToast} onRelease={releaseToast} />
      {confirmConfig && (
        <ConfirmDialog
          config={confirmConfig}
          onCancel={() => resolveConfirm(false)}
          onSecondary={() => resolveConfirm('secondary')}
          onConfirm={() => resolveConfirm(true)}
        />
      )}

      {/* Main DnD context — manages GUEST drag-and-drop only */}
      <DndContext
        sensors={sensors}
        accessibility={{
          announcements: createDndAnnouncements(state),
          screenReaderInstructions: dndScreenReaderInstructions,
        }}
        collisionDetection={guestCollisionDetection}
        measuring={{
          droppable: {
            strategy: MeasuringStrategy.Always,
          },
        }}
        onDragStart={handleGuestDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <AppShell
          activeTab={activeTab}
          tabs={plannerTabs}
          onTabChange={handlePlannerTabChange}
          coupleNames={workspaceSettings.coupleNames}
          storageStatus={storageStatus}
          lastSaved={state.lastSaved}
          lastBackupExportedAt={backup.lastExportedAt}
          hasBackupContent={hasMeaningfulActivityData(state, currentEvent)}
          saveFailure={saveFailure}
          onRetrySave={handleRetrySaveFailure}
          onDismissSaveFailure={dismissSaveFailure}
          loadFailed={loadFailed}
          conflict={conflict}
          hasUnsavedChanges={hasUnsavedChanges}
          onLoadLatestVersion={handleLoadLatestVersion}
          onSaveAsNewActivity={handleSaveAsNewActivity}
          onClearAllLocalData={handleClearAllLocalData}
          isOnboardingActive={onboardingActive}
          onStartOnboarding={startOnboarding}
          onSkipOnboarding={finishOnboarding}
        >
          {activeTab === 'overview' && (
            <EventManager
              ref={eventManagerRef}
              events={events}
              currentEvent={currentEvent}
              onCreateEvent={handleCreateEvent}
              onUpdateEvent={handleUpdateEvent}
              onSwitchEvent={handleSwitchEvent}
              onDuplicateEvent={handleDuplicateEvent}
              onDeleteEvent={handleDeleteEvent}
              onOnboardingResult={reportOnboardingResult}
            />
          )}

          {activeTab === 'overview' ? (
            <DashboardHome
              state={state}
              currentEvent={currentEvent}
              stats={stats}
              largeImport={backup.largeImport}
              lastSaved={state.lastSaved}
              lastBackupExportedAt={backup.lastExportedAt}
              backupChangeCount={backup.changeCount}
              restorePoint={backup.restorePoint}
              onRestorePoint={handleRestorePoint}
              importLoading={importLoading}
              coupleNames={workspaceSettings.coupleNames}
              onCoupleNamesChange={updateCoupleNames}
              onImport={handleOpenImportGuests}
              onOpenAddGuest={() => setShowAddGuest(true)}
              onCreateTemplateEvent={handleCreateTemplateEvent}
              onGoToSeats={() => setActiveTab('seating')}
              onExportPortableSnapshot={exportPortableSnapshot}
              onImportPortableSnapshot={handleOpenSnapshotImport}
              onClearCurrentEvent={handleClearCurrentEvent}
              onClearAllLocalData={handleClearAllLocalData}
              onExportPDF={exportPDF}
              onExportReceptionList={exportReceptionList}
              onExportCateringList={exportCateringList}
              onExportFloorPDF={() => setFloorExportMode('pdf')}
              onExportFloorDesignPNG={() => setFloorExportMode('png')}
              onLocate={handleLocate}
            />
          ) : activeTab === 'guests' ? (
            <GuestDashboard
              state={state}
              currentEvent={currentEvent}
              stats={stats}
              importSummary={importSummary}
              importLoading={importLoading}
              onImport={handleOpenImportGuests}
              onOpenAddGuest={() => setShowAddGuest(true)}
              onGoToSeats={() => setActiveTab('seating')}
              onEditGuest={handleOpenEdit}
              onDuplicateGuest={handleDuplicateGuest}
              onDeleteGuest={removeGuest}
              onBatchMove={batchMoveGuests}
              onLocate={handleLocate}
              toast={toast}
            />
          ) : activeTab === 'groups' ? (
            <GroupManager
              state={state}
              onCreateGroup={createGuestGroup}
              onUpdateGroup={updateGuestGroup}
              onAddGuestToGroup={addGuestToGroup}
              onRemoveGuestFromGroup={removeGuestFromGroup}
              onRemoveGuestGroup={removeGuestGroup}
              onToggleGuestLock={toggleGuestLock}
              onToggleGroupLock={toggleGroupLock}
              onGoToSeats={() => setActiveTab('seating')}
            />
          ) : (
            <div
              className={`planner-workspace seating-workspace${activeGuest ? ' seating-workspace--dragging' : ''}${onboardingActive ? ' seating-workspace--onboarding' : ''}`}
              data-mobile-panel={isMobileWorkspace ? mobilePanel : 'canvas'}
              data-onboarding-step={onboardingStepId ?? undefined}
            >
              {/* Toolbar */}
              <div
                id="mobile-more-sheet"
                data-mobile-sheet="true"
                className={`seating-workspace__toolbar-surface${isMobileWorkspace && mobilePanel === 'more' ? ' seating-workspace__mobile-sheet--active' : ''}`}
                role={isMobileWorkspace && mobilePanel === 'more' ? 'region' : undefined}
                aria-labelledby={isMobileWorkspace && mobilePanel === 'more' ? 'mobile-more-sheet-title' : undefined}
                inert={isMobileWorkspace && mobilePanel !== 'more' ? true : undefined}
              >
                <MobileSheetHeader id="mobile-more-sheet-title" title="更多工具" onClose={closeMobileWorkspace} />
                <Toolbar
                  ref={toolbarRef}
                  key={isMobileWorkspace ? 'mobile-toolbar' : 'desktop-toolbar'}
                  onImport={handleOpenImportGuests}
                  onUseExample={() => handleUseExample({ skipConfirm: onboardingActive, preserveCoupleNames: onboardingActive })}
                  onAddTable={addTable}
                  addTableDisabled={tablesLocked}
                  addTableDisabledReason="桌子已鎖定"
                  onOpenAddGuest={() => setShowAddGuest(true)}
                  onOpenAutoSeat={handleOpenAutoSeat}
                  onOpenCanvasSettings={() => setShowCanvasSettings(true)}
                  onCreateVenueElement={createVenueElement}
                  onExportJSON={exportJSON}
                  onExportPortableSnapshot={exportPortableSnapshot}
                  onImportPortableSnapshot={handleOpenSnapshotImport}
                  onExportCSV={exportCSV}
                  onExportPDF={exportPDF}
                  onExportReceptionList={exportReceptionList}
                  onExportCateringList={exportCateringList}
                  onExportFloorPDF={() => setFloorExportMode('pdf')}
                  onExportFloorDesignSVG={() => setFloorExportMode('svg')}
                  onExportFloorDesignPNG={() => setFloorExportMode('png')}
                  importLoading={importLoading}
                  mobileWorkspace={isMobileWorkspace}
                  compact={isCompactToolbar}
                  onExportIntent={preloadExportTools}
                  mobileImportDialogOpen={mobileImportDialogOpen}
                  mobileExportDialogOpen={mobileExportDialogOpen}
                  onOpenMobileImportDialog={openMobileImportDialog}
                  onOpenMobileExportDialog={openMobileExportDialog}
                  onCloseMobileSheet={closeMobileWorkspace}
                  onOnboardingResult={reportOnboardingResult}
                />
              </div>

              <section className="seating-workspace__statusbar" aria-label="座位圖操作提示">
                <div className="seating-workspace__status-copy">
                  <strong>座位圖工作區</strong>
                  <span>拖曳賓客到空位；滿桌可交換座位，點擊已安排座位可移回未分配。</span>
                </div>
                <div className="seating-workspace__status-metrics" aria-label="座位圖統計">
                  <span><b>{stats.unassignedSeats}</b> 未分配</span>
                  <span><b>{state.tables.filter(t => t.guestIds.filter(Boolean).length >= (t.seats ?? 10)).length}</b> 滿桌</span>
                </div>
              </section>

              {/* App body */}
              <div className="app-layout seating-workspace__layout">
                {/* Left sidebar — unassigned guests */}
                <div
                  id="mobile-guests-sheet"
                  data-mobile-sheet="true"
                  className={`app-sidebar${poolCollapsed ? ' app-sidebar--collapsed' : ''}${isMobileWorkspace && mobilePanel === 'guests' ? ' seating-workspace__mobile-sheet--active' : ''}`}
                  role={isMobileWorkspace && mobilePanel === 'guests' ? 'region' : undefined}
                  aria-labelledby={isMobileWorkspace && mobilePanel === 'guests' ? 'mobile-guests-sheet-title' : undefined}
                  inert={isMobileWorkspace && mobilePanel !== 'guests' ? true : undefined}
                >
                  <MobileSheetHeader id="mobile-guests-sheet-title" title="未分配賓客" onClose={closeMobileWorkspace} />
                  <UnassignedPool
                    guests={state.guests}
                    unassignedIds={state.unassignedGuestIds}
                    guestGroups={state.guestGroups ?? []}
                    lockedAssignments={state.lockedAssignments ?? {}}
                    tables={state.tables}
                    onEdit={handleOpenEdit}
                    onDelete={removeGuest}
                    onBatchMove={batchMoveGuests}
                    onLocate={handleLocate}
                    foundGuestId={locateRequest && !locateRequest.tableId ? locateRequest.guestId : null}
                    toast={toast}
                    collapsed={poolCollapsed}
                    onToggleCollapse={() => setPoolCollapsed(v => !v)}
                  />
                </div>

                {/* Main area — Floor Plan canvas */}
                <main
                  className="app-main"
                  id="tables-area"
                  inert={isMobileWorkspace && mobilePanel !== 'canvas' ? true : undefined}
                >
                  {state.tables.length === 0 ? (
                    <div className="app-empty-tables">
                      <p>尚無桌次</p>
                      <button
                        className="btn btn-primary"
                        onClick={addTable}
                      >
                        新增第一張桌
                      </button>
                    </div>
                  ) : (
                    <FloorPlan
                      tables={state.tables}
                      guests={state.guests}
                      positions={state.tablePositions ?? {}}
                      venueElements={state.venueElements ?? []}
                      canvasLayerOrder={state.canvasLayerOrder ?? []}
                      onUpdatePosition={updateTablePosition}
                      onMoveOut={(guestId) => moveGuestWithUndoOffer(guestId, null)}
                      onOpenSeatMenu={openSeatMenu}
                      onRename={renameTable}
                      onRemove={handleRemoveTableRequest}
                      onEdit={handleOpenEdit}
                      onDelete={removeGuest}
                      onUpdateTableSettings={updateTableSettings}
                      onCreateVenueElement={createVenueElement}
                      onUpdateVenueElement={updateVenueElement}
                      onDuplicateVenueElement={duplicateVenueElement}
                      onRemoveVenueElement={removeVenueElement}
                      onReorderCanvasLayer={reorderCanvasLayer}
                      onReorderCanvasLayerToIndex={reorderCanvasLayerToIndex}
                      onUndo={handleUndo}
                      onRedo={handleRedo}
                      canUndo={canUndo}
                      canRedo={canRedo}
                      lockedAssignments={state.lockedAssignments ?? {}}
                      tablesLocked={tablesLocked}
                      tableLockVersion={tableLockVersion}
                      onToggleTablesLocked={toggleTablesLocked}
                      floorPlanSettings={workspaceSettings.floorPlan}
                      onFloorPlanSettingsChange={updateFloorPlanSettings}
                      isDraggingGuest={Boolean(activeGuest)}
                      mobileWorkspace={isMobileWorkspace}
                      onSelectionChange={setMobileSelection}
                      locateRequest={locateRequest}
                    />
                  )}
                </main>
              </div>

              <section
                id="mobile-objects-sheet"
                data-mobile-sheet="true"
                className={`seating-workspace__objects-surface${isMobileWorkspace && mobilePanel === 'objects' ? ' seating-workspace__mobile-sheet--active' : ''}`}
                role={isMobileWorkspace && mobilePanel === 'objects' ? 'region' : undefined}
                aria-labelledby={isMobileWorkspace && mobilePanel === 'objects' ? 'mobile-objects-sheet-title' : undefined}
                inert={isMobileWorkspace && mobilePanel !== 'objects' ? true : undefined}
              >
                <MobileSheetHeader id="mobile-objects-sheet-title" title="物件編輯" onClose={closeMobileWorkspace} />
                <MobileObjectInspector
                  selection={mobileSelection}
                  tables={state.tables}
                  positions={state.tablePositions ?? {}}
                  venueElements={state.venueElements ?? []}
                  canvasLayerOrder={state.canvasLayerOrder ?? []}
                  tablesLocked={tablesLocked}
                  onRenameTable={renameTable}
                  onUpdateTablePosition={updateTablePosition}
                  onUpdateTableSettings={updateTableSettings}
                  onRemoveTable={handleRemoveTableRequest}
                  onToggleTablesLocked={toggleTablesLocked}
                  onUpdateVenueElement={updateVenueElement}
                  onDuplicateVenueElement={duplicateVenueElement}
                  onRemoveVenueElement={handleRemoveVenueElementRequest}
                  onReorderCanvasLayer={reorderCanvasLayer}
                />
              </section>

              <MobileWorkspace
                activePanel={isMobileWorkspace ? mobilePanel : 'canvas'}
                suppressed={onboardingActive && activeTab === 'seating'}
                onPanelChange={setMobilePanel}
                unassignedCount={stats.unassignedSeats}
                selectionLabel={buildMobileSelectionLabel(mobileSelection, state)}
              />
            </div>
          )}
        </AppShell>

        {/* Drag overlay — the "ghost" card following the cursor */}
        <DragOverlay
          adjustScale={false}
          modifiers={dragOverlayModifiers}
          dropAnimation={null}
        >
          {activeGuest ? (
            <DragGuestToken
              guest={activeGuest}
              locked={Boolean(state.lockedAssignments?.[activeGuest.id])}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
      {seatMenu && getGuestById(seatMenu.guestId) && (
        <SeatMenu
          guest={getGuestById(seatMenu.guestId)}
          locked={Boolean(state.lockedAssignments?.[seatMenu.guestId])}
          anchor={seatMenu.anchor}
          onClose={closeSeatMenu}
          onMove={() => {
            // Focus goes back to the seat first, so the dialog can return it there.
            closeSeatMenu();
            setMovingGuestId(seatMenu.guestId);
          }}
          onRemove={() => {
            setSeatMenu(null);
            moveGuestWithUndoOffer(seatMenu.guestId, null, null, { focusUndo: true });
          }}
          onEdit={() => {
            closeSeatMenu();
            handleOpenEdit(getGuestById(seatMenu.guestId));
          }}
          onToggleLock={() => {
            closeSeatMenu();
            toggleGuestLock(seatMenu.guestId, !state.lockedAssignments?.[seatMenu.guestId]);
          }}
          onDelete={() => {
            setSeatMenu(null);
            removeGuest(seatMenu.guestId);
          }}
        />
      )}

      {movingGuestId && getGuestById(movingGuestId) && (
        <SeatMoveDialog
          guest={getGuestById(movingGuestId)}
          tables={state.tables}
          guests={state.guests}
          onClose={() => setMovingGuestId(null)}
          onConfirm={async ({ tableId, seatIndex, occupied }) => {
            const from = findGuestSeat(state.tables, movingGuestId);
            setMovingGuestId(null);
            const result = occupied
              ? await swapGuestsWithLockPrompt(from.tableId, from.seatIndex, tableId, seatIndex)
              : await moveGuestWithLockPrompt(movingGuestId, tableId, seatIndex);
            if (!result?.success) {
              toast.warn(result?.reason ?? '座位未移動');
              return;
            }
            locateNonceRef.current += 1;
            setLocateRequest({ guestId: movingGuestId, tableId, nonce: locateNonceRef.current });
          }}
        />
      )}

      {OnboardingOverlay && (
        <OnboardingOverlay
          key={onboardingRunId}
          // The tour asks for edits and its dialog would cover the re-read button.
          active={onboardingActive && !loadFailed}
          runId={onboardingRunId}
          coupleNames={workspaceSettings.coupleNames}
          onCoupleNamesChange={updateCoupleNames}
          onPrepareStep={prepareOnboardingStep}
          onExecuteStep={executeOnboardingStep}
          onReverseStep={reverseOnboardingStep}
          onFinish={finishOnboarding}
          result={onboardingResult}
        />
      )}
      {!OnboardingOverlay && onboardingActive && (
        <LazyStatus
          label="新手引導"
          failed={onboarding.failed}
          stillFailing={onboarding.stillFailing}
          onRetry={onboarding.retry}
          // Not marked as done, so the tour is offered again on the next visit.
          onClose={() => setOnboardingActive(false)}
        />
      )}
    </>
  );
}

function buildTemplateEventInput(templateId) {
  const templates = {
    wedding: {
      name: '婚宴排座範本',
      eventType: 'wedding',
      tableCount: 12,
      defaultTableCapacity: 10,
      defaultTableType: 'round',
      seatingMode: 'seat-level',
    },
    company: {
      name: '公司宴會範本',
      eventType: 'company-banquet',
      tableCount: 20,
      defaultTableCapacity: 12,
      defaultTableType: 'round',
      seatingMode: 'seat-level',
    },
    family: {
      name: '家族聚餐範本',
      eventType: 'family-dinner',
      tableCount: 6,
      defaultTableCapacity: 8,
      defaultTableType: 'long',
      seatingMode: 'seat-level',
    },
  };
  return templates[templateId] ?? templates.wedding;
}
function buildUseExampleConfirmConfig() {
  const metrics = getBuiltInExampleMetrics();
  return {
    kicker: '匯入範例',
    title: '建立匿名匯入範例活動？',
    description: '會新增一筆本機活動，不會覆蓋目前活動。範例沿用備份中的座位圖設計與設定，但賓客個資已匿名化。',
    tone: 'warning',
    metrics: [
      { label: '桌次', value: String(metrics.tables) },
      { label: '匿名賓客', value: String(metrics.guests) },
      { label: '來源列', value: String(metrics.partyRows) },
      { label: '群組', value: String(metrics.guestGroups) },
      { label: '姓名位置', value: String(metrics.labelOverrides) },
    ],
    items: [
      '會建立新的本機活動，並切換到座位圖工作區。',
      '會套用匿名範例的畫布、桌位與桌次圖輸出設定。',
      '會清除已儲存的 Google Apps Script URL 與公開 Google Sheets URL。',
    ],
    cancelLabel: '取消',
    confirmLabel: '匯入範例',
    confirmTone: 'primary',
  };
}
function buildSnapshotImportConfirmConfig(snapshot, currentEvent) {
  const state = snapshot.appState;
  const overrideCount = [
    snapshot.localStorage.floorDesignLabelOverrides,
    snapshot.localStorage.floorDesignVenueOverrides,
    snapshot.localStorage.floorDesignTableOverrides,
  ].reduce((total, store) => total + Object.values(store ?? {})
    .reduce((sum, overrides) => sum + Object.keys(overrides ?? {}).length, 0), 0);
  const sourceLabel = snapshot.source === 'legacy-json'
    ? '舊版 JSON 備份'
    : `完整快照 v${snapshot.version ?? 1}`;
  const backupActivityName = snapshot.activity?.name ?? '未命名備份活動';

  return {
    kicker: '匯入備份',
    title: '要如何匯入這份活動備份？',
    description: '可以建立為新的本機活動以保留目前資料，也可以覆蓋目前活動。兩種方式都會套用備份內的排座資料與工作設定。',
    tone: 'warning',
    metrics: [
      { label: '來源', value: sourceLabel },
      { label: '備份活動', value: backupActivityName },
      { label: '目前活動', value: currentEvent?.name ?? '未命名活動' },
      { label: '匯出時間', value: formatSnapshotDate(snapshot.exportedAt) },
      { label: '桌次', value: String(state.tables.length) },
      { label: '實際座位數', value: String((state.guests ?? []).length) },
      { label: '匯出微調', value: String(overrideCount) },
    ],
    items: [
      '建立新活動：會新增一筆本機活動，並切換到匯入後的排座資料。',
      '覆蓋目前活動：會取代目前活動的賓客、桌次、桌位座標、群組、鎖定與自動排座規則。',
      `覆蓋前會自動保留目前活動的還原點，包含排座資料、${describeEventSettings(currentEvent)}、桌次圖微調。`,
      '不會匯入 Google Apps Script URL 或瀏覽器外部設定。',
    ],
    details: [
      '若需要保留目前資料，請選「建立新活動」，或先取消並匯出目前狀態的完整快照。',
    ],
    cancelLabel: '取消匯入',
    secondaryLabel: '覆蓋目前活動',
    secondaryTone: 'warning',
    confirmLabel: '建立新活動',
    confirmTone: 'primary',
  };
}

function buildImportedEventInput(snapshot) {
  const activity = snapshot.activity ?? {};
  return {
    workspaceBundle: {
      workspaceSettings: snapshot.workspaceSettings,
      floorDesignOverrides: {
        label: snapshot.localStorage.floorDesignLabelOverrides,
        venue: snapshot.localStorage.floorDesignVenueOverrides,
        table: snapshot.localStorage.floorDesignTableOverrides,
      },
    },
    name: String(activity.name ?? '匯入活動').trim() || '匯入活動',
    eventType: activity.eventType ?? 'wedding',
    eventDate: activity.eventDate ?? '',
    venueName: activity.venueName ?? '',
    defaultTableSize: activity.defaultTableSize ?? 10,
    lastExportedAt: snapshot.exportedAt ?? null,
    appState: snapshot.appState,
  };
}

function buildClearCurrentEventConfirmConfig(event, state) {
  return {
    kicker: '清除目前活動資料',
    title: `要清除「${event?.name ?? '目前活動'}」的排座資料嗎？`,
    description: '此操作會保留活動記錄，但清空目前活動內的賓客、桌次、群組、鎖定與座位圖資料。',
    tone: 'warning',
    metrics: [
      { label: '活動', value: event?.name ?? '未命名活動' },
      { label: '賓客', value: String((state.guests ?? []).length) },
      { label: '桌次', value: String((state.tables ?? []).length) },
      { label: '來源列', value: String((state.partyRows ?? []).length) },
    ],
    items: [
      '清除前會自動保留一份還原點（只保留最新一份），可在總覽的「資料安全」還原。',
      '清除後會自動儲存在此瀏覽器的目前活動。',
      '若還需要保留這份排座，請先匯出備份。',
    ],
    details: [
      '此操作不會刪除其他活動，也不會清除 Google Sheets 匯入網址。',
    ],
    cancelLabel: '取消清除',
    confirmLabel: '清除目前活動資料',
    confirmTone: 'warning',
  };
}
const RESTORE_POINT_ACTIONS = {
  clear: '清除目前活動資料',
  'large-import': '大量匯入',
  'overwrite-import': '覆蓋目前活動',
};

// Only weddings have couple names to speak of.
function describeEventSettings(event) {
  return `${isWeddingEvent(event?.eventType) ? '新人名稱、' : ''}畫布與匯出設定`;
}

function describeReplaceFailure(action, error) {
  const unchanged = error?.partialWrite ? '' : '，資料與設定沒有變更';
  return `${action}失敗${unchanged}：${error?.message ?? '未知錯誤'}`;
}

function buildRestorePointFailedConfirmConfig(reason, error) {
  const action = RESTORE_POINT_ACTIONS[reason] ?? '這項操作';
  return {
    kicker: '無法建立還原點',
    title: `沒有還原點，仍要${action}嗎？`,
    description: '瀏覽器無法保存目前資料的副本。繼續之後，將無法用還原功能找回現在的內容。',
    tone: 'warning',
    items: ['建議先取消，匯出備份後再試一次。'],
    details: error?.message ? [`錯誤：${error.message}`] : [],
    cancelLabel: '取消',
    confirmLabel: '不建立還原點，繼續',
    confirmTone: 'warning',
  };
}

function buildRestorePointConfirmConfig(event, record) {
  return {
    kicker: '還原資料',
    title: `要把「${event?.name ?? '目前活動'}」還原到先前的資料嗎？`,
    description: `還原點建立於 ${formatSnapshotDate(record.createdAt)}（${RESTORE_POINT_ACTIONS[record.reason] ?? '操作'}之前）。目前活動的排座資料會被取代。`,
    tone: 'warning',
    metrics: [
      { label: '賓客', value: String(record.appState.guests.length) },
      { label: '桌次', value: String(record.appState.tables.length) },
    ],
    items: record.eventBundle
      ? [
        `會一併還原這個活動的${describeEventSettings(event)}、桌次圖微調；活動名稱、日期與場地不變。`,
        '還原後無法用撤銷回到現在的內容；需要保留請先匯出備份。',
      ]
      : [`只還原賓客、桌次、群組與座位圖物件；${describeEventSettings(event)}不變。`],
    cancelLabel: '取消',
    confirmLabel: '還原資料',
    confirmTone: 'warning',
  };
}

async function decryptSnapshotFileText(fileText) {
  const passphrase = window.prompt('請輸入加密快照密碼。');
  if (!passphrase) throw new Error('已取消加密完整快照匯入');
  return decryptPortableSnapshot(JSON.parse(fileText), passphrase);
}

function buildClearAllLocalDataConfirmConfig(events, loadFailed) {
  return {
    kicker: '清除所有本機資料',
    title: '確定要清除此瀏覽器內的所有排座資料嗎？',
    description: '此操作會移除所有活動、自動保留的還原點、完整快照提醒狀態、畫布設定與桌次圖標籤覆寫，完成後會建立新的空白活動。',
    tone: 'warning',
    metrics: [
      { label: '本機活動', value: loadFailed ? '讀取失敗，數量未知' : String(events.length) },
    ],
    items: [
      '這只會清除此瀏覽器的 IndexedDB 與相關 localStorage 設定。',
      '若需要保留資料，請先匯出備份，並在匯出時選擇是否加密。',
      '此操作無法復原。',
    ],
    cancelLabel: '取消',
    confirmLabel: '清除所有本機資料',
    confirmTone: 'warning',
  };
}
function buildMobileSelectionLabel(selection, state) {
  const tableIds = selection?.tableIds ?? [];
  const venueElementIds = selection?.venueElementIds ?? [];
  const count = tableIds.length + venueElementIds.length;
  if (count === 0) return '未選取';
  if (count > 1) return `${count} 個項目`;

  if (tableIds.length === 1) {
    return state.tables.find(table => table.id === tableIds[0])?.label ?? '桌次';
  }
  return (state.venueElements ?? []).find(element => element.id === venueElementIds[0])?.label || '場地物件';
}

function buildVenueDeleteConfirmConfig(element) {
  const label = String(element?.label ?? '').trim() || '未命名場地物件';
  return {
    kicker: '刪除場地物件',
    title: `確定要刪除「${label}」嗎？`,
    description: '刪除後會從座位圖與正式桌次圖輸出中移除此物件。',
    tone: 'warning',
    metrics: [
      { label: '物件', value: label },
      { label: '類型', value: element?.type ?? '自訂' },
    ],
    cancelLabel: '取消',
    confirmLabel: '刪除物件',
    confirmTone: 'danger',
  };
}

function buildTableDeleteConfirmConfig(table) {
  const tableLabel = String(table?.label ?? '未命名桌次').trim() || '未命名桌次';
  const guestCount = (table?.guestIds ?? []).filter(Boolean).length;
  const capacity = table?.seats ?? (table?.guestIds ?? []).length ?? 10;
  const hasGuests = guestCount > 0;

  return {
    kicker: '刪除桌次',
    title: `確定要刪除「${tableLabel}」嗎？`,
    description: hasGuests
      ? '此桌目前已有賓客。刪除桌次後，賓客會移回未分配名單，不會刪除賓客資料。'
      : '此桌目前沒有賓客，但刪除桌次仍需要確認。',
    tone: 'warning',
    metrics: [
      { label: '桌次', value: tableLabel },
      { label: '已安排', value: `${guestCount} 位` },
      { label: '容量', value: `${capacity} 位` },
    ],
    items: hasGuests
      ? [
        `這 ${guestCount} 位賓客會回到未分配名單。`,
        '賓客資料、同行資料與備註都會保留。',
        '桌次位置與此桌座位安排會從目前活動移除。',
      ]
      : [
        '空桌會從目前活動移除。',
        '此操作不會影響其他桌次或賓客資料。',
      ],
    cancelLabel: '取消刪除',
    confirmLabel: '刪除此桌',
    confirmTone: 'warning',
  };
}

function buildEventDeleteConfirmConfig(event, eventCount) {
  const eventName = event?.name ?? '未命名活動';
  return {
    kicker: '刪除活動',
    title: `確定要刪除「${eventName}」嗎？`,
    description: eventCount <= 1
      ? '這是目前唯一的活動。刪除後會自動建立一個新的空白活動。'
      : '刪除後會從此瀏覽器移除此活動的賓客、桌次、群組與座位圖資料。',
    tone: 'warning',
    metrics: [
      { label: '活動', value: eventName },
      { label: '活動日期', value: event?.eventDate || '未設定' },
      { label: '最後更新', value: formatSnapshotDate(event?.updatedAt) },
      { label: '其他活動', value: String(Math.max(eventCount - 1, 0)) },
    ],
    items: [
      '此操作只會刪除此瀏覽器的本機活動資料。',
      '此活動自動保留的還原點也會一併刪除。',
      '若尚未匯出完整備份，刪除後無法從本工具復原。',
    ],
    details: [
      '需要保留資料時，請先取消並匯出備份。',
    ],
    cancelLabel: '取消刪除',
    confirmLabel: '刪除活動',
    confirmTone: 'warning',
  };
}

function formatSnapshotDate(iso) {
  if (!iso) return '未知';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '未知';
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
