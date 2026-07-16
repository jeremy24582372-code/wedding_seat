export const FLOOR_DESIGN_PREVIEW_DRAG_THRESHOLD_PX = 6;
export const FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX = 22;
export const MIN_FLOOR_DESIGN_PREVIEW_ZOOM = 1;
export const MAX_FLOOR_DESIGN_PREVIEW_ZOOM = 2.5;

const DEFAULT_PAGE = { width: 210, height: 297 };
const DEFAULT_FRAME = { x: 0, y: 0, width: 210, height: 297 };
const POSITION_EPSILON = 0.001;
const TARGET_PRIORITY = {
  label: 0,
  venue: 1,
  table: 2,
};

export function getFloorDesignPreviewFitSize({
  viewportWidth,
  viewportHeight,
  pageWidth = DEFAULT_PAGE.width,
  pageHeight = DEFAULT_PAGE.height,
  maxWidth = 560,
  padding = 0,
  horizontalPadding,
  verticalPadding,
} = {}) {
  const safePageWidth = positiveNumber(pageWidth, DEFAULT_PAGE.width);
  const safePageHeight = positiveNumber(pageHeight, DEFAULT_PAGE.height);
  const sharedPadding = nonNegativeNumber(padding, 0);
  const paddingX = nonNegativeNumber(horizontalPadding, sharedPadding);
  const paddingY = nonNegativeNumber(verticalPadding, sharedPadding);
  const availableWidth = Math.max(0, finiteNumber(viewportWidth, 0) - paddingX * 2);
  const availableHeight = Math.max(0, finiteNumber(viewportHeight, 0) - paddingY * 2);
  const width = Math.max(0, Math.min(
    positiveNumber(maxWidth, 560),
    availableWidth,
    availableHeight * safePageWidth / safePageHeight
  ));
  const height = width * safePageHeight / safePageWidth;

  return {
    width: round(width, 3),
    height: round(height, 3),
    aspectRatio: safePageWidth / safePageHeight,
    pageScale: width / safePageWidth,
  };
}

export function clampFloorDesignPreviewZoom(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return MIN_FLOOR_DESIGN_PREVIEW_ZOOM;
  return Math.min(MAX_FLOOR_DESIGN_PREVIEW_ZOOM, Math.max(MIN_FLOOR_DESIGN_PREVIEW_ZOOM, parsed));
}

export function getFloorDesignPreviewPoint({ clientPoint, paperRect, page } = {}) {
  const width = positiveNumber(paperRect?.width, 0);
  const height = positiveNumber(paperRect?.height, 0);
  if (!width || !height) return null;

  const pageWidth = positiveNumber(page?.width, DEFAULT_PAGE.width);
  const pageHeight = positiveNumber(page?.height, DEFAULT_PAGE.height);
  const pageX = finiteNumber(page?.x, 0);
  const pageY = finiteNumber(page?.y, 0);

  return {
    x: round(pageX + (finiteNumber(clientPoint?.x, 0) - finiteNumber(paperRect?.left, 0)) * pageWidth / width),
    y: round(pageY + (finiteNumber(clientPoint?.y, 0) - finiteNumber(paperRect?.top, 0)) * pageHeight / height),
  };
}

export function getFloorDesignPreviewDragDelta({ startPoint, currentPoint, paperRect, page } = {}) {
  const width = positiveNumber(paperRect?.width, 0);
  const height = positiveNumber(paperRect?.height, 0);
  if (!width || !height) return { x: 0, y: 0 };

  const pageWidth = positiveNumber(page?.width, DEFAULT_PAGE.width);
  const pageHeight = positiveNumber(page?.height, DEFAULT_PAGE.height);
  return {
    x: round((finiteNumber(currentPoint?.x, 0) - finiteNumber(startPoint?.x, 0)) * pageWidth / width),
    y: round((finiteNumber(currentPoint?.y, 0) - finiteNumber(startPoint?.y, 0)) * pageHeight / height),
  };
}

