import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampFloorPlanZoom,
  getAnchoredViewportScroll,
  getTouchDistance,
  getTouchMidpoint,
  isFloorPlanObjectTarget,
  resolveTouchGestureEnd,
} from '../utils/floorPlanTouch';

function toPoint(event) {
  return { x: event.clientX, y: event.clientY };
}

export function useFloorPlanTouchGestures({
  viewportRef,
  zoom,
  onPreviewZoom,
  onCommitZoom,
  onCancelZoom,
  onGestureStart,
}) {
  const pointerMapRef = useRef(new Map());
  const gestureRef = useRef(null);
  const scrollFrameRef = useRef(null);
  const pendingScrollRef = useRef(null);
  const [isTouchGestureActive, setIsTouchGestureActive] = useState(false);

  const cancelScheduledScroll = useCallback(() => {
    if (scrollFrameRef.current !== null) {
      cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
  }, []);

  const applyPendingScroll = useCallback(() => {
    const pendingScroll = pendingScrollRef.current;
    pendingScrollRef.current = null;
    if (!pendingScroll) return;
    pendingScroll.viewport.scrollTo({
      left: Math.max(0, pendingScroll.left),
      top: Math.max(0, pendingScroll.top),
    });
  }, []);

  const flushScheduledScroll = useCallback(() => {
    cancelScheduledScroll();
    applyPendingScroll();
  }, [applyPendingScroll, cancelScheduledScroll]);

  const finishGesture = useCallback(() => {
    cancelScheduledScroll();
    pendingScrollRef.current = null;
    const viewport = viewportRef.current;
    if (viewport) {
      pointerMapRef.current.forEach((_, pointerId) => {
        if (viewport.hasPointerCapture?.(pointerId)) viewport.releasePointerCapture?.(pointerId);
      });
    }
    pointerMapRef.current.clear();
    gestureRef.current = null;
    setIsTouchGestureActive(false);
  }, [cancelScheduledScroll, viewportRef]);

  const startPinch = useCallback(() => {
    const viewport = viewportRef.current;
    const points = [...pointerMapRef.current.values()];
    if (!viewport || points.length < 2) return;

    const midpoint = getTouchMidpoint(points[0], points[1]);
    const viewportRect = viewport.getBoundingClientRect();
    gestureRef.current = {
      mode: 'pinch',
      startDistance: Math.max(1, getTouchDistance(points[0], points[1])),
      startZoom: zoom,
      lastZoom: zoom,
      startScroll: {
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
      },
      anchorCanvas: {
        x: (midpoint.x - viewportRect.left + viewport.scrollLeft) / zoom,
        y: (midpoint.y - viewportRect.top + viewport.scrollTop) / zoom,
      },
    };
    setIsTouchGestureActive(true);
  }, [viewportRef, zoom]);

  const handlePointerDownCapture = useCallback((event) => {
    if (event.pointerType !== 'touch') return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    pointerMapRef.current.set(event.pointerId, toPoint(event));
    if (pointerMapRef.current.size >= 2) {
      pointerMapRef.current.forEach((_, pointerId) => viewport.setPointerCapture?.(pointerId));
      onGestureStart?.();
      startPinch();
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (isFloorPlanObjectTarget(event.target)) {
      gestureRef.current = { mode: 'object', pointerId: event.pointerId };
      return;
    }

    gestureRef.current = {
      mode: 'pan',
      pointerId: event.pointerId,
      lastPoint: toPoint(event),
    };
    viewport.setPointerCapture?.(event.pointerId);
    setIsTouchGestureActive(true);
    event.preventDefault();
    event.stopPropagation();
  }, [onGestureStart, startPinch, viewportRef]);

  const handlePointerMoveCapture = useCallback((event) => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    const viewport = viewportRef.current;
    const gesture = gestureRef.current;
    if (!viewport || !gesture) return;

    const nextPoint = toPoint(event);
    pointerMapRef.current.set(event.pointerId, nextPoint);

    if (gesture.mode === 'pan' && gesture.pointerId === event.pointerId) {
      viewport.scrollLeft -= nextPoint.x - gesture.lastPoint.x;
      viewport.scrollTop -= nextPoint.y - gesture.lastPoint.y;
      gesture.lastPoint = nextPoint;
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (gesture.mode !== 'pinch' || pointerMapRef.current.size < 2) return;
    const points = [...pointerMapRef.current.values()];
    const distance = Math.max(1, getTouchDistance(points[0], points[1]));
    const midpoint = getTouchMidpoint(points[0], points[1]);
    const nextZoom = clampFloorPlanZoom(gesture.startZoom * distance / gesture.startDistance);
    const nextScroll = getAnchoredViewportScroll({
      anchorCanvas: gesture.anchorCanvas,
      midpoint,
      viewportRect: viewport.getBoundingClientRect(),
      zoom: nextZoom,
    });

    gesture.lastZoom = nextZoom;
    onPreviewZoom(nextZoom);
    cancelScheduledScroll();
    pendingScrollRef.current = {
      viewport,
      left: nextScroll.left,
      top: nextScroll.top,
    };
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      applyPendingScroll();
    });
    event.preventDefault();
    event.stopPropagation();
  }, [applyPendingScroll, cancelScheduledScroll, onPreviewZoom, viewportRef]);

  const handlePointerUpCapture = useCallback((event) => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    const gesture = gestureRef.current;
    pointerMapRef.current.delete(event.pointerId);

    if (gesture?.mode === 'object') {
      if (gesture.pointerId === event.pointerId) gestureRef.current = null;
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (gesture?.mode === 'pinch' && pointerMapRef.current.size < 2) {
      const resolution = resolveTouchGestureEnd({
        mode: gesture.mode,
        cancelled: false,
        lastZoom: gesture.lastZoom,
        startScroll: gesture.startScroll,
      });
      flushScheduledScroll();
      onCommitZoom(resolution.commitZoom);
      finishGesture();
    } else if (gesture?.mode === 'pan' && gesture.pointerId === event.pointerId) {
      finishGesture();
    }
  }, [finishGesture, flushScheduledScroll, onCommitZoom]);

  const handlePointerCancelCapture = useCallback((event) => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    const gesture = gestureRef.current;
    if (gesture?.mode === 'object') {
      pointerMapRef.current.delete(event.pointerId);
      if (gesture.pointerId === event.pointerId) gestureRef.current = null;
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (gesture?.mode === 'pinch') {
      const resolution = resolveTouchGestureEnd({
        mode: gesture.mode,
        cancelled: true,
        lastZoom: gesture.lastZoom,
        startScroll: gesture.startScroll,
      });
      cancelScheduledScroll();
      pendingScrollRef.current = null;
      viewportRef.current?.scrollTo(resolution.restoreScroll);
      onCancelZoom();
    }
    finishGesture();
  }, [cancelScheduledScroll, finishGesture, onCancelZoom, viewportRef]);

  useEffect(() => () => {
    cancelScheduledScroll();
    pendingScrollRef.current = null;
    pointerMapRef.current.clear();
  }, [cancelScheduledScroll]);

  return {
    isTouchGestureActive,
    touchGestureHandlers: {
      handlePointerDownCapture,
      handlePointerMoveCapture,
      handlePointerUpCapture,
      handlePointerCancelCapture,
    },
  };
}
