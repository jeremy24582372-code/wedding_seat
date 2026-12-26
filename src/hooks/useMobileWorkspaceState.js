import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';
import { useMobileWorkspaceMode } from './useMobileWorkspaceMode';

export function useMobileWorkspaceState({
  tablesLocked,
  updateFloorPlanSettings,
  preloadExportTools,
}) {
  const [mobilePanel, setMobilePanel] = useState('canvas');
  const [mobileSelection, setMobileSelection] = useState({ tableIds: [], venueElementIds: [] });
  const [mobileImportDialogOpen, setMobileImportDialogOpen] = useState(false);
  const [mobileExportDialogOpen, setMobileExportDialogOpen] = useState(false);
  const [tableLockVersion, setTableLockVersion] = useState(0);
  const [poolCollapsed, setPoolCollapsed] = useState(false);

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

  useEffect(() => {
    if (mobileExportDialogOpen) preloadExportTools();
  }, [mobileExportDialogOpen, preloadExportTools]);

  const previousTablesLockedRef = useRef(tablesLocked);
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

  return {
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
  };
}
