import { useCallback, useRef, useState } from 'react';
import {
  DEFAULT_VENUE_LABEL_FONT_SIZE,
  MIN_VENUE_ELEMENT_HEIGHT,
  MIN_VENUE_ELEMENT_WIDTH,
  normalizeVenueLabelFontSize,
} from '../utils/constants';
import {
  insertVenueCustomShapePoint,
  moveVenueCustomShape,
  normalizeVenueCustomShape,
  removeVenueCustomShapePoint,
  resolveVenueCustomShape,
  updateVenueCustomShapePoint,
} from '../utils/venueCustomShape';
import { resolveTouchEditIntent } from '../utils/floorPlanTouch';

function clampVenueElementDimension(value, min, max, fallback) {
  const parsed = Number(value);
  const parsedMax = Number(max);
  const safeMax = Number.isFinite(parsedMax) ? Math.max(min, parsedMax) : min;
  if (!Number.isFinite(parsed)) return Math.min(safeMax, Math.max(min, Math.round(fallback ?? min)));
  return Math.min(safeMax, Math.max(min, Math.round(parsed)));
}

function clampVenueElementBox(element, canvasWidth, canvasHeight) {
  const width = clampVenueElementDimension(element.width, MIN_VENUE_ELEMENT_WIDTH, canvasWidth, 160);
  const height = clampVenueElementDimension(element.height, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight, 64);
  const maxX = Math.max(0, Math.round((canvasWidth ?? 0) - width));
  const maxY = Math.max(0, Math.round((canvasHeight ?? 0) - height));

  return {
    x: Math.min(maxX, Math.max(0, Math.round(element.x ?? 0))),
    y: Math.min(maxY, Math.max(0, Math.round(element.y ?? 0))),
    width,
    height,
  };
}

function clampVenueElementPosition(element, canvasWidth, canvasHeight) {
  const maxX = Math.max(0, canvasWidth - (element.width ?? 160));
  const maxY = Math.max(0, canvasHeight - (element.height ?? 64));
  return {
    x: Math.min(maxX, Math.max(0, Math.round(element.x ?? 0))),
    y: Math.min(maxY, Math.max(0, Math.round(element.y ?? 0))),
  };
}

