import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DndContext, DragOverlay, MeasuringStrategy } from '@dnd-kit/core';

import './App.css';
// Keep lazy modal stylesheets in the initial CSS bundle so cascade order never shifts.
import './components/FloorDesignExportModal.css';
import './components/OnboardingOverlay.css';

import AppLoadingShell from './components/AppLoadingShell';
import AppModals from './components/AppModals';
import AppShell from './components/AppShell';
import DashboardHome from './components/DashboardHome';
import DragGuestToken from './components/DragGuestToken';
import EventManager from './components/EventManager';
import FloorPlan from './components/FloorPlan';
import GroupManager from './components/GroupManager';
import GuestDashboard from './components/GuestDashboard';
import MobileObjectInspector from './components/MobileObjectInspector';
import MobileWorkspace, { MobileSheetHeader } from './components/MobileWorkspace';
import SwUpdateBanner from './components/SwUpdateBanner';
import Toolbar from './components/Toolbar';
import UnassignedPool from './components/UnassignedPool';

import { useAutoSeatFlow } from './hooks/useAutoSeatFlow';
import { useBackupFlow } from './hooks/useBackupFlow';
import { useConfirmDialog } from './hooks/useConfirmDialog';
import { useEventActions } from './hooks/useEventActions';
import { useGoogleSheets } from './hooks/useGoogleSheets';
import { useGuestImportFlow } from './hooks/useGuestImportFlow';
import { useMobileWorkspaceState } from './hooks/useMobileWorkspaceState';
import { useOnboardingFlow } from './hooks/useOnboardingFlow';
import { useSeatInteractions } from './hooks/useSeatInteractions';
import { useSeatingState } from './hooks/useSeatingState';
import { useServiceWorkerUpdate } from './hooks/useServiceWorkerUpdate';
import { useToast } from './hooks/useToast';
import { useWorkspaceSettings } from './hooks/useWorkspaceSettings';

import { buildMobileSelectionLabel } from './utils/appConfirmConfigs';
import { hasMeaningfulActivityData } from './utils/backupReminder';
import { createDndAnnouncements, dndScreenReaderInstructions } from './utils/dndAnnouncements';
import { createEventStorage } from './utils/eventSettings';
import { guestCollisionDetection } from './utils/guestCollisionDetection';
import { floorExportModule, useLazyModule, xlsxModule } from './utils/lazyModule';

const EMPTY_OBJECT = {};
const EMPTY_ARRAY = [];
const DND_MEASURING = {
  droppable: { strategy: MeasuringStrategy.BeforeDragging },
};

