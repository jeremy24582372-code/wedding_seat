import AddGuestModal from './AddGuestModal';
import AutoSeatRulesModal from './AutoSeatRulesModal';
import CanvasSettingsModal from './CanvasSettingsModal';
import ConfirmDialog from './ConfirmDialog';
import ExportOptionsDialog from './ExportOptionsDialog';
import ImportGuestsModal from './ImportGuestsModal';
import ImportOptionsDialog from './ImportOptionsDialog';
import LazyStatus from './LazyStatus';
import SeatMenu from './SeatMenu';
import SeatMoveDialog from './SeatMoveDialog';
import ToastContainer from './Toast';
import { findGuestSeat } from '../utils/dndDrop';

export default function AppModals({
  state,
  currentEvent,
  workspaceSettings,
  eventStorage,
  isMobileWorkspace,
  showAddGuest,
  onCloseAddGuest,
  onAddGuest,
  editingGuest,
  onUpdateGuest,
  onCloseEditGuest,
  showImportGuests,
  importLoading,
  onImportPaste,
  onFetchSheets,
  onCloseImportGuests,
  showAutoSeatRules,
  autoSeatPreview,
  onPreviewAutoSeat,
  onApplyAutoSeat,
  onDraftChangeAutoSeat,
  onCloseAutoSeat,
  floorExportMode,
  floorExport,
  floorExportRef,
  onUpdateFloorDesignExportSettings,
  onCloseFloorExport,
  onSetFloorExportMode,
  showCanvasSettings,
  onUpdateFloorPlanSettings,
  onCloseCanvasSettings,
  mobileImportDialogOpen,
  onCloseMobileImportDialog,
  onImportPortableSnapshot,
  mobileExportDialogOpen,
  onCloseMobileExportDialog,
  exportJSON,
  exportCSV,
  exportPDF,
  exportReceptionList,
  exportCateringList,
  exportPortableSnapshot,
  toasts,
  onDismissToast,
  onDismissedToast,
  onHoldToast,
  onReleaseToast,
  confirmConfig,
  resolveConfirm,
  seatMenu,
  movingGuestId,
  getGuestById,
  onCloseSeatMenu,
  onStartMovingGuest,
  onCancelMovingGuest,
  onRemoveSeatWithUndo,
  onEditSeatGuest,
  onToggleGuestLock,
  onDeleteSeatGuest,
  swapGuestsWithLockPrompt,
  moveGuestWithLockPrompt,
  onLocateMovedGuest,
  toast,
  onboarding,
  onboardingActive,
  onboardingRunId,
  loadFailed,
  onCoupleNamesChange,
  onPrepareOnboardingStep,
  onExecuteOnboardingStep,
  onReverseOnboardingStep,
  onFinishOnboarding,
  onDismissOnboardingLazy,
  onboardingResult,
  reportOnboardingResult,
}) {
  const FloorDesignExportModal = floorExport.module?.default;
  const OnboardingOverlay = onboarding.module?.default;
  const seatMenuGuest = seatMenu ? getGuestById(seatMenu.guestId) : null;
  const movingGuest = movingGuestId ? getGuestById(movingGuestId) : null;

  return (
    <>
      {showAddGuest && (
        <AddGuestModal
          onAdd={onAddGuest}
          onClose={onCloseAddGuest}
        />
      )}

      {editingGuest && (
        <AddGuestModal
          initialGuest={editingGuest}
          onUpdate={onUpdateGuest}
          onClose={onCloseEditGuest}
        />
      )}

      {showImportGuests && (
        <ImportGuestsModal
          state={state}
          importLoading={importLoading}
          onImportPaste={onImportPaste}
          onFetchSheets={onFetchSheets}
          onClose={onCloseImportGuests}
        />
      )}

      {showAutoSeatRules && (
        <AutoSeatRulesModal
          initialRules={state.seatingRules}
          preview={autoSeatPreview}
          canvasWidth={workspaceSettings.floorPlan.canvasWidth}
          canvasHeight={workspaceSettings.floorPlan.canvasHeight}
          onPreview={onPreviewAutoSeat}
          onApply={onApplyAutoSeat}
          onDraftChange={onDraftChangeAutoSeat}
          onClose={onCloseAutoSeat}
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
          onSettingsChange={onUpdateFloorDesignExportSettings}
          onClose={onCloseFloorExport}
          onOnboardingResult={reportOnboardingResult}
        />
      )}

      {floorExportMode && !FloorDesignExportModal && (
        <LazyStatus
          label="桌次圖匯出"
          failed={floorExport.failed}
          stillFailing={floorExport.stillFailing}
          onRetry={floorExport.retry}
          onClose={onCloseFloorExport}
        />
      )}

      {showCanvasSettings && (
        <CanvasSettingsModal
          settings={workspaceSettings.floorPlan}
          onSettingsChange={onUpdateFloorPlanSettings}
          onClose={onCloseCanvasSettings}
        />
      )}

      {isMobileWorkspace && mobileImportDialogOpen && (
        <ImportOptionsDialog
          onClose={onCloseMobileImportDialog}
          onImportPortableSnapshot={onImportPortableSnapshot}
        />
      )}

      {isMobileWorkspace && mobileExportDialogOpen && (
        <ExportOptionsDialog
          onClose={onCloseMobileExportDialog}
          onExportJSON={exportJSON}
          onExportCSV={exportCSV}
          onExportPDF={exportPDF}
          onExportReceptionList={exportReceptionList}
          onExportCateringList={exportCateringList}
          onExportFloorPDF={() => onSetFloorExportMode('pdf')}
          onExportFloorDesignPNG={() => onSetFloorExportMode('png')}
          onExportFloorDesignSVG={() => onSetFloorExportMode('svg')}
          onExportPortableSnapshot={exportPortableSnapshot}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={onDismissToast}
        onDismissed={onDismissedToast}
        onHold={onHoldToast}
        onRelease={onReleaseToast}
      />

      {confirmConfig && (
        <ConfirmDialog
          config={confirmConfig}
          onCancel={() => resolveConfirm(false)}
          onSecondary={() => resolveConfirm('secondary')}
          onConfirm={() => resolveConfirm(true)}
        />
      )}

      {seatMenu && seatMenuGuest && (
        <SeatMenu
          guest={seatMenuGuest}
          locked={Boolean(state.lockedAssignments?.[seatMenu.guestId])}
          anchor={seatMenu.anchor}
          onClose={onCloseSeatMenu}
          onMove={() => {
            // Focus goes back to the seat first, so the dialog can return it there.
            onCloseSeatMenu();
            onStartMovingGuest(seatMenu.guestId);
          }}
          onRemove={() => {
            onRemoveSeatWithUndo(seatMenu.guestId);
          }}
          onEdit={() => {
            onCloseSeatMenu();
            onEditSeatGuest(seatMenuGuest);
          }}
          onToggleLock={() => {
            onCloseSeatMenu();
            onToggleGuestLock(seatMenu.guestId, !state.lockedAssignments?.[seatMenu.guestId]);
          }}
          onDelete={() => {
            onDeleteSeatGuest(seatMenu.guestId);
          }}
        />
      )}

      {movingGuestId && movingGuest && (
        <SeatMoveDialog
          guest={movingGuest}
          tables={state.tables}
          guests={state.guests}
          onClose={onCancelMovingGuest}
          onConfirm={async ({ tableId, seatIndex, occupied }) => {
            const from = findGuestSeat(state.tables, movingGuestId);
            onCancelMovingGuest();
            const result = occupied
              ? await swapGuestsWithLockPrompt(from.tableId, from.seatIndex, tableId, seatIndex)
              : await moveGuestWithLockPrompt(movingGuestId, tableId, seatIndex);
            if (!result?.success) {
              toast.warn(result?.reason ?? '座位未移動');
              return;
            }
            onLocateMovedGuest(movingGuestId, tableId);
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
          onCoupleNamesChange={onCoupleNamesChange}
          onPrepareStep={onPrepareOnboardingStep}
          onExecuteStep={onExecuteOnboardingStep}
          onReverseStep={onReverseOnboardingStep}
          onFinish={onFinishOnboarding}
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
          onClose={onDismissOnboardingLazy}
        />
      )}
    </>
  );
}
