import { useCallback } from 'react';

export function useLockedSeatMoves({
  state,
  getGuestById,
  moveGuest,
  swapGuestsBetweenSeats,
  requestConfirm,
  toast,
}) {
  const confirmLockedManualMove = useCallback(async (guestIds) => {
    const lockedGuests = guestIds
      .map(id => getGuestById(id))
      .filter(guest => guest && state.lockedAssignments?.[guest.id]);
    if (lockedGuests.length === 0) return true;

    const names = lockedGuests.map(guest => guest.name).join('、');
    if (typeof requestConfirm !== 'function') return true;

    return requestConfirm({
      kicker: '鎖定座位覆蓋',
      title: '這次操作會移動已鎖定的賓客',
      description: `「${names}」目前被標記為鎖定座位。`,
      tone: 'warning',
      items: [
        '取消後會保留目前座位，不會改動排座資料。',
        '仍要移動代表這次手動操作會覆蓋鎖定狀態，但不會解除鎖定標記。',
      ],
      details: [
        '鎖定座位主要保護自動排座流程；手動拖曳仍可在確認後覆蓋。',
      ],
      cancelLabel: '保留鎖定',
      confirmLabel: '仍要移動',
      confirmTone: 'warning',
    });
  }, [getGuestById, requestConfirm, state.lockedAssignments]);

  const moveGuestWithLockPrompt = useCallback(async (guestId, targetTableId, seatIndex = null) => {
    if (!await confirmLockedManualMove([guestId])) {
      toast.info('已保留鎖定座位');
      return { success: false, reason: '鎖定座位未移動' };
    }
    return moveGuest(guestId, targetTableId, seatIndex);
  }, [confirmLockedManualMove, moveGuest, toast]);

  const swapGuestsWithLockPrompt = useCallback(async (fromTableId, fromSeatIndex, toTableId, toSeatIndex) => {
    const fromGuestId = state.tables.find(table => table.id === fromTableId)?.guestIds?.[fromSeatIndex];
    const toGuestId = state.tables.find(table => table.id === toTableId)?.guestIds?.[toSeatIndex];
    if (!await confirmLockedManualMove([fromGuestId, toGuestId].filter(Boolean))) {
      toast.info('已保留鎖定座位');
      return { success: false, reason: '鎖定座位未交換' };
    }
    swapGuestsBetweenSeats(fromTableId, fromSeatIndex, toTableId, toSeatIndex);
    return { success: true };
  }, [confirmLockedManualMove, state.tables, swapGuestsBetweenSeats, toast]);

  return {
    moveGuestWithLockPrompt,
    swapGuestsWithLockPrompt,
  };
}