export function hasExceededFloorDesignPreviewDragThreshold(
  startPoint,
  currentPoint,
  thresholdPx = FLOOR_DESIGN_PREVIEW_DRAG_THRESHOLD_PX
) {
  const distance = Math.hypot(
    finiteNumber(currentPoint?.x, 0) - finiteNumber(startPoint?.x, 0),
    finiteNumber(currentPoint?.y, 0) - finiteNumber(startPoint?.y, 0)
  );
  return distance > nonNegativeNumber(thresholdPx, FLOOR_DESIGN_PREVIEW_DRAG_THRESHOLD_PX);
}

export function getFloorDesignPreviewPanScroll({
  startScroll,
  startPoint,
  currentPoint,
} = {}) {
  return {
    left: Math.max(0, round(
      finiteNumber(startScroll?.left, 0)
      - (finiteNumber(currentPoint?.x, 0) - finiteNumber(startPoint?.x, 0)),
      3
    )),
    top: Math.max(0, round(
      finiteNumber(startScroll?.top, 0)
      - (finiteNumber(currentPoint?.y, 0) - finiteNumber(startPoint?.y, 0)),
      3
    )),
  };
}

export function listFloorDesignPreviewTargets(layoutModel) {
  const targets = [];
  let sourceIndex = 0;

  (layoutModel?.tables ?? []).forEach(table => {
    (table?.seatLabels ?? []).forEach(label => {
      const box = normalizeBox(label?.labelBox);
      if (!label?.guestId || !box) return;
      targets.push({
        type: 'label',
        id: String(label.guestId),
        box,
        draggable: true,
        priority: TARGET_PRIORITY.label,
        sourceIndex: sourceIndex++,
      });
    });
  });

  (layoutModel?.venueElements ?? []).forEach(element => {
    const box = normalizeBox(element?.printBox);
    if (!element?.id || !box) return;
    targets.push({
      type: 'venue',
      id: String(element.id),
      box,
      draggable: true,
      priority: TARGET_PRIORITY.venue,
      sourceIndex: sourceIndex++,
    });
  });

  (layoutModel?.tables ?? []).forEach(table => {
    const position = table?.printPosition;
    const radius = Number.isFinite(position?.seatOrbitRadius)
      ? position.seatOrbitRadius
      : position?.radius;
    if (!table?.id || !Number.isFinite(radius) || radius <= 0) return;
    const box = normalizeBox({
      x: position.centerX - radius,
      y: position.centerY - radius,
      width: radius * 2,
      height: radius * 2,
    });
    if (!box) return;
    targets.push({
      type: 'table',
      id: String(table.id),
      box,
      draggable: layoutModel?.layoutMode === 'aligned-grid',
      priority: TARGET_PRIORITY.table,
      sourceIndex: sourceIndex++,
    });
  });

  return targets;
}

export function findFloorDesignPreviewTarget(layoutModel, type, id) {
  if (!id || !(type in TARGET_PRIORITY)) return null;
  const normalizedId = String(id);
  return listFloorDesignPreviewTargets(layoutModel)
    .find(target => target.type === type && target.id === normalizedId) ?? null;
}

