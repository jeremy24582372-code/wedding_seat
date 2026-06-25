export const TABLE_CUSTOM_SHAPE_VERSION = 1;
export const TABLE_CUSTOM_SHAPE_DIAGRAM_SIZE = 260;
export const TABLE_CUSTOM_SHAPE_CENTER = {
  x: TABLE_CUSTOM_SHAPE_DIAGRAM_SIZE / 2,
  y: TABLE_CUSTOM_SHAPE_DIAGRAM_SIZE / 2,
};

export const MIN_TABLE_CUSTOM_SHAPE_POINTS = 3;
export const MAX_TABLE_CUSTOM_SHAPE_POINTS = 12;
export const DEFAULT_TABLE_CUSTOM_SEAT_OFFSET = 28;

const POINT_MIN = 24;
const POINT_MAX = TABLE_CUSTOM_SHAPE_DIAGRAM_SIZE - 24;
const MIN_POINT_DISTANCE = 4;
const MIN_POLYGON_AREA = 520;
const MIN_SEAT_OFFSET = 12;
const MAX_SEAT_OFFSET = 44;

const DEFAULT_SURFACE_POINTS = [
  { x: 170, y: 50 },
  { x: 222, y: 100 },
  { x: 202, y: 181 },
  { x: 130, y: 214 },
  { x: 58, y: 181 },
  { x: 38, y: 100 },
];

export function createDefaultTableCustomShape() {
  return {
    version: TABLE_CUSTOM_SHAPE_VERSION,
    surface: { points: clonePoints(DEFAULT_SURFACE_POINTS) },
    seatPath: { points: clonePoints(DEFAULT_SURFACE_POINTS) },
    seatOffset: DEFAULT_TABLE_CUSTOM_SEAT_OFFSET,
  };
}

export function normalizeTableCustomShape(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const surfacePoints = normalizePointList(
    value.surface?.points ?? value.points ?? value.surface
  );
  if (!surfacePoints) return null;

  const seatPathPoints = normalizePointList(value.seatPath?.points) ?? clonePoints(surfacePoints);
  const rawSeatOffset = Number(value.seatOffset);

  return {
    version: TABLE_CUSTOM_SHAPE_VERSION,
    surface: { points: surfacePoints },
    seatPath: { points: seatPathPoints },
    seatOffset: Number.isFinite(rawSeatOffset)
      ? clamp(rawSeatOffset, MIN_SEAT_OFFSET, MAX_SEAT_OFFSET)
      : DEFAULT_TABLE_CUSTOM_SEAT_OFFSET,
  };
}

export function updateTableCustomShapePoint(shape, pointIndex, point) {
  const currentShape = normalizeTableCustomShape(shape) ?? createDefaultTableCustomShape();
  if (!Number.isInteger(pointIndex) || pointIndex < 0 || pointIndex >= currentShape.surface.points.length) {
    return currentShape;
  }

  const nextPoint = normalizePoint(point);
  if (!nextPoint) return currentShape;

  const points = currentShape.surface.points.map((currentPoint, index) =>
    index === pointIndex ? nextPoint : currentPoint
  );

  return normalizeTableCustomShape({
    ...currentShape,
    surface: { points },
    seatPath: { points },
  }) ?? currentShape;
}

export function insertTableCustomShapePoint(shape, point) {
  const currentShape = normalizeTableCustomShape(shape) ?? createDefaultTableCustomShape();
  if (currentShape.surface.points.length >= MAX_TABLE_CUSTOM_SHAPE_POINTS) return currentShape;

  const nextPoint = normalizePoint(point);
  if (!nextPoint) return currentShape;

  const insertIndex = findNearestSegmentInsertIndex(currentShape.surface.points, nextPoint);
  const points = [
    ...currentShape.surface.points.slice(0, insertIndex),
    nextPoint,
    ...currentShape.surface.points.slice(insertIndex),
  ];

  return normalizeTableCustomShape({
    ...currentShape,
    surface: { points },
    seatPath: { points },
  }) ?? currentShape;
}

export function removeTableCustomShapePoint(shape, pointIndex) {
  const currentShape = normalizeTableCustomShape(shape) ?? createDefaultTableCustomShape();
  if (
    currentShape.surface.points.length <= MIN_TABLE_CUSTOM_SHAPE_POINTS ||
    !Number.isInteger(pointIndex) ||
    pointIndex < 0 ||
    pointIndex >= currentShape.surface.points.length
  ) {
    return currentShape;
  }

  const points = currentShape.surface.points.filter((_, index) => index !== pointIndex);

  return normalizeTableCustomShape({
    ...currentShape,
    surface: { points },
    seatPath: { points },
  }) ?? currentShape;
}

function normalizePointList(value) {
  const points = listPoints(value)
    .map(normalizePoint)
    .filter(Boolean)
    .slice(0, MAX_TABLE_CUSTOM_SHAPE_POINTS);

  const deduped = collapseNearbyPoints(points);
  if (deduped.length < MIN_TABLE_CUSTOM_SHAPE_POINTS) return null;
  if (Math.abs(polygonArea(deduped)) < MIN_POLYGON_AREA) return null;
  return deduped;
}

function normalizePoint(point) {
  const x = Number(Array.isArray(point) ? point[0] : point?.x);
  const y = Number(Array.isArray(point) ? point[1] : point?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  return {
    x: Math.round(clamp(x, POINT_MIN, POINT_MAX)),
    y: Math.round(clamp(y, POINT_MIN, POINT_MAX)),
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

function clonePoints(points) {
  return points.map(point => ({ x: point.x, y: point.y }));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
