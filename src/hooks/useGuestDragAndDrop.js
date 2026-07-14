import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import {
  moveGuestByDropTarget,
  resolveActiveGuestId,
  resolveDropPointer,
  resolveDropTarget,
} from '../utils/dndDrop';
import { createCenterOnPointerModifier } from '../utils/dndOverlay';
import { guestKeyboardCoordinates } from '../utils/guestKeyboardCoordinates';

export function useGuestDragAndDrop({
  state,
  getGuestById,
  moveGuestWithLockPrompt,
  swapGuestsWithLockPrompt,
  reorderUnassignedGuest,
  toast,
}) {
  const [activeGuestId, setActiveGuestId] = useState(null);
  const [dragInputMode, setDragInputMode] = useState(null);
  const activeGuestIdRef = useRef(null);
  const dragInputModeRef = useRef('pointer');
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
    useSensor(MouseSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: guestKeyboardCoordinates,
    })
  );

  const handleDragStart = useCallback(({ active, activatorEvent }) => {
    const guestId = resolveActiveGuestId({ active, tables: state.tables });
    const inputMode = activatorEvent?.type === 'keydown' ? 'keyboard' : 'pointer';
    activeGuestIdRef.current = guestId;
    dragInputModeRef.current = inputMode;
    setActiveGuestId(guestId);
    setDragInputMode(inputMode);
  }, [state.tables]);

  const handleDragEnd = useCallback(async ({ active, over }) => {
    const guestId = activeGuestIdRef.current ?? resolveActiveGuestId({ active, tables: state.tables });
    const inputMode = dragInputModeRef.current;
    activeGuestIdRef.current = null;
    dragInputModeRef.current = 'pointer';
    setActiveGuestId(null);
    setDragInputMode(null);

    const dropTarget = resolveDropTarget({
      over,
      pointer: resolveDropPointer({ inputMode, lastPointer: lastPointer.current }),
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
    dragInputModeRef.current = 'pointer';
    setActiveGuestId(null);
    setDragInputMode(null);
  }, []);

  return {
    activeGuest,
    sensors,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
    dragOverlayModifiers: dragInputMode === 'keyboard' ? [] : dragOverlayModifiers,
  };
}