export function hitTestFloorDesignPreviewTargets({
  targets = [],
  point,
  paperRect,
  page,
  radiusPx = FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX,
} = {}) {
  if (!point) return null;
  const pageWidth = positiveNumber(page?.width, DEFAULT_PAGE.width);
  const pageHeight = positiveNumber(page?.height, DEFAULT_PAGE.height);
  const scaleX = positiveNumber(paperRect?.width, 0) / pageWidth;
  const scaleY = positiveNumber(paperRect?.height, 0) / pageHeight;
  if (!scaleX || !scaleY) return null;
  const safeRadius = nonNegativeNumber(radiusPx, FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX);

  let best = null;
  targets.forEach((target, index) => {
    const box = normalizeBox(target?.box);
    if (!box) return;
    const dx = distanceToRange(point.x, box.x, box.x + box.width) * scaleX;
    const dy = distanceToRange(point.y, box.y, box.y + box.height) * scaleY;
    const distancePx = Math.hypot(dx, dy);
    if (distancePx > safeRadius) return;

    const candidate = {
      ...target,
      box,
      distancePx,
      priority: TARGET_PRIORITY[target.type] ?? Number.MAX_SAFE_INTEGER,
      sourceIndex: Number.isFinite(target.sourceIndex) ? target.sourceIndex : index,
    };
    if (!best || compareHitCandidates(candidate, best) < 0) best = candidate;
  });

  return best ? { ...best, distancePx: round(best.distancePx, 3) } : null;
}

export function resolveFloorDesignPreviewHit({
  layoutModel,
  exactTarget,
  point,
  paperRect,
  page = layoutModel?.page,
  radiusPx = FLOOR_DESIGN_PREVIEW_HIT_RADIUS_PX,
} = {}) {
  const exact = findFloorDesignPreviewTarget(layoutModel, exactTarget?.type, exactTarget?.id);
  if (exact) return { ...exact, exact: true, distancePx: 0 };

  const fallback = hitTestFloorDesignPreviewTargets({
    targets: listFloorDesignPreviewTargets(layoutModel),
    point,
    paperRect,
    page,
    radiusPx,
  });
  return fallback ? { ...fallback, exact: false } : null;
}

export function isFloorDesignPreviewTableOffsetLimited(
  layoutModel,
  selection,
  delta = {},
  { requestedContentOffsetY } = {}
) {
  if (selection?.type !== 'table' || finiteNumber(delta?.y, 0) >= 0) return false;

  const effectiveOffsetY = nonNegativeNumber(layoutModel?.effectiveContentOffsetY, 0);
  const requestedOffsetY = Number(requestedContentOffsetY);
  if (!Number.isFinite(requestedOffsetY)
    || requestedOffsetY <= effectiveOffsetY + POSITION_EPSILON) {
    return false;
  }

  const target = resolveKnownTarget(layoutModel, selection);
  if (!target) return false;
  const targetCenterY = target.box.y + target.box.height / 2;
  const otherMaximumCenterY = (layoutModel?.tables ?? [])
    .filter(table => String(table?.id) !== String(selection.id))
    .reduce((maximum, table) => {
      const centerY = table?.printPosition?.centerY;
      return Number.isFinite(centerY) ? Math.max(maximum, centerY) : maximum;
    }, Number.NEGATIVE_INFINITY);

  return otherMaximumCenterY < targetCenterY - POSITION_EPSILON;
}

