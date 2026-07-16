import { useCallback, useEffect, useRef, useState } from 'react';
import { useFloorPlanTouchGestures } from './useFloorPlanTouchGestures';
import { clampFloorPlanZoom } from '../utils/floorPlanTouch';

const DEFAULT_ZOOM = 0.65;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;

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

  const setZoomValue = useCallback((valueOrUpdater) => {
    const nextValue = typeof valueOrUpdater === 'function'
      ? valueOrUpdater(persistedZoom)
      : valueOrUpdater;
    const nextZoom = clampFloorPlanZoom(Number(nextValue) || DEFAULT_ZOOM);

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
   * fitToView — compute the optimal zoom level so all tables fit within the
   * visible viewport, then scroll to centre the bounding box.
   *
   * @param {object} positions — { [tableId]: { x, y } }
   * @param {{ width?: number, height?: number }} tableSize — per-table
   *   diagram dimensions (default 260×260 matching TableZone SIZE constant).
   */
  const fitToView = useCallback((positions, tableSize = { width: 260, height: 300 }) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const entries = Object.values(positions ?? {});
    if (entries.length === 0) {
      resetView();
      return;
    }

    // Compute bounding box of all tables
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const { x, y } of entries) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + tableSize.width > maxX) maxX = x + tableSize.width;
      if (y + tableSize.height > maxY) maxY = y + tableSize.height;
    }

    const boxWidth = maxX - minX;
    const boxHeight = maxY - minY;

    // Add padding (40px on each side)
    const pad = 40;
    const vpWidth = viewport.clientWidth;
    const vpHeight = viewport.clientHeight;

    if (vpWidth <= 0 || vpHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
      resetView();
      return;
    }

    // Compute zoom to fit
    const fitZoom = Math.min(
      vpWidth / (boxWidth + pad * 2),
      vpHeight / (boxHeight + pad * 2),
      MAX_ZOOM,
    );
    const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fitZoom));

    setZoomValue(clampedZoom);

    // Centre the bounding box in the viewport
    requestAnimationFrame(() => {
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const scrollLeft = centerX * clampedZoom - vpWidth / 2;
      const scrollTop = centerY * clampedZoom - vpHeight / 2;
      viewport.scrollTo({
        left: Math.max(0, scrollLeft),
        top: Math.max(0, scrollTop),
        behavior: 'smooth',
      });
    });
  }, [resetView, setZoomValue]);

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
    touchGestureHandlers,
    isTouchGestureActive,
  };
}
