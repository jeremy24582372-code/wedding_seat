import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { moveGuestByDropTarget, resolveActiveGuestId, resolveDropTarget } from '../utils/dndDrop';
import { createCenterOnPointerModifier } from '../utils/dndOverlay';

export function useGuestDragAndDrop({
  state,
  getGuestById,
  moveGuestWithLockPrompt,
  swapGuestsWithLockPrompt,
  reorderUnassignedGuest,
  toast,
}) {
  const [activeGuestId, setActiveGuestId] = useState(null);
  const activeGuestIdRef = useRef(null);
  const activeGuest = useMemo(
    () => activeGuestId ? getGuestById(activeGuestId) : null,
    [activeGuestId, getGuestById]
  );
  const lastPointer = useMemo(() => ({ current: { x: 0, y: 0 } }), []);

  useEffect(() => {
    const track = (event) => {
      lastPointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('pointerup', track, { passive: true });
    return () => {
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerup', track);
    };
  }, [lastPointer]);

  // Modifier array for DragOverlay — keeps ghost centred on cursor
  const dragOverlayModifiers = useMemo(
    () => [createCenterOnPointerModifier(lastPointer)],
    [lastPointer]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const handleDragStart = useCallback(({ active }) => {
    const guestId = resolveActiveGuestId({ active, tables: state.tables });
    activeGuestIdRef.current = guestId;
    setActiveGuestId(guestId);
  }, [state.tables]);

  const handleDragEnd = useCallback(async ({ active, over }) => {
    const guestId = activeGuestIdRef.current ?? resolveActiveGuestId({ active, tables: state.tables });
    activeGuestIdRef.current = null;
    setActiveGuestId(null);

    const dropTarget = resolveDropTarget({
      over,
      pointer: lastPointer.current,
      elementsFromPoint: document.elementsFromPoint.bind(document),
    });

    await moveGuestByDropTarget({
      guestId,
      dropTarget,
      tables: state.tables,
      moveGuest: moveGuestWithLockPrompt,
      swapGuests: swapGuestsWithLockPrompt,
      reorderUnassignedGuest,
      toast,
    });
  }, [lastPointer, moveGuestWithLockPrompt, reorderUnassignedGuest, state.tables, swapGuestsWithLockPrompt, toast]);

  const handleDragCancel = useCallback(() => {
    activeGuestIdRef.current = null;
    setActiveGuestId(null);
  }, []);

  return {
    activeGuest,
    sensors,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
    dragOverlayModifiers,
  };
}