export default function App() {
  const seating = useSeatingState();
  const {
    state,
    events,
    currentEvent,
    storageReady,
    storageStatus,
    stats,
    getGuestById,
    addGuest,
    updateGuest,
    removeGuest,
    batchMoveGuests,
    addTable,
    renameTable,
    updateTableSettings,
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
    reorderCanvasLayer,
    reorderCanvasLayerToIndex,
    saveNow,
    saveFailure,
    dismissSaveFailure,
    loadFailed,
    conflict,
    hasUnsavedChanges,
    backup,
  } = seating;

  const latestRef = useRef({ state, eventId: currentEvent?.id });
  useEffect(() => {
    latestRef.current = { state, eventId: currentEvent?.id };
  }, [currentEvent?.id, state]);

  const {
    workspaceSettings,
    reloadWorkspaceSettings,
    updateFloorPlanSettings,
    updateFloorDesignExportSettings,
    updateCoupleNames,
  } = useWorkspaceSettings(currentEvent, { readOnly: Boolean(conflict) });
  const eventStorage = useMemo(() => createEventStorage(currentEvent?.id), [currentEvent?.id]);

  const { fetchGuests, loading: importLoading } = useGoogleSheets();
  const { toasts, toast, removeDismissed, hold: holdToast, release: releaseToast } = useToast();
  const { requestConfirm, confirmConfig, resolveConfirm } = useConfirmDialog();

  const eventManagerRef = useRef(null);
  const toolbarRef = useRef(null);
  const floorExportRef = useRef(null);
  const snapshotFileInputRef = useRef(null);
  const onboardingActiveRef = useRef(false);
  const handleUseExampleRef = useRef(null);
  const exportPortableSnapshotRef = useRef(null);

  const [showAddGuest, setShowAddGuest] = useState(false);
  const [showImportGuests, setShowImportGuests] = useState(false);
  const [editingGuest, setEditingGuest] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [floorExportMode, setFloorExportMode] = useState(null);
  const [showCanvasSettings, setShowCanvasSettings] = useState(false);

  const preloadExportTools = useCallback(() => {
    xlsxModule.preload();
    floorExportModule.preload();
  }, []);
  const floorExport = useLazyModule(floorExportModule, Boolean(floorExportMode));
  const tablesLocked = workspaceSettings.floorPlan.tablesLocked;

  const {
    mobilePanel,
    setMobilePanel,
    mobileSelection,
    setMobileSelection,
    mobileImportDialogOpen,
    setMobileImportDialogOpen,
    mobileExportDialogOpen,
    setMobileExportDialogOpen,
    closeMobileWorkspace,
    openMobileImportDialog,
    openMobileExportDialog,
    isMobileWorkspace,
    isCompactToolbar,
    tableLockVersion,
    toggleTablesLocked,
    poolCollapsed,
    setPoolCollapsed,
  } = useMobileWorkspaceState({
    tablesLocked,
    updateFloorPlanSettings,
    preloadExportTools,
  });

  const {
    clearHistory,
    canUndo,
    canRedo,
    importSummary,
    recordImportSummary,
    handleUndo,
    handleRedo,
    locateRequest,
    handleLocate,
    triggerLocate,
    seatMenu,
    setSeatMenu,
    movingGuestId,
    setMovingGuestId,
    openSeatMenu,
    closeSeatMenu,
    clearSeatOverlays,
    moveGuestWithLockPrompt,
    swapGuestsWithLockPrompt,
    moveGuestWithUndoOffer,
    handleMoveGuestOut,
    activeGuest,
    sensors,
    handleGuestDragStart,
    handleDragEnd,
    handleDragCancel,
    dragOverlayModifiers,
  } = useSeatInteractions({
    state,
    latestRef,
    storageReady,
    loadFailed,
    workspaceFloorPlan: workspaceSettings.floorPlan,
    updateFloorPlanSettings,
    restoreState: seating.restoreState,
    getGuestById,
    moveGuest: seating.moveGuest,
    swapGuestsBetweenSeats: seating.swapGuestsBetweenSeats,
    reorderUnassignedGuest: seating.reorderUnassignedGuest,
    requestConfirm,
    toast,
    isMobileWorkspace,
    closeMobileWorkspace,
    setActiveTab,
    setMobilePanel,
    setPoolCollapsed,
  });

  const onboardingFlow = useOnboardingFlow({
    onboardingActiveRef,
    eventManagerRef,
    toolbarRef,
    floorExportRef,
    isMobileWorkspace,
    confirmConfig,
    resolveConfirm,
    setActiveTab,
    setMobilePanel,
    setMobileImportDialogOpen,
    setMobileExportDialogOpen,
    setFloorExportMode,
    setShowAddGuest,
    setShowImportGuests,
    setEditingGuest,
    setShowCanvasSettings,
    handleUseExampleRef,
    exportPortableSnapshotRef,
  });

  const backupFlow = useBackupFlow({
    snapshotFileInputRef,
    state,
    currentEvent,
    workspaceSettings,
    requestConfirm,
    toast,
    markBackedUp: seating.markBackedUp,
    getBackupBaseline: seating.getBackupBaseline,
    createRestorePoint: seating.createRestorePoint,
    readRestorePoint: seating.readRestorePoint,
    verifyStored: seating.verifyStored,
    replaceContent: seating.replaceContent,
    getEditBlockReason: seating.getEditBlockReason,
    createEvent: seating.createEvent,
    reloadWorkspaceSettings,
    clearHistory,
    setActiveTab,
    retryFailedSave: seating.retryFailedSave,
    dismissSaveFailure,
    loadLatestVersion: seating.loadLatestVersion,
    saveAsNewActivity: seating.saveAsNewActivity,
    onOnboardingBackupComplete: onboardingFlow.notifyOnboardingBackupComplete,
  });

  useEffect(() => {
    exportPortableSnapshotRef.current = backupFlow.exportPortableSnapshot;
  }, [backupFlow.exportPortableSnapshot]);

  const eventActions = useEventActions({
    state,
    events,
    currentEvent,
    latestRef,
    loadFailed,
    tablesLocked,
    workspaceSettings,
    onboardingActiveRef,
    createEvent: seating.createEvent,
    updateEvent: seating.updateEvent,
    switchEvent: seating.switchEvent,
    duplicateEvent: seating.duplicateEvent,
    deleteEvent: seating.deleteEvent,
    clearAllLocalData: seating.clearAllLocalData,
    resetAll: seating.resetAll,
    addGuest,
    removeTable: seating.removeTable,
    removeVenueElement: seating.removeVenueElement,
    getEditBlockReason: seating.getEditBlockReason,
    keepRestorePoint: backupFlow.keepRestorePoint,
    clearHistory,
    setActiveTab,
    requestConfirm,
    toast,
  });

  useEffect(() => {
    handleUseExampleRef.current = eventActions.handleUseExample;
  }, [eventActions.handleUseExample]);

  const handlePlannerTabChange = useCallback((nextTab) => {
    clearSeatOverlays();
    closeMobileWorkspace();
    setActiveTab(nextTab);
  }, [clearSeatOverlays, closeMobileWorkspace]);

  const handleOpenEdit = useCallback((guest) => setEditingGuest(guest), []);
  const handleCloseEdit = useCallback(() => setEditingGuest(null), []);
  const handleOpenImportGuests = useCallback(() => setShowImportGuests(true), []);

  const { handleImportRows } = useGuestImportFlow({
    importGuests: seating.importGuests,
    onImported: recordImportSummary,
    toast,
    beforeImport: backupFlow.beforeGuestImport,
  });

  const autoSeat = useAutoSeatFlow({
    state,
    applyAutoSeatPlan: seating.applyAutoSeatPlan,
    setActiveTab,
    toast,
  });

  const swUpdate = useServiceWorkerUpdate();
  const handleApplySwUpdate = useCallback(() => swUpdate.applyUpdate(async () => {
    if (conflict || loadFailed || saveFailure) {
      return {
        ok: false,
        reason: 'storage-blocked',
        message: '目前有未解決的儲存衝突或本機儲存錯誤，請先處理或匯出備份後再更新。',
      };
    }
    if (hasUnsavedChanges) {
      await saveNow();
    }
    return { ok: true };
  }, (message) => {
    toast.error(message);
  }), [conflict, hasUnsavedChanges, loadFailed, saveFailure, saveNow, swUpdate, toast]);

  const dndAccessibility = useMemo(() => ({
    announcements: createDndAnnouncements(state),
    screenReaderInstructions: dndScreenReaderInstructions,
  }), [state]);

  if (!storageReady) {
    return <AppLoadingShell />;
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
        onChange={backupFlow.handleSnapshotFileChange}
        aria-label="匯入備份"
        hidden
      />

      {/* Main DnD context — manages GUEST drag-and-drop only */}
      <DndContext
        sensors={sensors}
        accessibility={dndAccessibility}
        collisionDetection={guestCollisionDetection}
        measuring={DND_MEASURING}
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
          onRetrySave={backupFlow.handleRetrySaveFailure}
          onDismissSaveFailure={dismissSaveFailure}
          loadFailed={loadFailed}
          conflict={conflict}
          hasUnsavedChanges={hasUnsavedChanges}
          onLoadLatestVersion={backupFlow.handleLoadLatestVersion}
          onSaveAsNewActivity={backupFlow.handleSaveAsNewActivity}
          onClearAllLocalData={eventActions.handleClearAllLocalData}
          isOnboardingActive={onboardingFlow.onboardingActive}
          onStartOnboarding={onboardingFlow.startOnboarding}
          onSkipOnboarding={onboardingFlow.finishOnboarding}
          updateBanner={(
            <SwUpdateBanner
              visible={swUpdate.updateAvailable}
              source={swUpdate.updateSource}
              updating={swUpdate.updating}
              onApplyUpdate={handleApplySwUpdate}
              onDismiss={swUpdate.dismissUpdate}
            />
          )}
        >
          {activeTab === 'overview' && (
            <EventManager
              ref={eventManagerRef}
              events={events}
              currentEvent={currentEvent}
              onCreateEvent={eventActions.handleCreateEvent}
              onUpdateEvent={eventActions.handleUpdateEvent}
              onSwitchEvent={eventActions.handleSwitchEvent}
              onDuplicateEvent={eventActions.handleDuplicateEvent}
              onDeleteEvent={eventActions.handleDeleteEvent}
              onOnboardingResult={onboardingFlow.reportOnboardingResult}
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
              onRestorePoint={backupFlow.handleRestorePoint}
              importLoading={importLoading}
              coupleNames={workspaceSettings.coupleNames}
              onCoupleNamesChange={updateCoupleNames}
              onImport={handleOpenImportGuests}
              onOpenAddGuest={() => setShowAddGuest(true)}
              onCreateTemplateEvent={eventActions.handleCreateTemplateEvent}
              onGoToSeats={() => setActiveTab('seating')}
              onExportPortableSnapshot={backupFlow.exportPortableSnapshot}
              onImportPortableSnapshot={backupFlow.handleOpenSnapshotImport}
              onClearCurrentEvent={eventActions.handleClearCurrentEvent}
              onClearAllLocalData={eventActions.handleClearAllLocalData}
              onExportPDF={backupFlow.exportPDF}
              onExportReceptionList={backupFlow.exportReceptionList}
              onExportCateringList={backupFlow.exportCateringList}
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
              onDuplicateGuest={eventActions.handleDuplicateGuest}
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
              className={`planner-workspace seating-workspace${activeGuest ? ' seating-workspace--dragging' : ''}${onboardingFlow.onboardingActive ? ' seating-workspace--onboarding' : ''}`}
              data-mobile-panel={isMobileWorkspace ? mobilePanel : 'canvas'}
              data-onboarding-step={onboardingFlow.onboardingStepId ?? undefined}
            >
              {/* Single Toolbar instance */}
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
                  onUseExample={() => eventActions.handleUseExample({
                    skipConfirm: onboardingFlow.onboardingActive,
                    preserveCoupleNames: onboardingFlow.onboardingActive,
                  })}
                  onAddTable={addTable}
                  addTableDisabled={tablesLocked}
                  addTableDisabledReason="桌子已鎖定"
                  onOpenAddGuest={() => setShowAddGuest(true)}
                  onOpenAutoSeat={autoSeat.handleOpenAutoSeat}
                  onOpenCanvasSettings={() => setShowCanvasSettings(true)}
                  onCreateVenueElement={createVenueElement}
                  onExportJSON={backupFlow.exportJSON}
                  onExportPortableSnapshot={backupFlow.exportPortableSnapshot}
                  onImportPortableSnapshot={backupFlow.handleOpenSnapshotImport}
                  onExportCSV={backupFlow.exportCSV}
                  onExportPDF={backupFlow.exportPDF}
                  onExportReceptionList={backupFlow.exportReceptionList}
                  onExportCateringList={backupFlow.exportCateringList}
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
                  onOnboardingResult={onboardingFlow.reportOnboardingResult}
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

              <div className="app-layout seating-workspace__layout">
                {/* Single UnassignedPool instance */}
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
                    guestGroups={state.guestGroups ?? EMPTY_ARRAY}
                    lockedAssignments={state.lockedAssignments ?? EMPTY_OBJECT}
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

                {/* Single FloorPlan instance */}
                <main
                  className="app-main"
                  id="tables-area"
                  inert={isMobileWorkspace && mobilePanel !== 'canvas' ? true : undefined}
                >
                  {state.tables.length === 0 ? (
                    <div className="app-empty-tables">
                      <p>尚無桌次</p>
                      <button className="btn btn-primary" onClick={addTable}>
                        新增第一張桌
                      </button>
                    </div>
                  ) : (
                    <FloorPlan
                      tables={state.tables}
                      guests={state.guests}
                      positions={state.tablePositions ?? EMPTY_OBJECT}
                      venueElements={state.venueElements ?? EMPTY_ARRAY}
                      canvasLayerOrder={state.canvasLayerOrder ?? EMPTY_ARRAY}
                      onUpdatePosition={updateTablePosition}
                      onMoveOut={handleMoveGuestOut}
                      onOpenSeatMenu={openSeatMenu}
                      onRename={renameTable}
                      onRemove={eventActions.handleRemoveTableRequest}
                      onEdit={handleOpenEdit}
                      onDelete={removeGuest}
                      onUpdateTableSettings={updateTableSettings}
                      onCreateVenueElement={createVenueElement}
                      onUpdateVenueElement={updateVenueElement}
                      onDuplicateVenueElement={duplicateVenueElement}
                      onRemoveVenueElement={eventActions.handleRemoveVenueElementRequest}
                      onReorderCanvasLayer={reorderCanvasLayer}
                      onReorderCanvasLayerToIndex={reorderCanvasLayerToIndex}
                      onUndo={handleUndo}
                      onRedo={handleRedo}
                      canUndo={canUndo}
                      canRedo={canRedo}
                      lockedAssignments={state.lockedAssignments ?? EMPTY_OBJECT}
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
                  positions={state.tablePositions ?? EMPTY_OBJECT}
                  venueElements={state.venueElements ?? EMPTY_ARRAY}
                  canvasLayerOrder={state.canvasLayerOrder ?? EMPTY_ARRAY}
                  tablesLocked={tablesLocked}
                  onRenameTable={renameTable}
                  onUpdateTablePosition={updateTablePosition}
                  onUpdateTableSettings={updateTableSettings}
                  onRemoveTable={eventActions.handleRemoveTableRequest}
                  onToggleTablesLocked={toggleTablesLocked}
                  onUpdateVenueElement={updateVenueElement}
                  onDuplicateVenueElement={duplicateVenueElement}
                  onRemoveVenueElement={eventActions.handleRemoveVenueElementRequest}
                  onReorderCanvasLayer={reorderCanvasLayer}
                />
              </section>

              <MobileWorkspace
                activePanel={isMobileWorkspace ? mobilePanel : 'canvas'}
                suppressed={onboardingFlow.onboardingActive && activeTab === 'seating'}
                onPanelChange={setMobilePanel}
                unassignedCount={stats.unassignedSeats}
                selectionLabel={buildMobileSelectionLabel(mobileSelection, state)}
              />
            </div>
          )}
        </AppShell>

        <DragOverlay adjustScale={false} modifiers={dragOverlayModifiers} dropAnimation={null}>
          {activeGuest ? (
            <DragGuestToken
              guest={activeGuest}
              locked={Boolean(state.lockedAssignments?.[activeGuest.id])}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <AppModals
        state={state}
        currentEvent={currentEvent}
        workspaceSettings={workspaceSettings}
        eventStorage={eventStorage}
        isMobileWorkspace={isMobileWorkspace}
        showAddGuest={showAddGuest}
        onCloseAddGuest={() => setShowAddGuest(false)}
        onAddGuest={addGuest}
        editingGuest={editingGuest}
        onUpdateGuest={updateGuest}
        onCloseEditGuest={handleCloseEdit}
        showImportGuests={showImportGuests}
        importLoading={importLoading}
        onImportPaste={handleImportRows}
        onFetchSheets={fetchGuests}
        onCloseImportGuests={() => setShowImportGuests(false)}
        showAutoSeatRules={autoSeat.showAutoSeatRules}
        autoSeatPreview={autoSeat.autoSeatPreview}
        onPreviewAutoSeat={autoSeat.handleCreateAutoSeatPreview}
        onApplyAutoSeat={autoSeat.handleApplyAutoSeatPreview}
        onDraftChangeAutoSeat={autoSeat.clearAutoSeatPreview}
        onCloseAutoSeat={autoSeat.handleCloseAutoSeat}
        floorExportMode={floorExportMode}
        floorExport={floorExport}
        floorExportRef={floorExportRef}
        onUpdateFloorDesignExportSettings={updateFloorDesignExportSettings}
        onCloseFloorExport={() => setFloorExportMode(null)}
        onSetFloorExportMode={setFloorExportMode}
        showCanvasSettings={showCanvasSettings}
        onUpdateFloorPlanSettings={updateFloorPlanSettings}
        onCloseCanvasSettings={() => setShowCanvasSettings(false)}
        mobileImportDialogOpen={mobileImportDialogOpen}
        onCloseMobileImportDialog={() => setMobileImportDialogOpen(false)}
        onImportPortableSnapshot={backupFlow.handleOpenSnapshotImport}
        mobileExportDialogOpen={mobileExportDialogOpen}
        onCloseMobileExportDialog={() => setMobileExportDialogOpen(false)}
        exportJSON={backupFlow.exportJSON}
        exportCSV={backupFlow.exportCSV}
        exportPDF={backupFlow.exportPDF}
        exportReceptionList={backupFlow.exportReceptionList}
        exportCateringList={backupFlow.exportCateringList}
        exportPortableSnapshot={backupFlow.exportPortableSnapshot}
        toasts={toasts}
        onDismissToast={toast.dismiss}
        onDismissedToast={removeDismissed}
        onHoldToast={holdToast}
        onReleaseToast={releaseToast}
        confirmConfig={confirmConfig}
        resolveConfirm={resolveConfirm}
        seatMenu={seatMenu}
        movingGuestId={movingGuestId}
        getGuestById={getGuestById}
        onCloseSeatMenu={closeSeatMenu}
        onStartMovingGuest={setMovingGuestId}
        onCancelMovingGuest={() => setMovingGuestId(null)}
        onRemoveSeatWithUndo={(guestId) => {
          setSeatMenu(null);
          moveGuestWithUndoOffer(guestId, null, null, { focusUndo: true });
        }}
        onEditSeatGuest={handleOpenEdit}
        onToggleGuestLock={toggleGuestLock}
        onDeleteSeatGuest={(guestId) => {
          setSeatMenu(null);
          removeGuest(guestId);
        }}
        swapGuestsWithLockPrompt={swapGuestsWithLockPrompt}
        moveGuestWithLockPrompt={moveGuestWithLockPrompt}
        onLocateMovedGuest={triggerLocate}
        toast={toast}
        onboarding={onboardingFlow.onboarding}
        onboardingActive={onboardingFlow.onboardingActive}
        onboardingRunId={onboardingFlow.onboardingRunId}
        loadFailed={loadFailed}
        onCoupleNamesChange={updateCoupleNames}
        onPrepareOnboardingStep={onboardingFlow.prepareOnboardingStep}
        onExecuteOnboardingStep={onboardingFlow.executeOnboardingStep}
        onReverseOnboardingStep={onboardingFlow.reverseOnboardingStep}
        onFinishOnboarding={onboardingFlow.finishOnboarding}
        onDismissOnboardingLazy={() => onboardingFlow.setOnboardingActive(false)}
        onboardingResult={onboardingFlow.onboardingResult}
        reportOnboardingResult={onboardingFlow.reportOnboardingResult}
      />
    </>
  );
}
