import { VENUE_CUSTOM_SHAPE_POINTS } from './constants.js';

export const VENUE_CUSTOM_SHAPE_VERSION = 1;
export const MIN_VENUE_CUSTOM_SHAPE_POINTS = 3;
export const MAX_VENUE_CUSTOM_SHAPE_POINTS = 12;

const POINT_MIN = 0;
const POINT_MAX = 100;
const MIN_POINT_DISTANCE = 2;
const MIN_POLYGON_AREA = 80;

export function createDefaultVenueCustomShape() {
  return {
    version: VENUE_CUSTOM_SHAPE_VERSION,
    points: clonePoints(VENUE_CUSTOM_SHAPE_POINTS),
  };
}

export function normalizeVenueCustomShape(value) {
  if (!value || typeof value !== 'object') return null;

  const points = normalizePointList(
    value.points ?? value.surface?.points ?? value.surface ?? value
  );
  if (!points) return null;

  return {
    version: VENUE_CUSTOM_SHAPE_VERSION,
    points,
  };
}

export function resolveVenueCustomShape(value) {
  return normalizeVenueCustomShape(value) ?? createDefaultVenueCustomShape();
}

export function updateVenueCustomShapePoint(shape, pointIndex, point) {
  const currentShape = resolveVenueCustomShape(shape);
  if (!Number.isInteger(pointIndex) || pointIndex < 0 || pointIndex >= currentShape.points.length) {
    return currentShape;
  }

  const nextPoint = normalizePoint(point);
  if (!nextPoint) return currentShape;

  const points = currentShape.points.map((currentPoint, index) =>
    index === pointIndex ? nextPoint : currentPoint
  );

  return normalizeVenueCustomShape({ points }) ?? currentShape;
}

export function insertVenueCustomShapePoint(shape, point) {
  const currentShape = resolveVenueCustomShape(shape);
  if (currentShape.points.length >= MAX_VENUE_CUSTOM_SHAPE_POINTS) return currentShape;

  const nextPoint = normalizePoint(point);
  if (!nextPoint) return currentShape;

  const insertIndex = findNearestSegmentInsertIndex(currentShape.points, nextPoint);
  const points = [
    ...currentShape.points.slice(0, insertIndex),
    nextPoint,
    ...currentShape.points.slice(insertIndex),
  ];

  return normalizeVenueCustomShape({ points }) ?? currentShape;
}

export function removeVenueCustomShapePoint(shape, pointIndex) {
  const currentShape = resolveVenueCustomShape(shape);
  if (
    currentShape.points.length <= MIN_VENUE_CUSTOM_SHAPE_POINTS ||
    !Number.isInteger(pointIndex) ||
    pointIndex < 0 ||
    pointIndex >= currentShape.points.length
  ) {
    return currentShape;
  }

  const points = currentShape.points.filter((_, index) => index !== pointIndex);
  return normalizeVenueCustomShape({ points }) ?? currentShape;
}

export function moveVenueCustomShape(shape, delta) {
  const currentShape = resolveVenueCustomShape(shape);
  const dx = Number(delta?.x ?? delta?.dx ?? 0);
  const dy = Number(delta?.y ?? delta?.dy ?? 0);
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
    return currentShape;
  }

  const bounds = getPointBounds(currentShape.points);
  const clampedDx = clamp(dx, POINT_MIN - bounds.minX, POINT_MAX - bounds.maxX);
  const clampedDy = clamp(dy, POINT_MIN - bounds.minY, POINT_MAX - bounds.maxY);
  if (clampedDx === 0 && clampedDy === 0) return currentShape;

  const points = currentShape.points.map(point => ({
    x: roundPoint(point.x + clampedDx),
    y: roundPoint(point.y + clampedDy),
  }));

  return normalizeVenueCustomShape({ points }) ?? currentShape;
}

export function scaleVenueCustomShapePoints(shape, box) {
  const currentShape = resolveVenueCustomShape(shape);
  return currentShape.points.map(point => ({
    x: box.x + (box.width * point.x / 100),
    y: box.y + (box.height * point.y / 100),
  }));
}

export function toVenueCustomShapeSvgPoints(points = []) {
  return points.map(point => formatPoint(point.x) + ',' + formatPoint(point.y)).join(' ');
}

function normalizePointList(value) {
  const points = listPoints(value)
    .map(normalizePoint)
    .filter(Boolean)
    .slice(0, MAX_VENUE_CUSTOM_SHAPE_POINTS);

  const deduped = collapseNearbyPoints(points);
  if (deduped.length < MIN_VENUE_CUSTOM_SHAPE_POINTS) return null;
  if (Math.abs(polygonArea(deduped)) < MIN_POLYGON_AREA) return null;
  return deduped;
}

function normalizePoint(point) {
  const x = Number(Array.isArray(point) ? point[0] : point?.x);
  const y = Number(Array.isArray(point) ? point[1] : point?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  return {
    x: roundPoint(clamp(x, POINT_MIN, POINT_MAX)),
    y: roundPoint(clamp(y, POINT_MIN, POINT_MAX)),
  };
}

function listPoints(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, point]) => point);
}

function collapseNearbyPoints(points) {
  const deduped = [];

  points.forEach(point => {
    const previous = deduped[deduped.length - 1];
    if (!previous || distance(previous, point) >= MIN_POINT_DISTANCE) {
      deduped.push(point);
    }
  });

  if (deduped.length > 1 && distance(deduped[0], deduped[deduped.length - 1]) < MIN_POINT_DISTANCE) {
    deduped.pop();
  }

  return deduped;
}

function findNearestSegmentInsertIndex(points, point) {
  let nearestIndex = 1;
  let nearestDistance = Number.POSITIVE_INFINITY;

  points.forEach((from, index) => {
    const to = points[(index + 1) % points.length];
    const segmentDistance = distanceToSegment(point, from, to);
    if (segmentDistance < nearestDistance) {
      nearestDistance = segmentDistance;
      nearestIndex = index + 1;
    }
  });

  return nearestIndex;
}

function distanceToSegment(point, from, to) {
  const segmentX = to.x - from.x;
  const segmentY = to.y - from.y;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY;
  if (lengthSquared === 0) return distance(point, from);

  const ratio = clamp(
    ((point.x - from.x) * segmentX + (point.y - from.y) * segmentY) / lengthSquared,
    0,
    1
  );
  return distance(point, {
    x: from.x + segmentX * ratio,
    y: from.y + segmentY * ratio,
  });
}

function polygonArea(points) {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2;
}

function distance(left, right) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function getPointBounds(points) {
  return points.reduce((bounds, point) => ({
    minX: Math.min(bounds.minX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxX: Math.max(bounds.maxX, point.x),
    maxY: Math.max(bounds.maxY, point.y),
  }), {
    minX: POINT_MAX,
    minY: POINT_MAX,
    maxX: POINT_MIN,
    maxY: POINT_MIN,
  });
}

function clonePoints(points) {
  return points.map(point => ({ x: point.x, y: point.y }));
}

function roundPoint(value) {
  return Math.round(value * 10) / 10;
}

function formatPoint(value) {
  return String(roundPoint(Number(value) || 0));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