export function useVenueElementInteractions({
  canvasWidth,
  canvasHeight,
  zoom,
  viewportRef,
  mobileWorkspace,
  selectedVenueElementIds,
  selectVenueElementFromPointer,
  onUpdateVenueElement,
}) {
  const [venueDrag, setVenueDrag] = useState(null);
  const [venueResize, setVenueResize] = useState(null);
  const [venueRotate, setVenueRotate] = useState(null);
  const [editingVenueId, setEditingVenueId] = useState(null);
  const [venueLabelDraft, setVenueLabelDraft] = useState('');
  const [venueLabelFontSizeDraft, setVenueLabelFontSizeDraft] = useState(DEFAULT_VENUE_LABEL_FONT_SIZE);
  const venueLabelInputRef = useRef(null);
  const [venueLabelAnchorElement, setVenueLabelAnchorElement] = useState(null);
  const [editingVenueShapeId, setEditingVenueShapeId] = useState(null);
  const [selectedVenueShapePoint, setSelectedVenueShapePoint] = useState(null);
  const venueShapeDragRef = useRef(null);
  const [venueShapePreview, setVenueShapePreview] = useState(null);

  const restoreVenueShapeDrag = useCallback(() => {
    venueShapeDragRef.current = null;
    setVenueShapePreview(null);
  }, []);

  const cancelVenueInteractions = useCallback(() => {
    setVenueDrag(null);
    setVenueResize(null);
    setVenueRotate(null);
    restoreVenueShapeDrag();
  }, [restoreVenueShapeDrag]);

  const handleVenuePointerDown = useCallback((event, element) => {
    if (element.locked && event.pointerType !== 'touch') return;
    const wasSelected = selectedVenueElementIds.size === 1 && selectedVenueElementIds.has(element.id);
    const touchEditIntent = resolveTouchEditIntent({ pointerType: event.pointerType, isSelected: wasSelected });
    selectVenueElementFromPointer(event, element.id);
    event.stopPropagation();
    event.preventDefault();
    if (element.locked || touchEditIntent === 'select-only') return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setVenueDrag({
      id: element.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: element.x ?? 0,
      startY: element.y ?? 0,
      width: element.width ?? 160,
      height: element.height ?? 64,
    });
  }, [selectVenueElementFromPointer, selectedVenueElementIds]);

  const handleVenuePointerMove = useCallback((event) => {
    if (!venueDrag || venueDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const dx = (event.clientX - venueDrag.startClientX) / zoom;
    const dy = (event.clientY - venueDrag.startClientY) / zoom;
    const nextPosition = clampVenueElementPosition({
      x: venueDrag.startX + dx,
      y: venueDrag.startY + dy,
      width: venueDrag.width,
      height: venueDrag.height,
    }, canvasWidth, canvasHeight);

    setVenueDrag(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return { ...current, currentX: nextPosition.x, currentY: nextPosition.y };
    });
  }, [canvasHeight, canvasWidth, venueDrag, zoom]);

  const handleVenuePointerUp = useCallback((event) => {
    if (!venueDrag || venueDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalPosition = clampVenueElementPosition({
      x: venueDrag.currentX ?? venueDrag.startX,
      y: venueDrag.currentY ?? venueDrag.startY,
      width: venueDrag.width,
      height: venueDrag.height,
    }, canvasWidth, canvasHeight);

    if (finalPosition.x !== venueDrag.startX || finalPosition.y !== venueDrag.startY) {
      onUpdateVenueElement?.(venueDrag.id, finalPosition);
    }
    setVenueDrag(null);
  }, [canvasHeight, canvasWidth, onUpdateVenueElement, venueDrag]);

  const handleVenuePointerCancel = useCallback((event) => {
    if (!venueDrag || venueDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setVenueDrag(null);
  }, [venueDrag]);

  // ── Resize ────────────────────────────────────────────────────
  const handleVenueResizeStart = useCallback((event, element, corner) => {
    if (element.locked) return;
    const touchEditIntent = resolveTouchEditIntent({
      pointerType: event.pointerType,
      isSelected: selectedVenueElementIds.has(element.id),
    });
    if (touchEditIntent === 'select-only') {
      selectVenueElementFromPointer(event, element.id);
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setVenueResize({
      id: element.id,
      corner,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: element.x ?? 0,
      startY: element.y ?? 0,
      startWidth: element.width ?? 160,
      startHeight: element.height ?? 64,
      rotation: element.rotation ?? 0,
    });
  }, [selectVenueElementFromPointer, selectedVenueElementIds]);

  const handleVenueResizeMove = useCallback((event) => {
    if (!venueResize || venueResize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const dx = (event.clientX - venueResize.startClientX) / zoom;
    const dy = (event.clientY - venueResize.startClientY) / zoom;

    const rad = -(venueResize.rotation ?? 0) * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const ldx = dx * cos - dy * sin;
    const ldy = dx * sin + dy * cos;

    const { corner, startWidth, startHeight, startX, startY } = venueResize;
    let nextWidth = startWidth;
    let nextHeight = startHeight;
    let nextX = startX;
    let nextY = startY;

    if (corner === 'se') {
      nextWidth = clampVenueElementDimension(startWidth + ldx, MIN_VENUE_ELEMENT_WIDTH, canvasWidth, startWidth);
      nextHeight = clampVenueElementDimension(startHeight + ldy, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight, startHeight);
    } else if (corner === 'sw') {
      nextWidth = clampVenueElementDimension(startWidth - ldx, MIN_VENUE_ELEMENT_WIDTH, canvasWidth, startWidth);
      nextHeight = clampVenueElementDimension(startHeight + ldy, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight, startHeight);
      const wDelta = startWidth - nextWidth;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX + wDelta * Math.cos(rotRad);
      nextY = startY + wDelta * Math.sin(rotRad);
    } else if (corner === 'ne') {
      nextWidth = clampVenueElementDimension(startWidth + ldx, MIN_VENUE_ELEMENT_WIDTH, canvasWidth, startWidth);
      nextHeight = clampVenueElementDimension(startHeight - ldy, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight, startHeight);
      const hDelta = startHeight - nextHeight;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX - hDelta * Math.sin(rotRad);
      nextY = startY + hDelta * Math.cos(rotRad);
    } else if (corner === 'nw') {
      nextWidth = clampVenueElementDimension(startWidth - ldx, MIN_VENUE_ELEMENT_WIDTH, canvasWidth, startWidth);
      nextHeight = clampVenueElementDimension(startHeight - ldy, MIN_VENUE_ELEMENT_HEIGHT, canvasHeight, startHeight);
      const wDelta = startWidth - nextWidth;
      const hDelta = startHeight - nextHeight;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX + wDelta * Math.cos(rotRad) - hDelta * Math.sin(rotRad);
      nextY = startY + wDelta * Math.sin(rotRad) + hDelta * Math.cos(rotRad);
    }

    const nextBox = clampVenueElementBox({
      x: nextX,
      y: nextY,
      width: nextWidth,
      height: nextHeight,
    }, canvasWidth, canvasHeight);

    setVenueResize(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return {
        ...current,
        currentWidth: nextBox.width,
        currentHeight: nextBox.height,
        currentX: nextBox.x,
        currentY: nextBox.y,
      };
    });
  }, [canvasHeight, canvasWidth, venueResize, zoom]);

  const handleVenueResizeUp = useCallback((event) => {
    if (!venueResize || venueResize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalBox = clampVenueElementBox({
      x: venueResize.currentX ?? venueResize.startX,
      y: venueResize.currentY ?? venueResize.startY,
      width: venueResize.currentWidth ?? venueResize.startWidth,
      height: venueResize.currentHeight ?? venueResize.startHeight,
    }, canvasWidth, canvasHeight);

    if (finalBox.width !== venueResize.startWidth || finalBox.height !== venueResize.startHeight
        || finalBox.x !== venueResize.startX || finalBox.y !== venueResize.startY) {
      onUpdateVenueElement?.(venueResize.id, finalBox);
    }
    setVenueResize(null);
  }, [canvasHeight, canvasWidth, onUpdateVenueElement, venueResize]);

  const handleVenueResizeCancel = useCallback((event) => {
    if (!venueResize || venueResize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setVenueResize(null);
  }, [venueResize]);

  // ── Rotate ────────────────────────────────────────────────────
  const handleVenueRotateStart = useCallback((event, element) => {
    if (element.locked) return;
    const touchEditIntent = resolveTouchEditIntent({
      pointerType: event.pointerType,
      isSelected: selectedVenueElementIds.has(element.id),
    });
    if (touchEditIntent === 'select-only') {
      selectVenueElementFromPointer(event, element.id);
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const elX = element.x ?? 0;
    const elY = element.y ?? 0;
    const elW = element.width ?? 160;
    const elH = element.height ?? 64;
    setVenueRotate({
      id: element.id,
      pointerId: event.pointerId,
      centerX: elX + elW / 2,
      centerY: elY + elH / 2,
      startRotation: element.rotation ?? 0,
      currentRotation: element.rotation ?? 0,
    });
  }, [selectVenueElementFromPointer, selectedVenueElementIds]);

  const handleVenueRotateMove = useCallback((event) => {
    if (!venueRotate || venueRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();

    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scrollLeft = viewportRef.current?.scrollLeft ?? 0;
    const scrollTop = viewportRef.current?.scrollTop ?? 0;
    const canvasX = (event.clientX - rect.left + scrollLeft) / zoom;
    const canvasY = (event.clientY - rect.top + scrollTop) / zoom;

    const angleDeg = Math.atan2(canvasY - venueRotate.centerY, canvasX - venueRotate.centerX) * 180 / Math.PI + 90;
    let nextRotation = ((angleDeg % 360) + 360) % 360;
    if (event.shiftKey) {
      nextRotation = Math.round(nextRotation / 15) * 15;
    }

    setVenueRotate(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return { ...current, currentRotation: nextRotation };
    });
  }, [venueRotate, zoom, viewportRef]);

  const handleVenueRotateUp = useCallback((event) => {
    if (!venueRotate || venueRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalRotation = Math.round(venueRotate.currentRotation ?? venueRotate.startRotation);
    if (finalRotation !== venueRotate.startRotation) {
      onUpdateVenueElement?.(venueRotate.id, { rotation: finalRotation });
    }
    setVenueRotate(null);
  }, [onUpdateVenueElement, venueRotate]);

  const handleVenueRotateCancel = useCallback((event) => {
    if (!venueRotate || venueRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setVenueRotate(null);
  }, [venueRotate]);

  // ── Custom shape editor ───────────────────────────────────────
  const commitVenueCustomShape = useCallback((elementId, nextShape) => {
    const normalized = normalizeVenueCustomShape(nextShape);
    if (normalized) onUpdateVenueElement?.(elementId, { customShape: normalized });
  }, [onUpdateVenueElement]);

  const getVenueCustomShapePoint = useCallback((event) => {
    const svg = event.currentTarget.ownerSVGElement ?? event.currentTarget;
    const ctm = svg.getScreenCTM?.();
    if (ctm && svg.createSVGPoint) {
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const localPoint = point.matrixTransform(ctm.inverse());
      return { x: localPoint.x, y: localPoint.y };
    }
    const rect = svg.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100,
    };
  }, []);

  const handleVenueShapeEditToggle = useCallback((event, element) => {
    event.stopPropagation();
    if (element.locked || element.type !== 'custom-shape') return;

    setEditingVenueId(null);
    setVenueDrag(null);
    setVenueResize(null);
    setVenueRotate(null);
    venueShapeDragRef.current = null;
    setVenueShapePreview(null);
    setSelectedVenueShapePoint(null);
    setEditingVenueShapeId(current => (current === element.id ? null : element.id));
  }, []);

  const handleVenueShapePointerDown = useCallback((event, element) => {
    if (element.locked || editingVenueShapeId !== element.id) return;
    if (event.target?.matches?.('.floor-plan__venue-custom-shape-point')) return;

    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.closest('.floor-plan__venue-element')?.focus({ preventScroll: true });
    venueShapeDragRef.current = {
      mode: 'shape',
      pointerId: event.pointerId,
      elementId: element.id,
      startPoint: getVenueCustomShapePoint(event),
      startShape: resolveVenueCustomShape(element.customShape),
    };
    setSelectedVenueShapePoint(null);
  }, [editingVenueShapeId, getVenueCustomShapePoint]);

  const handleVenueShapePointerMove = useCallback((event, element) => {
    const activeDrag = venueShapeDragRef.current;
    if (
      !activeDrag ||
      activeDrag.mode !== 'shape' ||
      activeDrag.pointerId !== event.pointerId ||
      activeDrag.elementId !== element.id
    ) return;

    event.stopPropagation();
    event.preventDefault();
    const currentPoint = getVenueCustomShapePoint(event);
    setVenueShapePreview({
      elementId: element.id,
      shape: moveVenueCustomShape(activeDrag.startShape, {
        x: currentPoint.x - activeDrag.startPoint.x,
        y: currentPoint.y - activeDrag.startPoint.y,
      }),
    });
  }, [getVenueCustomShapePoint]);

  const handleVenueShapePointerUp = useCallback((event) => {
    const activeDrag = venueShapeDragRef.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (venueShapePreview?.elementId === activeDrag.elementId) {
      commitVenueCustomShape(activeDrag.elementId, venueShapePreview.shape);
    }
    venueShapeDragRef.current = null;
    setVenueShapePreview(null);
  }, [commitVenueCustomShape, venueShapePreview]);

  const handleVenueShapePointerCancel = useCallback((event) => {
    const activeDrag = venueShapeDragRef.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    restoreVenueShapeDrag();
  }, [restoreVenueShapeDrag]);

  const handleVenueShapePointPointerDown = useCallback((event, element, pointIndex) => {
    if (element.locked || editingVenueShapeId !== element.id) return;

    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.ownerSVGElement?.closest('.floor-plan__venue-element')?.focus({ preventScroll: true });
    venueShapeDragRef.current = {
      mode: 'point',
      pointerId: event.pointerId,
      elementId: element.id,
      pointIndex,
      startShape: resolveVenueCustomShape(element.customShape),
    };
    setSelectedVenueShapePoint(pointIndex);
  }, [editingVenueShapeId]);

  const handleVenueShapePointPointerMove = useCallback((event, element, pointIndex) => {
    const activeDrag = venueShapeDragRef.current;
    if (
      !activeDrag ||
      activeDrag.mode !== 'point' ||
      activeDrag.pointerId !== event.pointerId ||
      activeDrag.elementId !== element.id ||
      activeDrag.pointIndex !== pointIndex
    ) return;

    event.stopPropagation();
    event.preventDefault();
    setVenueShapePreview({
      elementId: element.id,
      shape: updateVenueCustomShapePoint(activeDrag.startShape, pointIndex, getVenueCustomShapePoint(event)),
    });
  }, [getVenueCustomShapePoint]);

  const handleVenueShapeDoubleClick = useCallback((event, element) => {
    if (element.locked || editingVenueShapeId !== element.id) return;
    if (event.target?.matches?.('.floor-plan__venue-custom-shape-point')) return;

    event.stopPropagation();
    event.preventDefault();
    const nextShape = insertVenueCustomShapePoint(element.customShape, getVenueCustomShapePoint(event));
    commitVenueCustomShape(element.id, nextShape);
    setSelectedVenueShapePoint(Math.min(nextShape.points.length - 1, selectedVenueShapePoint ?? 0));
  }, [commitVenueCustomShape, editingVenueShapeId, getVenueCustomShapePoint, selectedVenueShapePoint]);

  const handleVenueShapeEditorKeyDown = useCallback((event, element) => {
    if (editingVenueShapeId !== element.id) return;
    if (event.target?.matches?.('input, select, button, textarea')) return;

    if (event.key === 'Escape' || event.key === 'Enter') {
      event.preventDefault();
      setEditingVenueShapeId(null);
      setSelectedVenueShapePoint(null);
      restoreVenueShapeDrag();
      return;
    }

    if ((event.key === 'Backspace' || event.key === 'Delete') && selectedVenueShapePoint !== null) {
      event.preventDefault();
      const nextShape = removeVenueCustomShapePoint(element.customShape, selectedVenueShapePoint);
      commitVenueCustomShape(element.id, nextShape);
      setSelectedVenueShapePoint(Math.min(selectedVenueShapePoint, nextShape.points.length - 1));
    }
  }, [commitVenueCustomShape, editingVenueShapeId, restoreVenueShapeDrag, selectedVenueShapePoint]);

  // ── Label editor ──────────────────────────────────────────────
  const startVenueLabelEdit = useCallback((event, element, isVenueSelected) => {
    if (element.locked) return;
    event.stopPropagation();
    event.preventDefault();
    if (mobileWorkspace && !isVenueSelected) {
      selectVenueElementFromPointer(event, element.id);
      return;
    }

    if (mobileWorkspace) {
      event.currentTarget.focus({ preventScroll: true });
    }
    setVenueLabelAnchorElement(event.currentTarget.closest('[data-venue-element-id]'));
    setEditingVenueShapeId(null);
    setSelectedVenueShapePoint(null);
    venueShapeDragRef.current = null;
    setEditingVenueId(element.id);
    setVenueLabelDraft(element.label ?? '');
    setVenueLabelFontSizeDraft(normalizeVenueLabelFontSize(element.labelFontSize));
    requestAnimationFrame(() => venueLabelInputRef.current?.select());
  }, [mobileWorkspace, selectVenueElementFromPointer]);

  const commitVenueLabelEdit = useCallback((element) => {
    const trimmed = venueLabelDraft.trim();
    onUpdateVenueElement?.(element.id, {
      label: trimmed,
      labelFontSize: normalizeVenueLabelFontSize(venueLabelFontSizeDraft),
    });
    setEditingVenueId(null);
    setVenueLabelAnchorElement(null);
  }, [onUpdateVenueElement, venueLabelDraft, venueLabelFontSizeDraft]);

  const cancelVenueLabelEdit = useCallback((element) => {
    setVenueLabelDraft(element.label ?? '');
    setVenueLabelFontSizeDraft(normalizeVenueLabelFontSize(element.labelFontSize));
    setEditingVenueId(null);
    setVenueLabelAnchorElement(null);
  }, []);

  const handleVenueLabelEditorKeyDown = useCallback((event, element) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitVenueLabelEdit(element);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelVenueLabelEdit(element);
    }
  }, [cancelVenueLabelEdit, commitVenueLabelEdit]);

  return {
    venueDrag,
    venueResize,
    venueRotate,
    editingVenueId,
    venueLabelDraft,
    setVenueLabelDraft,
    venueLabelFontSizeDraft,
    setVenueLabelFontSizeDraft,
    venueLabelInputRef,
    venueLabelAnchorElement,
    editingVenueShapeId,
    selectedVenueShapePoint,
    venueShapePreview,
    cancelVenueInteractions,
    handleVenuePointerDown,
    handleVenuePointerMove,
    handleVenuePointerUp,
    handleVenuePointerCancel,
    handleVenueResizeStart,
    handleVenueResizeMove,
    handleVenueResizeUp,
    handleVenueResizeCancel,
    handleVenueRotateStart,
    handleVenueRotateMove,
    handleVenueRotateUp,
    handleVenueRotateCancel,
    handleVenueShapeEditToggle,
    handleVenueShapePointerDown,
    handleVenueShapePointerMove,
    handleVenueShapePointerUp,
    handleVenueShapePointerCancel,
    handleVenueShapePointPointerDown,
    handleVenueShapePointPointerMove,
    handleVenueShapeDoubleClick,
    handleVenueShapeEditorKeyDown,
    startVenueLabelEdit,
    commitVenueLabelEdit,
    cancelVenueLabelEdit,
    handleVenueLabelEditorKeyDown,
  };
}