export function resolveFloorDesignPreviewDragCommit({
  layoutModel,
  selection,
  delta = {},
  requestedContentOffsetY,
} = {}) {
  const target = resolveKnownTarget(layoutModel, selection);
  if (!target || !target.draggable) return null;

  const attemptedDelta = {
    x: finiteNumber(delta?.x, 0),
    y: finiteNumber(delta?.y, 0),
  };
  const offsetLimited = isFloorDesignPreviewTableOffsetLimited(
    layoutModel,
    target,
    attemptedDelta,
    { requestedContentOffsetY }
  );
  const allowedDelta = {
    x: attemptedDelta.x,
    y: offsetLimited ? 0 : attemptedDelta.y,
  };
  const effectiveOffsetY = nonNegativeNumber(layoutModel?.effectiveContentOffsetY, 0);
  let overridePoint;
  let visiblePoint;

  if (target.type === 'table') {
    const storedPoint = clampTableOverrideTopLeft(
      {
        x: target.box.x + allowedDelta.x,
        y: target.box.y + allowedDelta.y - effectiveOffsetY,
      },
      target.box,
      layoutModel?.contentFrame,
      effectiveOffsetY
    );
    overridePoint = storedPoint;
    visiblePoint = {
      x: storedPoint.x,
      y: round(storedPoint.y + effectiveOffsetY),
    };
  } else {
    const baseFrame = normalizeFrame(layoutModel?.manualAdjustmentFrame)
      ?? normalizeFrame(layoutModel?.contentFrame)
      ?? DEFAULT_FRAME;
    const visibleFrame = {
      ...baseFrame,
      y: round(baseFrame.y + effectiveOffsetY),
    };
    overridePoint = clampBoxTopLeft({
      x: target.box.x + allowedDelta.x,
      y: target.box.y + allowedDelta.y,
    }, target.box, visibleFrame);
    visiblePoint = overridePoint;
  }

  const appliedDelta = {
    x: round(visiblePoint.x - target.box.x),
    y: round(visiblePoint.y - target.box.y),
  };
  const blocked = {
    x: Math.abs(attemptedDelta.x - appliedDelta.x) > POSITION_EPSILON,
    y: offsetLimited || Math.abs(attemptedDelta.y - appliedDelta.y) > POSITION_EPSILON,
  };

  return {
    type: target.type,
    id: target.id,
    target,
    overridePoint,
    visiblePoint,
    attemptedDelta: {
      x: round(attemptedDelta.x),
      y: round(attemptedDelta.y),
    },
    appliedDelta,
    blocked,
    didMove: Math.abs(appliedDelta.x) > POSITION_EPSILON
      || Math.abs(appliedDelta.y) > POSITION_EPSILON,
  };
}

export function getFloorDesignPreviewTouchDistance(first, second) {
  return Math.hypot(
    finiteNumber(second?.x, 0) - finiteNumber(first?.x, 0),
    finiteNumber(second?.y, 0) - finiteNumber(first?.y, 0)
  );
}

export function getFloorDesignPreviewTouchMidpoint(first, second) {
  return {
    x: (finiteNumber(first?.x, 0) + finiteNumber(second?.x, 0)) / 2,
    y: (finiteNumber(first?.y, 0) + finiteNumber(second?.y, 0)) / 2,
  };
}

export function getFloorDesignPreviewPinchZoom({
  startZoom,
  startDistance,
  currentDistance,
} = {}) {
  const safeStartDistance = Math.max(1, positiveNumber(startDistance, 1));
  const safeCurrentDistance = Math.max(1, positiveNumber(currentDistance, 1));
  return clampFloorDesignPreviewZoom(
    positiveNumber(startZoom, MIN_FLOOR_DESIGN_PREVIEW_ZOOM)
      * safeCurrentDistance / safeStartDistance
  );
}

export function resolveFloorDesignPreviewPinchEnd({
  cancelled = false,
  startZoom,
  lastZoom,
  startScroll,
} = {}) {
  return cancelled
    ? {
      zoom: clampFloorDesignPreviewZoom(startZoom),
      scroll: {
        left: Math.max(0, finiteNumber(startScroll?.left, 0)),
        top: Math.max(0, finiteNumber(startScroll?.top, 0)),
      },
    }
    : {
      zoom: clampFloorDesignPreviewZoom(lastZoom),
      scroll: null,
    };
}

export function getFloorDesignPreviewPinchAnchor({ midpoint, paperRect } = {}) {
  const width = positiveNumber(paperRect?.width, 0);
  const height = positiveNumber(paperRect?.height, 0);
  if (!width || !height) return null;
  return {
    xRatio: (finiteNumber(midpoint?.x, 0) - finiteNumber(paperRect?.left, 0)) / width,
    yRatio: (finiteNumber(midpoint?.y, 0) - finiteNumber(paperRect?.top, 0)) / height,
  };
}

