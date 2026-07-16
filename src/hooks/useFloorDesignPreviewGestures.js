import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clampFloorDesignPreviewZoom,
  getFloorDesignPreviewAnchoredScroll,
  getFloorDesignPreviewDragDelta,
  getFloorDesignPreviewPanScroll,
  getFloorDesignPreviewPinchAnchor,
  getFloorDesignPreviewPinchZoom,
  getFloorDesignPreviewPoint,
  getFloorDesignPreviewTouchDistance,
  getFloorDesignPreviewTouchMidpoint,
  hasExceededFloorDesignPreviewDragThreshold,
  resolveFloorDesignPreviewDragCommit,
  resolveFloorDesignPreviewHit,
  resolveFloorDesignPreviewPinchEnd,
} from '../utils/floorDesignPreviewGestures';

const TARGET_SELECTORS = {
  label: '.wfp-seat-label',
  venue: '.wfp-design-venue-element',
  table: '.wfp-design-table',
};

const TARGET_ATTRIBUTES = {
  label: 'data-guest-id',
  venue: 'data-venue-id',
  table: 'data-table-id',
};

function toClientPoint(event) {
  return { x: event.clientX, y: event.clientY };
}

function getExactTarget(node, paper) {
  if (!node?.closest || !paper) return null;
  for (const type of ['label', 'venue', 'table']) {
    const targetNode = node.closest(TARGET_SELECTORS[type]);
    if (!targetNode || !paper.contains(targetNode)) continue;
    const id = targetNode.getAttribute(TARGET_ATTRIBUTES[type]);
    if (id) return { type, id, node: targetNode };
  }
  return null;
}

function findTargetNode(paper, target) {
  const selector = TARGET_SELECTORS[target?.type];
  const attribute = TARGET_ATTRIBUTES[target?.type];
  if (!paper || !selector || !attribute || !target?.id) return null;
  return [...paper.querySelectorAll(selector)]
    .find(node => node.getAttribute(attribute) === String(target.id)) ?? null;
}

function restoreTransientNode(transient) {
  if (!transient?.node) return;
  if (transient.originalTransform === null) transient.node.removeAttribute('transform');
  else transient.node.setAttribute('transform', transient.originalTransform);
  transient.paper?.style.removeProperty('--floor-preview-selection-translate-x');
  transient.paper?.style.removeProperty('--floor-preview-selection-translate-y');
}

function writeTransientNode(transient, delta) {
  if (!transient?.node) return;
  const translate = `translate(${delta.x} ${delta.y})`;
  transient.node.setAttribute(
    'transform',
    transient.originalTransform ? `${translate} ${transient.originalTransform}` : translate
  );
  const pageWidth = Number(transient.page?.width);
  const pageHeight = Number(transient.page?.height);
  if (transient.paper && pageWidth > 0 && pageHeight > 0) {
    transient.paper.style.setProperty(
      '--floor-preview-selection-translate-x',
      `${delta.x * transient.paperRect.width / pageWidth}px`
    );
    transient.paper.style.setProperty(
      '--floor-preview-selection-translate-y',
      `${delta.y * transient.paperRect.height / pageHeight}px`
    );
  }
}

function releaseCapturedPointers(viewport, pointerMap) {
  if (!viewport) return;
  pointerMap.forEach((_, pointerId) => {
    try {
      if (viewport.hasPointerCapture?.(pointerId)) viewport.releasePointerCapture?.(pointerId);
    } catch {
      // The browser may already have released capture after pointercancel.
    }
  });
}

