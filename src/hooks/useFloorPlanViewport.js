import { useCallback, useEffect, useRef, useState } from 'react';
import { useFloorPlanTouchGestures } from './useFloorPlanTouchGestures';
import { clampFloorPlanZoom, MAX_FLOOR_PLAN_ZOOM, MIN_FLOOR_PLAN_ZOOM } from '../utils/floorPlanTouch';
import { computeFitView, measureViewportArea } from '../utils/floorPlanFit';

const DEFAULT_ZOOM = 0.65;

function normalizeWheelDelta(delta, deltaMode, pageSize) {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * pageSize;
  return delta;
}

export function useFloorPlanViewport({ zoom: controlledZoom, onZoomChange, onTouchGestureStart } = {}) {
  const viewportRef = useRef(null);
  const [uncontrolledZoom, setUncontrolledZoom] = useState(DEFAULT_ZOOM);
  const persistedZoom = Number.isFinite(controlledZoom) ? controlledZoom : uncontrolledZoom;
  const [previewZoom, setPreviewZoom] = useState(null);
  const zoom = Number.isFinite(previewZoom) ? previewZoom : persistedZoom;
  // While "fit to view" is showing, the viewport steps aside from the floating toolbars.
  const [fitInset, setFitInset] = useState(null);

  const setZoomValue = useCallback((valueOrUpdater) => {
    const nextValue = typeof valueOrUpdater === 'function'
      ? valueOrUpdater(persistedZoom)
      : valueOrUpdater;
    // Zero is a real result (the lowest zoom minus one step), not a missing value.
    const parsed = Number(nextValue);
    const nextZoom = clampFloorPlanZoom(Number.isFinite(parsed) ? parsed : DEFAULT_ZOOM);
    setFitInset(null);

    if (typeof onZoomChange === 'function') {
      onZoomChange(nextZoom);
      return;
    }

    setUncontrolledZoom(nextZoom);
  }, [onZoomChange, persistedZoom]);

  const commitTouchZoom = useCallback((nextZoom) => {
    setPreviewZoom(null);
    setZoomValue(nextZoom);
  }, [setZoomValue]);

  const cancelTouchZoom = useCallback(() => setPreviewZoom(null), []);
  const { isTouchGestureActive, touchGestureHandlers } = useFloorPlanTouchGestures({
    viewportRef,
    zoom,
    onPreviewZoom: setPreviewZoom,
    onCommitZoom: commitTouchZoom,
    onCancelZoom: cancelTouchZoom,
    onGestureStart: onTouchGestureStart,
  });

  const resetView = useCallback(() => {
    setPreviewZoom(null);
    setZoomValue(DEFAULT_ZOOM);
    requestAnimationFrame(() => {
      viewportRef.current?.scrollTo({ left: 0, top: 0 });
    });
  }, [setZoomValue]);

  const zoomIn = useCallback(() => {
    setZoomValue(value => value + 0.1);
  }, [setZoomValue]);

  const zoomOut = useCallback(() => {
    setZoomValue(value => value - 0.1);
  }, [setZoomValue]);

  const zoomTo = useCallback((value) => {
    const nextZoom = clampFloorPlanZoom(value);
    const viewport = viewportRef.current;
    const centerCanvas = viewport
      ? {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / zoom,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / zoom,
      }
      : null;

    setPreviewZoom(null);
    setZoomValue(nextZoom);
    if (viewport && centerCanvas) {
      requestAnimationFrame(() => {
        viewport.scrollTo({
          left: Math.max(0, centerCanvas.x * nextZoom - viewport.clientWidth / 2),
          top: Math.max(0, centerCanvas.y * nextZoom - viewport.clientHeight / 2),
        });
      });
    }
  }, [setZoomValue, zoom]);

  /**
   * fitToView — zoom and scroll so every box is visible.
   *
   * @param {{ x: number, y: number, width: number, height: number }[]} boxes —
   *   what is drawn on the canvas, in canvas units.
   */
  const fitToView = useCallback((boxes) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const area = measureViewportArea(viewport, fitInset ?? undefined);
    const fit = computeFitView({
      boxes,
      width: area.width,
      height: area.height,
      minZoom: MIN_FLOOR_PLAN_ZOOM,
      maxZoom: MAX_FLOOR_PLAN_ZOOM,
    });
    if (!fit) {
      resetView();
      return;
    }

    setPreviewZoom(null);
    setZoomValue(fit.zoom);
    setFitInset(area.inset);

    requestAnimationFrame(() => {
      viewport.scrollTo({ left: fit.scrollLeft, top: fit.scrollTop, behavior: 'smooth' });
    });
  }, [fitInset, resetView, setZoomValue]);

  const handleWheel = useCallback((event) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    event.preventDefault();
    const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode, viewport.clientWidth);
    const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode, viewport.clientHeight);

    if (event.shiftKey && deltaX === 0) {
      viewport.scrollLeft += deltaY;
      return;
    }

    viewport.scrollLeft += deltaX;
    viewport.scrollTop += deltaY;
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  return {
    viewportRef,
    zoom,
    zoomIn,
    zoomOut,
    zoomTo,
    resetView,
    fitToView,
    fitInset,
    touchGestureHandlers,
    isTouchGestureActive,
  };
}