export function getFloorDesignPreviewAnchoredScroll({
  anchor,
  midpoint,
  paperRect,
  currentScroll,
} = {}) {
  if (!anchor || !paperRect) return {
    left: Math.max(0, finiteNumber(currentScroll?.left, 0)),
    top: Math.max(0, finiteNumber(currentScroll?.top, 0)),
  };

  const anchorClientX = finiteNumber(paperRect.left, 0)
    + finiteNumber(anchor.xRatio, 0) * positiveNumber(paperRect.width, 0);
  const anchorClientY = finiteNumber(paperRect.top, 0)
    + finiteNumber(anchor.yRatio, 0) * positiveNumber(paperRect.height, 0);
  return {
    left: Math.max(0, round(
      finiteNumber(currentScroll?.left, 0)
      + anchorClientX
      - finiteNumber(midpoint?.x, 0),
      3
    )),
    top: Math.max(0, round(
      finiteNumber(currentScroll?.top, 0)
      + anchorClientY
      - finiteNumber(midpoint?.y, 0),
      3
    )),
  };
}

function compareHitCandidates(first, second) {
  if (first.priority !== second.priority) return first.priority - second.priority;
  if (first.distancePx !== second.distancePx) return first.distancePx - second.distancePx;
  if (first.sourceIndex !== second.sourceIndex) return first.sourceIndex - second.sourceIndex;
  return String(first.id).localeCompare(String(second.id));
}

function resolveKnownTarget(layoutModel, selection) {
  const box = normalizeBox(selection?.box);
  if (box && selection?.id && selection?.type in TARGET_PRIORITY) {
    return {
      ...selection,
      id: String(selection.id),
      box,
      draggable: selection.type !== 'table' || layoutModel?.layoutMode === 'aligned-grid',
    };
  }
  return findFloorDesignPreviewTarget(layoutModel, selection?.type, selection?.id);
}

function distanceToRange(value, min, max) {
  const parsed = finiteNumber(value, 0);
  if (parsed < min) return min - parsed;
  if (parsed > max) return parsed - max;
  return 0;
}

function clampTableOverrideTopLeft(point, sourceBox, frame, effectiveOffsetY) {
  const safeFrame = normalizeFrame(frame) ?? DEFAULT_FRAME;
  const width = nonNegativeNumber(sourceBox?.width, 0);
  const height = nonNegativeNumber(sourceBox?.height, 0);
  const radiusY = height / 2;
  return {
    x: round(clamp(point.x, safeFrame.x, safeFrame.x + safeFrame.width - width)),
    y: round(clamp(
      point.y,
      safeFrame.y,
      safeFrame.y + safeFrame.height - effectiveOffsetY - radiusY
    )),
  };
}

function clampBoxTopLeft(point, sourceBox, frame) {
  const safeFrame = normalizeFrame(frame) ?? DEFAULT_FRAME;
  const width = nonNegativeNumber(sourceBox?.width, 0);
  const height = nonNegativeNumber(sourceBox?.height, 0);
  return {
    x: round(clamp(point.x, safeFrame.x, safeFrame.x + safeFrame.width - width)),
    y: round(clamp(point.y, safeFrame.y, safeFrame.y + safeFrame.height - height)),
  };
}

function normalizeFrame(frame) {
  const width = positiveNumber(frame?.width, 0);
  const height = positiveNumber(frame?.height, 0);
  if (!width || !height) return null;
  return {
    x: finiteNumber(frame?.x, 0),
    y: finiteNumber(frame?.y, 0),
    width,
    height,
  };
}

function normalizeBox(box) {
  const width = positiveNumber(box?.width, 0);
  const height = positiveNumber(box?.height, 0);
  if (!width || !height || !Number.isFinite(Number(box?.x)) || !Number.isFinite(Number(box?.y))) {
    return null;
  }
  return {
    x: Number(box.x),
    y: Number(box.y),
    width,
    height,
  };
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(finiteNumber(value, min), min), max);
}

function finiteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function positiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function nonNegativeNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function round(value, digits = 3) {
  const scale = 10 ** digits;
  return Math.round(finiteNumber(value, 0) * scale) / scale;
}
