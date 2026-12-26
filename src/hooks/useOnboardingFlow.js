import { useCallback, useEffect, useRef, useState } from 'react';
import { floorExportModule, onboardingModule, useLazyModule } from '../utils/lazyModule';
import {
  claimOnboardingIntent,
  createOnboardingIntent,
  createOnboardingResult,
  ONBOARDING_STORAGE_KEY,
} from '../utils/onboardingCoordinator';

export function useOnboardingFlow({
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
}) {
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

  useEffect(() => {
    onboardingActiveRef.current = onboardingActive;
  }, [onboardingActive, onboardingActiveRef]);

  const onboarding = useLazyModule(onboardingModule, onboardingActive);

  // The tour goes on to the floor export; preload it while onboarding is active.
  useEffect(() => {
    if (onboardingActive) floorExportModule.preload();
  }, [onboardingActive]);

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
  }, [onboardingActiveRef]);

  const notifyOnboardingBackupComplete = useCallback(() => {
    const pendingIntent = onboardingPendingBackupRef.current;
    if (pendingIntent) {
      onboardingPendingBackupRef.current = null;
      reportOnboardingResult(createOnboardingResult(pendingIntent, 'success'));
    }
  }, [reportOnboardingResult]);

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
  }, [
    createIntent,
    eventManagerRef,
    floorExportRef,
    isMobileWorkspace,
    setActiveTab,
    setEditingGuest,
    setFloorExportMode,
    setMobileExportDialogOpen,
    setMobileImportDialogOpen,
    setMobilePanel,
    setShowAddGuest,
    setShowCanvasSettings,
    setShowImportGuests,
    toolbarRef,
  ]);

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
      void handleUseExampleRef.current?.({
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
        exportOutcome = exportPortableSnapshotRef.current?.();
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
    eventManagerRef,
    exportPortableSnapshotRef,
    floorExportRef,
    handleUseExampleRef,
    isMobileWorkspace,
    reportIntent,
    setActiveTab,
    setFloorExportMode,
    setMobileExportDialogOpen,
    setMobilePanel,
    toolbarRef,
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
  }, [
    createIntent,
    eventManagerRef,
    floorExportRef,
    isMobileWorkspace,
    setActiveTab,
    setFloorExportMode,
    setMobileExportDialogOpen,
    setMobilePanel,
    toolbarRef,
  ]);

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
  }, [
    confirmConfig,
    createIntent,
    eventManagerRef,
    floorExportRef,
    onboardingActiveRef,
    resolveConfirm,
    setEditingGuest,
    setFloorExportMode,
    setMobileExportDialogOpen,
    setMobileImportDialogOpen,
    setMobilePanel,
    setShowAddGuest,
    setShowCanvasSettings,
    setShowImportGuests,
    toolbarRef,
  ]);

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
  }, [
    confirmConfig,
    onboardingActiveRef,
    resolveConfirm,
    setActiveTab,
    setEditingGuest,
    setFloorExportMode,
    setMobileExportDialogOpen,
    setMobileImportDialogOpen,
    setMobilePanel,
    setShowAddGuest,
    setShowCanvasSettings,
    setShowImportGuests,
  ]);

  return {
    onboarding,
    onboardingActive,
    setOnboardingActive,
    onboardingRunId,
    onboardingStepId,
    onboardingResult,
    reportOnboardingResult,
    notifyOnboardingBackupComplete,
    prepareOnboardingStep,
    executeOnboardingStep,
    reverseOnboardingStep,
    startOnboarding,
    finishOnboarding,
  };
}
