// Low enough for "show everything" to frame about 40 tables on a phone.
export const MIN_FLOOR_PLAN_ZOOM = 0.1;
export const MAX_FLOOR_PLAN_ZOOM = 2;
export const MOBILE_FLOOR_PLAN_EDIT_ZOOM = 0.65;
export const FLOOR_PLAN_OBJECT_SELECTOR = '.floor-plan__table-wrapper, .floor-plan__venue-element';

export function isFloorPlanObjectTarget(target) {
  return Boolean(target?.closest?.(FLOOR_PLAN_OBJECT_SELECTOR));
}

export function clampFloorPlanZoom(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return MIN_FLOOR_PLAN_ZOOM;
  return Math.min(MAX_FLOOR_PLAN_ZOOM, Math.max(MIN_FLOOR_PLAN_ZOOM, parsed));
}

export function canUseMobileSeatEditing(zoom) {
  return Number(zoom) >= MOBILE_FLOOR_PLAN_EDIT_ZOOM;
}

export function getTouchDistance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function getTouchMidpoint(first, second) {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  };
}

export function getAnchoredViewportScroll({ anchorCanvas, midpoint, viewportRect, zoom }) {
  return {
    left: anchorCanvas.x * zoom - (midpoint.x - viewportRect.left),
    top: anchorCanvas.y * zoom - (midpoint.y - viewportRect.top),
  };
}

export function resolveTouchEditIntent({ pointerType, isSelected }) {
  return pointerType === 'touch' && !isSelected ? 'select-only' : 'edit';
}

export function resolveTouchGestureEnd({ mode, cancelled, lastZoom, startScroll }) {
  if (mode !== 'pinch') return { commitZoom: null, restoreScroll: null };
  return cancelled
    ? { commitZoom: null, restoreScroll: { ...startScroll } }
    : { commitZoom: lastZoom, restoreScroll: null };
}
