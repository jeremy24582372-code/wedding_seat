import { useCallback, useEffect, useRef, useState } from 'react';
import { useGuestDragAndDrop } from './useGuestDragAndDrop';
import { useLockedSeatMoves } from './useLockedSeatMoves';
import { useUndoRedo } from './useUndoRedo';
import { findGuestSeat } from '../utils/dndDrop';
import { getHistoryShortcut, isHistoryShortcutBlocked } from '../utils/historyShortcut';

export function useSeatInteractions({
  state,
  latestRef,
  storageReady,
  loadFailed,
  workspaceFloorPlan,
  updateFloorPlanSettings,
  restoreState,
  getGuestById,
  moveGuest,
  swapGuestsBetweenSeats,
  reorderUnassignedGuest,
  requestConfirm,
  toast,
  isMobileWorkspace,
  closeMobileWorkspace,
  setActiveTab,
  setMobilePanel,
  setPoolCollapsed,
}) {
  const {
    capture,
    clearHistory,
    undo,
    redo,
    canUndo,
    canRedo,
    importSummary,
    recordImportSummary,
  } = useUndoRedo();

  // Capture state snapshot after each mutation (debounced via state change)
  useEffect(() => {
    if (storageReady && !loadFailed) {
      capture(state, { floorPlanSettings: workspaceFloorPlan });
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
    workspaceFloorPlan,
    capture,
    storageReady,
    loadFailed,
  ]);

  const restoreHistorySnapshot = useCallback((snapshot) => {
    if (!snapshot?.appState) return false;
    restoreState({
      ...latestRef.current.state,
      // A snapshot from before a large import has no mark, so the current one must go.
      largeImport: undefined,
      ...snapshot.appState,
    });
    if (snapshot.floorPlanSettings) {
      // Only the canvas size is in history; the current view settings stay.
      updateFloorPlanSettings(current => ({ ...current, ...snapshot.floorPlanSettings }));
    }
    return true;
  }, [latestRef, restoreState, updateFloorPlanSettings]);

  const handleUndo = useCallback(() => {
    const snapshot = undo();
    if (restoreHistorySnapshot(snapshot)) toast.success('已撤銷');
  }, [restoreHistorySnapshot, toast, undo]);

  const handleRedo = useCallback(() => {
    const snapshot = redo();
    if (restoreHistorySnapshot(snapshot)) toast.success('已重做');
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

  // Search results and conflict links point at a seat, a table or an unassigned guest.
  const [locateRequest, setLocateRequest] = useState(null);
  const locateNonceRef = useRef(0);

  const handleLocate = useCallback(({ guestId = null, tableId = null }) => {
    const seatedAt = guestId ? latestRef.current.state.tables.find(table => table.guestIds.includes(guestId)) : null;
    closeMobileWorkspace();
    setActiveTab('seating');
    if (guestId && !seatedAt) {
      setPoolCollapsed(false);
      setMobilePanel('guests');
    }
    locateNonceRef.current += 1;
    setLocateRequest({ guestId, tableId: seatedAt?.id ?? tableId, nonce: locateNonceRef.current });
  }, [closeMobileWorkspace, latestRef, setActiveTab, setMobilePanel, setPoolCollapsed]);

  const triggerLocate = useCallback((guestId, tableId) => {
    locateNonceRef.current += 1;
    setLocateRequest({ guestId, tableId, nonce: locateNonceRef.current });
  }, []);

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

  const clearSeatOverlays = useCallback(() => {
    setSeatMenu(null);
    setMovingGuestId(null);
    setLocateRequest(null);
  }, []);

  const { moveGuestWithLockPrompt, swapGuestsWithLockPrompt } = useLockedSeatMoves({
    state,
    getGuestById,
    moveGuest,
    swapGuestsBetweenSeats,
    requestConfirm,
    toast,
  });

  // Every way of taking a guest off a seat goes through here, so each can be put back.
  const moveGuestWithUndoOffer = useCallback(async (guestId, targetTableId, seatIndex = null, { focusUndo = false } = {}) => {
    const currentSnapshot = latestRef.current;
    const from = targetTableId === null ? findGuestSeat(currentSnapshot.state.tables, guestId) : null;
    const eventId = currentSnapshot.eventId;
    const result = await moveGuestWithLockPrompt(guestId, targetTableId, seatIndex);
    if (!from || !result?.success) return result;

    const name = currentSnapshot.state.guests.find(item => item.id === guestId)?.name ?? '賓客';
    const table = currentSnapshot.state.tables.find(item => item.id === from.tableId);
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
  }, [latestRef, moveGuest, moveGuestWithLockPrompt, toast]);

  const handleMoveGuestOut = useCallback(
    (guestId) => moveGuestWithUndoOffer(guestId, null),
    [moveGuestWithUndoOffer]
  );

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

  return {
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
  };
}
