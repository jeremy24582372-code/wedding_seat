import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_ZOOM = 0.85;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;

function normalizeWheelDelta(delta, deltaMode, pageSize) {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * pageSize;
  return delta;
}

export function useFloorPlanViewport({ zoom: controlledZoom, onZoomChange } = {}) {
  const viewportRef = useRef(null);
  const [uncontrolledZoom, setUncontrolledZoom] = useState(DEFAULT_ZOOM);
  const zoom = Number.isFinite(controlledZoom) ? controlledZoom : uncontrolledZoom;

  const setZoomValue = useCallback((valueOrUpdater) => {
    const nextValue = typeof valueOrUpdater === 'function'
      ? valueOrUpdater(zoom)
      : valueOrUpdater;
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextValue) || DEFAULT_ZOOM));

    if (typeof onZoomChange === 'function') {
      onZoomChange(nextZoom);
      return;
    }

    setUncontrolledZoom(nextZoom);
  }, [onZoomChange, zoom]);

  const resetView = useCallback(() => {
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
    resetView,
  };
}
