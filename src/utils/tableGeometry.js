import { normalizeTableCapacity, normalizeTableType } from './constants.js';
import {
  TABLE_CUSTOM_SHAPE_CENTER,
  normalizeTableCustomShape,
} from './tableCustomShape.js';

export const TABLE_GEOMETRY_TYPES = [
  'round',
  'long',
  'square',
  'oval',
  'head',
  'custom',
];

export const TABLE_GEOMETRY_DEFAULTS = {
  diagramSize: 260,
  centerX: 130,
  centerY: 130,
  seatRadius: 26,
  labelOffset: 34,
};

const GEOMETRY_BY_TYPE = {
  round: {
    surface: { kind: 'circle', r: 72 },
    orbit: { kind: 'circle', r: 108 },
    seats: { kind: 'ellipse', rx: 108, ry: 108 },
    labelBox: { width: 144, height: 144 },
  },
  oval: {
    surface: { kind: 'ellipse', rx: 90, ry: 58 },
    orbit: { kind: 'ellipse', rx: 112, ry: 92 },
    seats: { kind: 'ellipse', rx: 112, ry: 92 },
    labelBox: { width: 166, height: 106 },
  },
  long: {
    surface: { kind: 'rect', width: 174, height: 78, rx: 28 },
    orbit: { kind: 'rect', width: 224, height: 142, rx: 42 },
    seats: { kind: 'rect', width: 224, height: 142 },
    labelBox: { width: 154, height: 72 },
  },
  square: {
    surface: { kind: 'rect', width: 130, height: 130, rx: 18 },
    orbit: { kind: 'rect', width: 216, height: 216, rx: 28 },
    seats: { kind: 'rect', width: 216, height: 216 },
    labelBox: { width: 118, height: 118 },
  },
  head: {
    surface: { kind: 'ellipse', rx: 94, ry: 60 },
    orbit: { kind: 'ellipse', rx: 118, ry: 92 },
    seats: { kind: 'ellipse', rx: 118, ry: 92 },
    labelBox: { width: 174, height: 110 },
    accents: [
      { kind: 'ellipse', rx: 78, ry: 48 },
    ],
  },
  custom: {
    surface: { kind: 'polygon', sides: 6, rx: 80, ry: 68, rotation: Math.PI / 6 },
    orbit: { kind: 'polygon', sides: 6, rx: 112, ry: 100, rotation: Math.PI / 6 },
    seats: { kind: 'polygon', sides: 6, rx: 112, ry: 100, rotation: Math.PI / 6 },
    labelBox: { width: 146, height: 116 },
  },
};

export function buildTableGeometry(tableType, capacity, options = {}) {
  const type = normalizeTableType(tableType);
  const seatCount = normalizeTableCapacity(capacity);
  const centerX = numberOr(options.centerX, TABLE_GEOMETRY_DEFAULTS.centerX);
  const centerY = numberOr(options.centerY, TABLE_GEOMETRY_DEFAULTS.centerY);
  const seatRadius = numberOr(options.seatRadius, TABLE_GEOMETRY_DEFAULTS.seatRadius);
  const labelOffset = numberOr(options.labelOffset, TABLE_GEOMETRY_DEFAULTS.labelOffset);
  const customShape = type === 'custom' ? normalizeTableCustomShape(options.customShape) : null;
  const config = customShape
    ? buildCustomGeometryConfig(customShape, centerX, centerY)
    : GEOMETRY_BY_TYPE[type] ?? GEOMETRY_BY_TYPE.round;

  const surface = resolveShape(config.surface, centerX, centerY);
  const orbit = resolveShape(config.orbit, centerX, centerY);
  const accents = (config.accents ?? []).map(shape => resolveShape(shape, centerX, centerY));
  const seats = resolveSeatPositions(config.seats, seatCount, centerX, centerY, labelOffset);
  const labelBox = {
    width: config.labelBox.width,
    height: config.labelBox.height,
    left: centerX - config.labelBox.width / 2,
    top: centerY - config.labelBox.height / 2,
  };

  return {
    type,
    centerX,
    centerY,
    capacity: seatCount,
    surface,
    orbit,
    accents,
    seats,
    labelBox,
    bounds: buildGeometryBounds({ centerX, centerY, surface, orbit, accents, seats, seatRadius }),
  };
}

function numberOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function resolveShape(shape, centerX, centerY) {
  if (shape.kind === 'circle') {
    return {
      kind: 'circle',
      cx: centerX,
      cy: centerY,
      r: shape.r,
    };
  }

  if (shape.kind === 'ellipse') {
    return {
      kind: 'ellipse',
      cx: centerX,
      cy: centerY,
      rx: shape.rx,
      ry: shape.ry,
    };
  }

  if (shape.kind === 'rect') {
    return {
      kind: 'rect',
      x: centerX - shape.width / 2,
      y: centerY - shape.height / 2,
      width: shape.width,
      height: shape.height,
      rx: shape.rx ?? 0,
    };
  }

  return {
    kind: 'polygon',
    points: Array.isArray(shape.points)
      ? clonePoints(shape.points)
      : regularPolygonPoints(centerX, centerY, shape.sides, shape.rx, shape.ry, shape.rotation ?? 0),
  };
}

function resolveSeatPositions(seatShape, count, centerX, centerY, labelOffset) {
  const points = seatShape.kind === 'rect'
    ? pointsOnRectPerimeter(centerX, centerY, seatShape.width, seatShape.height, count)
    : seatShape.kind === 'polygon'
      ? pointsOnPolygonPerimeter(
        Array.isArray(seatShape.points)
          ? clonePoints(seatShape.points)
          : regularPolygonPoints(centerX, centerY, seatShape.sides, seatShape.rx, seatShape.ry, seatShape.rotation ?? 0),
        count
      )
      : pointsOnEllipse(centerX, centerY, seatShape.rx, seatShape.ry, count);

  return points.map((point, index) => {
    const vectorX = point.x - centerX;
    const vectorY = point.y - centerY;
    const length = Math.hypot(vectorX, vectorY) || 1;
    const unitX = vectorX / length;
    const unitY = vectorY / length;

    return {
      index,
      x: point.x,
      y: point.y,
      labelX: point.x + unitX * labelOffset,
      labelY: point.y + unitY * labelOffset + 5,
      textAnchor: unitX > 0.28 ? 'start' : unitX < -0.28 ? 'end' : 'middle',
    };
  });
}

function buildCustomGeometryConfig(customShape, centerX, centerY) {
  const surfacePoints = translateCustomPoints(customShape.surface.points, centerX, centerY);
  const seatPathPoints = translateCustomPoints(
    expandPointsFromCentroid(customShape.seatPath.points, customShape.seatOffset),
    centerX,
    centerY
  );
  const labelBox = buildCustomLabelBox(customShape.surface.points);

  return {
    surface: { kind: 'polygon', points: surfacePoints },
    orbit: { kind: 'polygon', points: seatPathPoints },
    seats: { kind: 'polygon', points: seatPathPoints },
    labelBox,
  };
}

function translateCustomPoints(points, centerX, centerY) {
  return points.map(point => ({
    x: centerX + point.x - TABLE_CUSTOM_SHAPE_CENTER.x,
    y: centerY + point.y - TABLE_CUSTOM_SHAPE_CENTER.y,
  }));
}

function expandPointsFromCentroid(points, offset) {
  const centroid = polygonCentroid(points);
  return points.map(point => {
    const vectorX = point.x - centroid.x;
    const vectorY = point.y - centroid.y;
    const length = Math.hypot(vectorX, vectorY) || 1;
    return {
      x: point.x + (vectorX / length) * offset,
      y: point.y + (vectorY / length) * offset,
    };
  });
}

function polygonCentroid(points) {
  const average = points.reduce(
    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
    { x: 0, y: 0 }
  );
  return {
    x: average.x / points.length,
    y: average.y / points.length,
  };
}