export function useFloorDesignPreviewGestures({
  enabled = false,
  viewportRef,
  paperRef,
  layoutModel,
  zoom = 1,
  setZoom,
  requestedContentOffsetY,
  onSelect,
  onCommit,
  onBoundary,
  onZoomCommit,
} = {}) {
  const pointerMapRef = useRef(new Map());
  const gestureRef = useRef(null);
  const transientFrameRef = useRef(null);
  const viewportFrameRef = useRef(null);
  const anchorFrameRef = useRef(null);
  const selectedIdentityRef = useRef(null);
  const selectedNodeRef = useRef(null);
  const enabledRef = useRef(enabled);
  const layoutModelRef = useRef(layoutModel);
  const zoomRef = useRef(clampFloorDesignPreviewZoom(zoom));
  const setZoomRef = useRef(setZoom);
  const requestedOffsetRef = useRef(requestedContentOffsetY);
  const onSelectRef = useRef(onSelect);
  const onCommitRef = useRef(onCommit);
  const onBoundaryRef = useRef(onBoundary);
  const onZoomCommitRef = useRef(onZoomCommit);
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [gestureStatus, setGestureStatus] = useState('idle');

  useEffect(() => {
    enabledRef.current = enabled;
    layoutModelRef.current = layoutModel;
    zoomRef.current = clampFloorDesignPreviewZoom(zoom);
    setZoomRef.current = setZoom;
    requestedOffsetRef.current = requestedContentOffsetY;
    onSelectRef.current = onSelect;
    onCommitRef.current = onCommit;
    onBoundaryRef.current = onBoundary;
    onZoomCommitRef.current = onZoomCommit;
  }, [
    enabled,
    layoutModel,
    onBoundary,
    onCommit,
    onSelect,
    onZoomCommit,
    requestedContentOffsetY,
    setZoom,
    zoom,
  ]);

  const cancelFrame = useCallback(frameRef => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const cancelScheduledFrames = useCallback(() => {
    cancelFrame(transientFrameRef);
    cancelFrame(viewportFrameRef);
    cancelFrame(anchorFrameRef);
  }, [cancelFrame]);

  const removeSelectedNodeMarker = useCallback(() => {
    selectedNodeRef.current?.removeAttribute('data-preview-selected');
    selectedNodeRef.current = null;
  }, []);

  const markSelectedNode = useCallback((identity, preferredNode = null) => {
    removeSelectedNodeMarker();
    if (!identity) return;
    const node = preferredNode ?? findTargetNode(paperRef?.current, identity);
    if (!node) return;
    node.setAttribute('data-preview-selected', 'true');
    selectedNodeRef.current = node;
  }, [paperRef, removeSelectedNodeMarker]);

  const selectTarget = useCallback((target, preferredNode = null) => {
    const identity = target ? { type: target.type, id: target.id } : null;
    selectedIdentityRef.current = identity;
    setSelectedTarget(identity);
    markSelectedNode(identity, preferredNode);
    onSelectRef.current?.(identity);
  }, [markSelectedNode]);

  const clearSelection = useCallback(() => {
    selectTarget(null);
    setGestureStatus('idle');
  }, [selectTarget]);

  const restoreTransient = useCallback(() => {
    const gesture = gestureRef.current;
    if (gesture?.transient) restoreTransientNode(gesture.transient);
    if (gesture) {
      gesture.transient = null;
      gesture.pendingResolution = null;
    }
    cancelFrame(transientFrameRef);
  }, [cancelFrame]);

  const restorePinch = useCallback(gesture => {
    if (gesture?.mode !== 'pinch') return;
    const viewport = viewportRef?.current;
    const resolution = resolveFloorDesignPreviewPinchEnd({
      cancelled: true,
      startZoom: gesture.startZoom,
      startScroll: gesture.startScroll,
    });
    zoomRef.current = resolution.zoom;
    setZoomRef.current?.(resolution.zoom);
    cancelFrame(anchorFrameRef);
    anchorFrameRef.current = requestAnimationFrame(() => {
      anchorFrameRef.current = null;
      viewport?.scrollTo?.({
        left: resolution.scroll.left,
        top: resolution.scroll.top,
      });
    });
  }, [cancelFrame, viewportRef]);

  const cancelGesture = useCallback(({
    restoreZoom = true,
    updateStatus = true,
  } = {}) => {
    const viewport = viewportRef?.current;
    const gesture = gestureRef.current;
    restoreTransient();
    cancelScheduledFrames();
    if (restoreZoom) restorePinch(gesture);
    releaseCapturedPointers(viewport, pointerMapRef.current);
    pointerMapRef.current.clear();
    gestureRef.current = null;
    if (updateStatus) {
      setGestureStatus(selectedIdentityRef.current ? 'selected' : 'idle');
    }
  }, [cancelScheduledFrames, restorePinch, restoreTransient, viewportRef]);

  const scheduleTransient = useCallback((gesture, resolution) => {
    gesture.pendingResolution = resolution;
    if (transientFrameRef.current !== null) return;
    transientFrameRef.current = requestAnimationFrame(() => {
      transientFrameRef.current = null;
      const currentGesture = gestureRef.current;
      if (currentGesture !== gesture || !gesture.transient || !gesture.pendingResolution) return;
      writeTransientNode(gesture.transient, gesture.pendingResolution.appliedDelta);
    });
  }, []);

  const schedulePan = useCallback((gesture, currentPoint) => {
    gesture.pendingScroll = getFloorDesignPreviewPanScroll({
      startScroll: gesture.startScroll,
      startPoint: gesture.startPoint,
      currentPoint,
    });
    if (viewportFrameRef.current !== null) return;
    viewportFrameRef.current = requestAnimationFrame(() => {
      viewportFrameRef.current = null;
      const viewport = viewportRef?.current;
      const currentGesture = gestureRef.current;
      if (!viewport || currentGesture !== gesture || !gesture.pendingScroll) return;
      viewport.scrollTo?.(gesture.pendingScroll);
    });
  }, [viewportRef]);

  const schedulePinch = useCallback((gesture, nextZoom, midpoint) => {
    gesture.lastZoom = nextZoom;
    gesture.lastMidpoint = midpoint;
    zoomRef.current = nextZoom;
    if (viewportFrameRef.current !== null) return;
    viewportFrameRef.current = requestAnimationFrame(() => {
      viewportFrameRef.current = null;
      const currentGesture = gestureRef.current;
      if (currentGesture !== gesture || gesture.mode !== 'pinch') return;
      setZoomRef.current?.(gesture.lastZoom);
      cancelFrame(anchorFrameRef);
      anchorFrameRef.current = requestAnimationFrame(() => {
        anchorFrameRef.current = null;
        const viewport = viewportRef?.current;
        const paper = paperRef?.current;
        if (!viewport || !paper || gestureRef.current !== gesture) return;
        const nextScroll = getFloorDesignPreviewAnchoredScroll({
          anchor: gesture.anchor,
          midpoint: gesture.lastMidpoint,
          paperRect: paper.getBoundingClientRect(),
          currentScroll: {
            left: viewport.scrollLeft,
            top: viewport.scrollTop,
          },
        });
        viewport.scrollTo?.(nextScroll);
      });
    });
  }, [cancelFrame, paperRef, viewportRef]);

  const startPinch = useCallback(() => {
    const viewport = viewportRef?.current;
    const paper = paperRef?.current;
    const points = [...pointerMapRef.current.values()];
    if (!viewport || !paper || points.length < 2) return;

    restoreTransient();
    const midpoint = getFloorDesignPreviewTouchMidpoint(points[0], points[1]);
    const startZoom = zoomRef.current;
    gestureRef.current = {
      mode: 'pinch',
      startDistance: Math.max(1, getFloorDesignPreviewTouchDistance(points[0], points[1])),
      startZoom,
      lastZoom: startZoom,
      startScroll: {
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
      },
      anchor: getFloorDesignPreviewPinchAnchor({
        midpoint,
        paperRect: paper.getBoundingClientRect(),
      }),
      lastMidpoint: midpoint,
    };
    pointerMapRef.current.forEach((_, pointerId) => {
      viewport.setPointerCapture?.(pointerId);
    });
    setGestureStatus('pinching');
  }, [paperRef, restoreTransient, viewportRef]);

  const handlePointerDownCapture = useCallback(event => {
    if (!enabledRef.current || event.pointerType !== 'touch') return;
    const viewport = viewportRef?.current;
    const paper = paperRef?.current;
    const model = layoutModelRef.current;
    if (!viewport || !paper || !model) return;

    event.preventDefault();
    event.stopPropagation();
    const clientPoint = toClientPoint(event);
    pointerMapRef.current.set(event.pointerId, clientPoint);
    viewport.setPointerCapture?.(event.pointerId);
    if (pointerMapRef.current.size >= 2) {
      startPinch();
      return;
    }

    const exact = getExactTarget(event.target, paper);
    const paperRect = paper.getBoundingClientRect();
    const page = model.page;
    const point = getFloorDesignPreviewPoint({ clientPoint, paperRect, page });
    const target = resolveFloorDesignPreviewHit({
      layoutModel: model,
      exactTarget: exact,
      point,
      paperRect,
      page,
    });

    if (!target) {
      selectTarget(null);
      gestureRef.current = {
        mode: 'pan',
        pointerId: event.pointerId,
        startPoint: clientPoint,
        startScroll: {
          left: viewport.scrollLeft,
          top: viewport.scrollTop,
        },
        pendingScroll: null,
      };
      setGestureStatus('panning');
      return;
    }

    const targetNode = exact?.type === target.type && exact?.id === target.id
      ? exact.node
      : findTargetNode(paper, target);
    selectTarget(target, targetNode);
    gestureRef.current = {
      mode: target.draggable ? 'object-pending' : 'object-locked',
      pointerId: event.pointerId,
      target,
      startPoint: clientPoint,
      paperRect,
      page,
      transient: targetNode ? {
        node: targetNode,
        originalTransform: targetNode.getAttribute('transform'),
        paper,
        paperRect,
        page,
      } : null,
      pendingResolution: null,
    };
    setGestureStatus('selected');
  }, [paperRef, selectTarget, startPinch, viewportRef]);

  const handlePointerMoveCapture = useCallback(event => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    const gesture = gestureRef.current;
    if (!gesture) return;

    event.preventDefault();
    event.stopPropagation();
    const currentPoint = toClientPoint(event);
    pointerMapRef.current.set(event.pointerId, currentPoint);

    if (pointerMapRef.current.size >= 2 && gesture.mode !== 'pinch') {
      startPinch();
      return;
    }

    if (gesture.mode === 'pan' && gesture.pointerId === event.pointerId) {
      schedulePan(gesture, currentPoint);
      return;
    }

    if (gesture.mode === 'object-locked') return;
    if ((gesture.mode === 'object-pending' || gesture.mode === 'dragging')
      && gesture.pointerId === event.pointerId) {
      if (gesture.mode === 'object-pending') {
        if (!hasExceededFloorDesignPreviewDragThreshold(gesture.startPoint, currentPoint)) return;
        gesture.mode = 'dragging';
        setGestureStatus('dragging');
      }
      const delta = getFloorDesignPreviewDragDelta({
        startPoint: gesture.startPoint,
        currentPoint,
        paperRect: gesture.paperRect,
        page: gesture.page,
      });
      const resolution = resolveFloorDesignPreviewDragCommit({
        layoutModel: layoutModelRef.current,
        selection: gesture.target,
        delta,
        requestedContentOffsetY: requestedOffsetRef.current,
      });
      if (resolution) scheduleTransient(gesture, resolution);
      return;
    }

    if (gesture.mode !== 'pinch' || pointerMapRef.current.size < 2) return;
    const points = [...pointerMapRef.current.values()];
    const distance = Math.max(1, getFloorDesignPreviewTouchDistance(points[0], points[1]));
    const midpoint = getFloorDesignPreviewTouchMidpoint(points[0], points[1]);
    const nextZoom = getFloorDesignPreviewPinchZoom({
      startZoom: gesture.startZoom,
      startDistance: gesture.startDistance,
      currentDistance: distance,
    });
    schedulePinch(gesture, nextZoom, midpoint);
  }, [schedulePan, schedulePinch, scheduleTransient, startPinch]);

  const finishCurrentGesture = useCallback(event => {
    const viewport = viewportRef?.current;
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (viewport?.hasPointerCapture?.(event.pointerId)) {
      viewport.releasePointerCapture?.(event.pointerId);
    }

    if (gesture.mode === 'dragging' && gesture.pointerId === event.pointerId) {
      const resolution = gesture.pendingResolution;
      restoreTransient();
      if (resolution?.type === 'table' && resolution.blocked?.y) {
        onBoundaryRef.current?.(resolution);
      }
      if (resolution?.didMove) {
        onCommitRef.current?.({
          type: resolution.type,
          id: resolution.id,
          overridePoint: resolution.overridePoint,
          resolution,
        });
      }
    } else if (gesture.mode === 'pinch') {
      cancelFrame(viewportFrameRef);
      cancelFrame(anchorFrameRef);
      const resolution = resolveFloorDesignPreviewPinchEnd({
        lastZoom: gesture.lastZoom,
      });
      setZoomRef.current?.(resolution.zoom);
      const anchor = gesture.anchor;
      const midpoint = gesture.lastMidpoint;
      anchorFrameRef.current = requestAnimationFrame(() => {
        anchorFrameRef.current = null;
        const paper = paperRef?.current;
        if (!viewport || !paper) return;
        viewport.scrollTo?.(getFloorDesignPreviewAnchoredScroll({
          anchor,
          midpoint,
          paperRect: paper.getBoundingClientRect(),
          currentScroll: {
            left: viewport.scrollLeft,
            top: viewport.scrollTop,
          },
        }));
      });
      onZoomCommitRef.current?.(resolution.zoom);
    }

    releaseCapturedPointers(viewport, pointerMapRef.current);
    pointerMapRef.current.clear();
    gestureRef.current = null;
    setGestureStatus(selectedIdentityRef.current ? 'selected' : 'idle');
  }, [cancelFrame, paperRef, restoreTransient, viewportRef]);

  const handlePointerUpCapture = useCallback(event => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    pointerMapRef.current.delete(event.pointerId);
    finishCurrentGesture(event);
  }, [finishCurrentGesture]);

  const handlePointerCancelCapture = useCallback(event => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    cancelGesture();
  }, [cancelGesture]);

  const handleLostPointerCapture = useCallback(event => {
    if (event.pointerType !== 'touch' || !pointerMapRef.current.has(event.pointerId)) return;
    cancelGesture();
  }, [cancelGesture]);

  const resetViewport = useCallback(() => {
    cancelGesture({ restoreZoom: false });
    const fitZoom = 1;
    zoomRef.current = fitZoom;
    setZoomRef.current?.(fitZoom);
    cancelFrame(anchorFrameRef);
    anchorFrameRef.current = requestAnimationFrame(() => {
      anchorFrameRef.current = null;
      viewportRef?.current?.scrollTo?.({ left: 0, top: 0 });
    });
  }, [cancelFrame, cancelGesture, viewportRef]);

  useEffect(() => {
    if (!enabled) cancelGesture({ updateStatus: false });
  }, [cancelGesture, enabled]);

  useEffect(() => {
    const identity = selectedIdentityRef.current;
    if (!identity || !enabled) return undefined;
    const frame = requestAnimationFrame(() => markSelectedNode(identity));
    return () => cancelAnimationFrame(frame);
  }, [enabled, layoutModel, markSelectedNode]);

  useEffect(() => () => {
    cancelGesture({ restoreZoom: false, updateStatus: false });
    removeSelectedNodeMarker();
  }, [cancelGesture, removeSelectedNodeMarker]);

  const bind = useMemo(() => ({
    onPointerDownCapture: handlePointerDownCapture,
    onPointerMoveCapture: handlePointerMoveCapture,
    onPointerUpCapture: handlePointerUpCapture,
    onPointerCancelCapture: handlePointerCancelCapture,
    onLostPointerCapture: handleLostPointerCapture,
  }), [
    handleLostPointerCapture,
    handlePointerCancelCapture,
    handlePointerDownCapture,
    handlePointerMoveCapture,
    handlePointerUpCapture,
  ]);

  return {
    selectedTarget,
    gestureStatus,
    bind,
    cancelGesture,
    resetViewport,
    clearSelection,
  };
}