function buildCustomLabelBox(points) {
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const width = clamp(Math.max(...xs) - Math.min(...xs) - 20, 96, 158);
  const height = clamp(Math.max(...ys) - Math.min(...ys) - 20, 66, 136);

  return { width, height };
}

function pointsOnEllipse(centerX, centerY, radiusX, radiusY, count) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count - Math.PI / 2;
    return {
      x: centerX + radiusX * Math.cos(angle),
      y: centerY + radiusY * Math.sin(angle),
    };
  });
}

function pointsOnRectPerimeter(centerX, centerY, width, height, count) {
  const halfW = width / 2;
  const halfH = height / 2;
  const perimeter = 2 * width + 2 * height;

  return Array.from({ length: count }, (_, index) => {
    const distance = (index / count) * perimeter;
    const point = pointOnRectPath(distance, halfW, halfH, width, height, perimeter);
    return {
      x: centerX + point.x,
      y: centerY + point.y,
    };
  });
}

function pointOnRectPath(distance, halfW, halfH, width, height, perimeter) {
  const d = ((distance % perimeter) + perimeter) % perimeter;

  if (d <= halfW) return { x: d, y: -halfH };
  if (d <= halfW + height) return { x: halfW, y: -halfH + (d - halfW) };
  if (d <= halfW + height + width) return { x: halfW - (d - halfW - height), y: halfH };
  if (d <= halfW + height + width + height) {
    return { x: -halfW, y: halfH - (d - halfW - height - width) };
  }

  return { x: -halfW + (d - halfW - height - width - height), y: -halfH };
}

function regularPolygonPoints(centerX, centerY, sides, radiusX, radiusY, rotation = 0) {
  return Array.from({ length: sides }, (_, index) => {
    const angle = rotation - Math.PI / 2 + (2 * Math.PI * index) / sides;
    return {
      x: centerX + radiusX * Math.cos(angle),
      y: centerY + radiusY * Math.sin(angle),
    };
  });
}

function pointsOnPolygonPerimeter(vertices, count) {
  const segments = vertices.map((point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    return {
      from: point,
      to: next,
      length: Math.hypot(next.x - point.x, next.y - point.y),
    };
  });
  const perimeter = segments.reduce((sum, segment) => sum + segment.length, 0);

  return Array.from({ length: count }, (_, index) => {
    let distance = (index / count) * perimeter;
    for (const segment of segments) {
      if (distance <= segment.length) {
        const ratio = segment.length === 0 ? 0 : distance / segment.length;
        return {
          x: segment.from.x + (segment.to.x - segment.from.x) * ratio,
          y: segment.from.y + (segment.to.y - segment.from.y) * ratio,
        };
      }
      distance -= segment.length;
    }

    return vertices[0];
  });
}

function buildGeometryBounds({ centerX, centerY, surface, orbit, accents, seats, seatRadius }) {
  const points = [
    ...shapeBoundsPoints(surface),
    ...shapeBoundsPoints(orbit),
    ...accents.flatMap(shapeBoundsPoints),
    ...seats.flatMap(seat => [
      { x: seat.x - seatRadius, y: seat.y - seatRadius },
      { x: seat.x + seatRadius, y: seat.y + seatRadius },
      { x: seat.labelX, y: seat.labelY },
    ]),
    { x: centerX, y: centerY },
  ];

  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

function clonePoints(points) {
  return points.map(point => ({ x: point.x, y: point.y }));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function shapeBoundsPoints(shape) {
  if (shape.kind === 'circle') {
    return [
      { x: shape.cx - shape.r, y: shape.cy - shape.r },
      { x: shape.cx + shape.r, y: shape.cy + shape.r },
    ];
  }
  if (shape.kind === 'ellipse') {
    return [
      { x: shape.cx - shape.rx, y: shape.cy - shape.ry },
      { x: shape.cx + shape.rx, y: shape.cy + shape.ry },
    ];
  }
  if (shape.kind === 'rect') {
    return [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.width, y: shape.y + shape.height },
    ];
  }
  return shape.points;
}
