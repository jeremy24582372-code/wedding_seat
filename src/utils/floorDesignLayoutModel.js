import {
  DEFAULT_CANVAS_HEIGHT,
  DEFAULT_CANVAS_WIDTH,
  normalizeTableCapacity,
  normalizeTableRotation,
  normalizeTableType,
  normalizeVenueLabelFontSize,
  isLegacyStageVenueElement,
  defaultTablePosition,
  getCategoryVisual,
  normalizeCategory,
} from './constants.js';
import { normalizeTableCustomShape } from './tableCustomShape.js';
import { normalizeVenueCustomShape, resolveVenueCustomShape } from './venueCustomShape.js';
import { buildTableGeometry } from './tableGeometry.js';
import {
  LABEL_DISTANCE_LIMITS,
  SEAT_LOCAL_SECTORS,
} from './weddingFloorSeatAnnotations.js';

export const FLOOR_DESIGN_PAGE = {
  unit: 'mm',
  width: 210,
  height: 297,
  orientation: 'portrait',
};

export const FLOOR_DESIGN_CONTENT_FRAME = {
  x: 14,
  y: 68,
  width: 182,
  height: 198,
};

export const FLOOR_DESIGN_MAX_PAGE_EDGE_MM = 297;
export const FLOOR_DESIGN_MIN_CONTENT_EDGE_MM = 1;

export const FLOOR_DESIGN_SOURCE_TABLE_GEOMETRY = {
  // Mirrors the existing canvas/table coordinate contract used by the legacy export.
  centerOffset: { x: 130, y: 130 },
  footprintRadius: 150,
  seatOrbitRadius: 108,
  seatRadius: 26,
};

const SIGNATURE_VERSION = 'floor-design-layout-v12';
const MIN_FIT_EXTENT = 1;
const DEFAULT_MIN_TABLE_GAP_MM = 4;
const DEFAULT_GUEST_NAME_FONT_SCALE = 1;
const MIN_GUEST_NAME_FONT_SCALE = 0.7;
const MAX_GUEST_NAME_FONT_SCALE = 1.8;
const AXIS_LANE_EPSILON_MM = 0.5;
const CENTER_AISLE_EXTRA_GAP_MM = 8;
const HEADER_META_FONT_SIZE_MM = 4.6;
const HEADER_META_DESCENT_RATIO = 0.34;
const MANUAL_ADJUSTMENT_META_CLEARANCE_MM = 2;
const LAYOUT_MODE_SOURCE_POSITION = 'source-position';
const LAYOUT_MODE_ALIGNED_GRID = 'aligned-grid';

// Header drawn by floor-design-background/OUTPUT.png (1055x1491), which is stretched
// over the whole page: the heart under the title ends on row 421.
const ARTWORK_HEADER_BOTTOM_RATIO = 421 / 1491;
// The couple's names flank that heart: 77.5mm on the 297mm reference page.
const COUPLE_NAME_CENTER_RATIO = 77.5 / FLOOR_DESIGN_PAGE.height;
// Mirrors the SVG name style: 8.5mm font, Chinese part 0.5mm lower, ~0.6em below centre.
const COUPLE_NAME_REACH_MM = 0.5 + 8.5 * 0.6;
const HEADER_CLEARANCE_MM = 1;
// How close header avoidance may bring two things: the label collision padding (0.6mm)
// plus room for positions being rounded to 0.001mm.
const MIN_HEADER_FIT_CLEARANCE_MM = 0.61;
const MAX_HEADER_FIT_CLEARANCE_MM = 60;
const HEADER_SPACE_MESSAGE = '上方標題區的空間不足，部分桌次或姓名仍會蓋住標題或新人姓名。可在互動畫布開啟「畫布大小設定」加大畫布（橫式畫布請優先加高）後重新產生預覽，或直接在預覽中拖動桌子與姓名避開標題。';

function round(value, precision = 3) {
  return Number(value.toFixed(precision));
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePositiveNumber(value, fallback) {
  return isFiniteNumber(value) && value > 0 ? value : fallback;
}

function normalizeNonNegativeNumber(value, fallback) {
  return isFiniteNumber(value) && value >= 0 ? value : fallback;
}

function normalizeFrame(frame = FLOOR_DESIGN_CONTENT_FRAME, fallback = FLOOR_DESIGN_CONTENT_FRAME) {
  return {
    x: isFiniteNumber(frame.x) ? frame.x : fallback.x,
    y: isFiniteNumber(frame.y) ? frame.y : fallback.y,
    width: normalizePositiveNumber(frame.width, fallback.width),
    height: normalizePositiveNumber(frame.height, fallback.height),
  };
}

export function resolveFloorDesignPage(canvasWidth = DEFAULT_CANVAS_WIDTH, canvasHeight = DEFAULT_CANVAS_HEIGHT) {
  const sourceWidth = normalizePositiveNumber(canvasWidth, DEFAULT_CANVAS_WIDTH);
  const sourceHeight = normalizePositiveNumber(canvasHeight, DEFAULT_CANVAS_HEIGHT);
  const aspectRatio = sourceWidth / sourceHeight;
  const isLandscape = aspectRatio > 1;
  const width = isLandscape
    ? FLOOR_DESIGN_MAX_PAGE_EDGE_MM
    : FLOOR_DESIGN_MAX_PAGE_EDGE_MM * aspectRatio;
  const height = isLandscape
    ? FLOOR_DESIGN_MAX_PAGE_EDGE_MM / aspectRatio
    : FLOOR_DESIGN_MAX_PAGE_EDGE_MM;

  return {
    unit: 'mm',
    width: round(width),
    height: round(height),
    orientation: isLandscape ? 'landscape' : 'portrait',
    aspectRatio: round(aspectRatio, 6),
  };
}

export function resolveFloorDesignContentFrame(page = FLOOR_DESIGN_PAGE) {
  const pageWidth = normalizePositiveNumber(page.width, FLOOR_DESIGN_PAGE.width);
  const pageHeight = normalizePositiveNumber(page.height, FLOOR_DESIGN_PAGE.height);
  const marginX = round(Math.min(18, Math.max(3, pageWidth * 0.067)));
  const headerHeight = round(Math.min(68, Math.max(12, pageHeight * 0.23)));
  const legendHeight = round(Math.min(31, Math.max(8, pageHeight * 0.105)));
  const gap = round(Math.min(8, Math.max(2, pageHeight * 0.02)));

  return normalizeFrame(
    {
      x: marginX,
      y: headerHeight,
      width: Math.max(FLOOR_DESIGN_MIN_CONTENT_EDGE_MM, pageWidth - marginX * 2),
      height: Math.max(
        FLOOR_DESIGN_MIN_CONTENT_EDGE_MM,
        pageHeight - headerHeight - legendHeight - gap
      ),
    },
    FLOOR_DESIGN_CONTENT_FRAME
  );
}

function pageScale(page = FLOOR_DESIGN_PAGE) {
  const widthScale = normalizePositiveNumber(page.width, FLOOR_DESIGN_PAGE.width) / FLOOR_DESIGN_PAGE.width;
  const heightScale = normalizePositiveNumber(page.height, FLOOR_DESIGN_PAGE.height) / FLOOR_DESIGN_PAGE.height;
  return normalizePositiveNumber(Math.min(widthScale, heightScale), 1);
}

export function resolveFloorDesignHeaderMetrics(page = FLOOR_DESIGN_PAGE, contentFrame = FLOOR_DESIGN_CONTENT_FRAME) {
  const normalizedFrame = normalizeFrame(contentFrame);
  const scale = pageScale(page);
  const headerBottom = normalizedFrame.y;
  const coupleY = Math.max(12 * scale, headerBottom * 0.36);
  const ruleY = Math.max(coupleY + 5.4 * scale, headerBottom * 0.47);
  const titleY = Math.max(ruleY + 8.2 * scale, headerBottom * 0.64);
  const metaY = Math.min(headerBottom - 4.2 * scale, Math.max(titleY + 7.2 * scale, headerBottom * 0.79));
  const metaTextBottomY = metaY + HEADER_META_FONT_SIZE_MM * scale * HEADER_META_DESCENT_RATIO;
  const pageHeight = normalizePositiveNumber(page.height, FLOOR_DESIGN_PAGE.height);
  const coupleNameY = pageHeight * COUPLE_NAME_CENTER_RATIO;
  // Automatic placement stays below this line; manual adjustments may still cross it.
  const safeBottomY = Math.max(
    pageHeight * ARTWORK_HEADER_BOTTOM_RATIO,
    coupleNameY + COUPLE_NAME_REACH_MM * clamp(scale, 0.58, 1.08)
  ) + HEADER_CLEARANCE_MM;

  return {
    scale: round(scale, 6),
    coupleNameY: round(coupleNameY),
    safeBottomY: round(safeBottomY),
    coupleY: round(coupleY),
    ruleY: round(ruleY),
    titleY: round(titleY),
    metaY: round(metaY),
    metaTextBottomY: round(metaTextBottomY),
    manualAdjustmentClearanceMm: MANUAL_ADJUSTMENT_META_CLEARANCE_MM,
  };
}

export function resolveFloorDesignManualAdjustmentFrame(page = FLOOR_DESIGN_PAGE, contentFrame = FLOOR_DESIGN_CONTENT_FRAME) {
  const normalizedFrame = normalizeFrame(contentFrame);
  const headerMetrics = resolveFloorDesignHeaderMetrics(page, normalizedFrame);
  const frameBottom = normalizedFrame.y + normalizedFrame.height;
  const topY = Math.min(
    normalizedFrame.y,
    Math.max(0, headerMetrics.metaTextBottomY + MANUAL_ADJUSTMENT_META_CLEARANCE_MM)
  );

  return normalizeFrame(
    {
      x: normalizedFrame.x,
      y: round(topY),
      width: normalizedFrame.width,
      height: Math.max(FLOOR_DESIGN_MIN_CONTENT_EDGE_MM, round(frameBottom - topY)),
    },
    normalizedFrame
  );
}

function normalizeLabelOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([guestId, point]) =>
        typeof guestId === 'string' &&
        guestId.trim() &&
        point &&
        isFiniteNumber(point.x) &&
        isFiniteNumber(point.y)
      )
      .map(([guestId, point]) => [
        guestId,
        {
          x: round(point.x),
          y: round(point.y),
        },
      ])
  );
}

export function normalizeVenueElementOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([id, point]) =>
        typeof id === 'string' &&
        id.trim() &&
        point &&
        isFiniteNumber(point.x) &&
        isFiniteNumber(point.y)
      )
      .map(([id, point]) => [
        id,
        {
          x: round(point.x),
          y: round(point.y),
        },
      ])
  );
}

function normalizeTableOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([tableId, point]) =>
        typeof tableId === 'string' &&
        tableId.trim() &&
        point &&
        isFiniteNumber(point.x) &&
        isFiniteNumber(point.y)
      )
      .map(([tableId, point]) => [
        tableId,
        {
          x: round(point.x),
          y: round(point.y),
        },
      ])
  );
}

function buildLabelOverrideSignature(labelOverrides) {
  const entries = Object.entries(labelOverrides ?? {});
  if (entries.length === 0) return 'none';

  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([guestId, point]) => `${guestId}:${round(point.x)},${round(point.y)}`)
    .join('|');
}

function buildVenueElementOverrideSignature(venueOverrides) {
  const entries = Object.entries(venueOverrides ?? {});
  if (entries.length === 0) return 'none';

  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, point]) => `${id}:${round(point.x)},${round(point.y)}`)
    .join('|');
}

function buildTableOverrideSignature(tableOverrides) {
  const entries = Object.entries(tableOverrides ?? {});
  if (entries.length === 0) return 'none';

  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, point]) => `${id}:${round(point.x)},${round(point.y)}`)
    .join('|');
}

function listVenueElementValues(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.values(value);
}

function normalizeVenueElementType(value) {
  const normalized = String(value ?? 'custom').trim() || 'custom';
  return normalized === 'stage' ? 'rectangle' : normalized;
}

function normalizeVenueElementLabel(element, fallback) {
  if (!element || !Object.prototype.hasOwnProperty.call(element, 'label') || element.label == null) {
    return fallback;
  }

  return String(element.label).trim();
}

function normalizeVenueElementRecord(element, index) {
  const id = String(element?.id ?? '').trim() || 'venue-' + (index + 1);
  const label = normalizeVenueElementLabel(element, '場地元素');
  if (isLegacyStageVenueElement(element)) return null;

  const type = normalizeVenueElementType(element?.type);
  const x = Number(element?.x);
  const y = Number(element?.y);
  const width = Number(element?.width);
  const height = Number(element?.height);
  const rotation = Number(element?.rotation);
  const customShape = type === 'custom-shape' ? resolveVenueCustomShape(element?.customShape) : undefined;

  return {
    id,
    type,
    label,
    x: isFiniteNumber(x) ? x : 120,
    y: isFiniteNumber(y) ? y : 120,
    width: normalizePositiveNumber(width, 160),
    height: normalizePositiveNumber(height, 64),
    rotation: isFiniteNumber(rotation) ? round(((rotation % 360) + 360) % 360) : 0,
    labelFontSize: normalizeVenueLabelFontSize(element?.labelFontSize),
    customShape,
  };
}

function resolveVenueElementEntries(state) {
  return listVenueElementValues(state?.venueElements)
    .map((element, index) => normalizeVenueElementRecord(element, index))
    .filter(Boolean);
}

function buildVenueElementLayouts(entries, transform, overrides = {}, manualAdjustmentFrame = FLOOR_DESIGN_CONTENT_FRAME) {
  return entries.map(element => {
    const sourceBox = {
      x: round(element.x),
      y: round(element.y),
      width: round(element.width),
      height: round(element.height),
      centerX: round(element.x + element.width / 2),
      centerY: round(element.y + element.height / 2),
    };

    const printWidth = round(element.width * transform.scalePxToMm);
    const printHeight = round(element.height * transform.scalePxToMm);

    // Use manual override point if available, otherwise transform original source point.
    const override = overrides[element.id];
    const printTopLeft = override
      ? clampBoxTopLeftToFrame(
        { x: override.x, y: override.y },
        { width: printWidth, height: printHeight },
        manualAdjustmentFrame
      )
      : transformPoint({ x: element.x, y: element.y }, transform);
    const printCenter = {
      x: printTopLeft.x + printWidth / 2,
      y: printTopLeft.y + printHeight / 2,
    };
    const printBox = {
      x: round(printTopLeft.x),
      y: round(printTopLeft.y),
      width: printWidth,
      height: printHeight,
      centerX: round(printCenter.x),
      centerY: round(printCenter.y),
    };

    const printLabelFontSize = computeVenuePrintFontSize(element.labelFontSize);

    return {
      id: element.id,
      type: element.type,
      label: element.label,
      rotation: element.rotation,
      labelFontSize: element.labelFontSize,
      printLabelFontSize: round(printLabelFontSize),
      customShape: element.customShape,
      sourceBox,
      printBox,
    };
  });
}

function computeVenuePrintFontSize(canvasFontSize) {
  // Table label print size is fixed at 3.2mm.
  // The visual reference size of a table label on the canvas is approx 16px.
  // We compute the ratio to map venue canvas font size to a visually proportionate print size.
  const TABLE_LABEL_CANVAS_REF_SIZE = 16;
  const TABLE_LABEL_PRINT_SIZE = 3.2;
  const scaleRatio = TABLE_LABEL_PRINT_SIZE / TABLE_LABEL_CANVAS_REF_SIZE;
  
  const rawSize = (Number(canvasFontSize) || 14) * scaleRatio;
  // Clamp to reasonable print sizes [1.5mm, 12mm]
  return Math.min(12, Math.max(1.5, rawSize));
}

function buildVenueElementSignature(venueElements = []) {
  if (venueElements.length === 0) return 'none';

  return venueElements
    .map(element => [
      element.id,
      element.type,
      element.label,
      element.rotation,
      'font:' + element.labelFontSize + ',' + element.printLabelFontSize,
      'shape:' + buildVenueCustomShapeSignature(element.customShape),
      element.sourceBox.x + ',' + element.sourceBox.y + ',' + element.sourceBox.width + ',' + element.sourceBox.height,
      element.printBox.x + ',' + element.printBox.y + ',' + element.printBox.width + ',' + element.printBox.height,
    ].join('@'))
    .join('|');
}

function buildVenueCustomShapeSignature(customShape) {
  const normalized = normalizeVenueCustomShape(customShape);
  if (!normalized) return 'none';

  return 'v' + normalized.version + '|' + normalized.points
    .map(point => round(point.x) + ',' + round(point.y))
    .join(';');
}

function buildCustomShapeSignature(customShape) {
  const normalized = normalizeTableCustomShape(customShape);
  if (!normalized) return 'none';

  const pointSignature = points => points
    .map(point => round(point.x) + ',' + round(point.y))
    .join(';');

  return [
    'v' + normalized.version,
    'surface:' + pointSignature(normalized.surface.points),
    'seat:' + pointSignature(normalized.seatPath.points),
    'offset:' + round(normalized.seatOffset),
  ].join('|');
}

function buildSourceTableGeometry(table, tableGeometry) {
  return buildTableGeometry(table.type, table.capacity, {
    centerX: tableGeometry.centerOffset.x,
    centerY: tableGeometry.centerOffset.y,
    seatRadius: tableGeometry.seatRadius,
    rotationDeg: table.rotation,
    customShape: table.customShape,
  });
}

function transformGeometryPoint(point, geometry, printCenter, scale) {
  return {
    x: round(printCenter.x + (point.x - geometry.centerX) * scale),
    y: round(printCenter.y + (point.y - geometry.centerY) * scale),
  };
}

function transformGeometryBox(box, geometry, printCenter, scale) {
  const topLeft = transformGeometryPoint({ x: box.left ?? box.x, y: box.top ?? box.y }, geometry, printCenter, scale);
  return {
    x: topLeft.x,
    y: topLeft.y,
    width: round(box.width * scale),
    height: round(box.height * scale),
  };
}

function transformGeometryBounds(bounds, geometry, printCenter, scale) {
  const topLeft = transformGeometryPoint({ x: bounds.left, y: bounds.top }, geometry, printCenter, scale);
  const bottomRight = transformGeometryPoint({ x: bounds.right, y: bounds.bottom }, geometry, printCenter, scale);
  return {
    left: topLeft.x,
    top: topLeft.y,
    right: bottomRight.x,
    bottom: bottomRight.y,
    width: round(bottomRight.x - topLeft.x),
    height: round(bottomRight.y - topLeft.y),
  };
}

function transformGeometryShape(shape, geometry, printCenter, scale) {
  if (shape.kind === 'circle') {
    const center = transformGeometryPoint({ x: shape.cx, y: shape.cy }, geometry, printCenter, scale);
    return { kind: 'circle', cx: center.x, cy: center.y, r: round(shape.r * scale) };
  }

  if (shape.kind === 'ellipse') {
    const center = transformGeometryPoint({ x: shape.cx, y: shape.cy }, geometry, printCenter, scale);
    return {
      kind: 'ellipse',
      cx: center.x,
      cy: center.y,
      rx: round(shape.rx * scale),
      ry: round(shape.ry * scale),
      rotation: round(Number(shape.rotation ?? 0)),
    };
  }

  if (shape.kind === 'rect') {
    const topLeft = transformGeometryPoint({ x: shape.x, y: shape.y }, geometry, printCenter, scale);
    const center = transformGeometryPoint({
      x: shape.cx ?? shape.x + shape.width / 2,
      y: shape.cy ?? shape.y + shape.height / 2,
    }, geometry, printCenter, scale);
    return {
      kind: 'rect',
      x: topLeft.x,
      y: topLeft.y,
      width: round(shape.width * scale),
      height: round(shape.height * scale),
      rx: round((shape.rx ?? 0) * scale),
      rotation: round(Number(shape.rotation ?? 0)),
      cx: center.x,
      cy: center.y,
    };
  }

  return {
    kind: 'polygon',
    points: shape.points.map(point => transformGeometryPoint(point, geometry, printCenter, scale)),
  };
}

function buildPrintTableGeometry(geometry, printCenter, transform) {
  const scale = transform.scalePxToMm;
  return {
    type: geometry.type,
    rotation: geometry.rotation,
    surface: transformGeometryShape(geometry.surface, geometry, printCenter, scale),
    orbit: transformGeometryShape(geometry.orbit, geometry, printCenter, scale),
    accents: (geometry.accents ?? []).map(shape => transformGeometryShape(shape, geometry, printCenter, scale)),
    labelBox: transformGeometryBox(geometry.labelBox, geometry, printCenter, scale),
    bounds: transformGeometryBounds(geometry.bounds, geometry, printCenter, scale),
  };
}

function geometrySeatPoint(geometry, seatIndex) {
  return geometry.seats[seatIndex] ?? geometry.seats[0] ?? { x: geometry.centerX, y: geometry.centerY };
}

function normalizePoint(value) {
  if (!value || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) {
    return null;
  }

  return {
    x: value.x,
    y: value.y,
  };
}

function resolveTablePosition(table, originalIndex, tablePositions) {
  const storedPosition = table?.id ? normalizePoint(tablePositions?.[table.id]) : null;
  if (storedPosition) {
    return {
      topLeft: storedPosition,
      positionSource: 'stored',
      usedDefaultPosition: false,
    };
  }

  return {
    topLeft: defaultTablePosition(originalIndex),
    positionSource: 'default',
    usedDefaultPosition: true,
  };
}

function resolveTableEntries(state, tableGeometry) {
  const tables = Array.isArray(state?.tables) ? state.tables : [];
  const guests = Array.isArray(state?.guests) ? state.guests : [];
  const tablePositions = state?.tablePositions ?? {};
  const guestById = new Map(guests.map(guest => [guest.id, guest]));

  return tables.map((table, originalIndex) => {
    const resolved = resolveTablePosition(table, originalIndex, tablePositions);
    const center = {
      x: resolved.topLeft.x + tableGeometry.centerOffset.x,
      y: resolved.topLeft.y + tableGeometry.centerOffset.y,
    };
    const rawGuestIds = Array.isArray(table?.guestIds) ? table.guestIds : [];
    const capacity = normalizeTableCapacity(table?.seats);
    const type = normalizeTableType(table?.type);
    const rotation = normalizeTableRotation(table?.rotation, type);
    const customShape = type === 'custom' ? normalizeTableCustomShape(table?.customShape) : null;
    const seats = Array.from({ length: capacity }, (_, seatIndex) => {
      const guestId = rawGuestIds[seatIndex] ?? null;
      const guest = guestId ? guestById.get(guestId) ?? null : null;
      const category = guest ? normalizeCategory(guest.category) : null;
      const categoryVisual = category ? getCategoryVisual(category) : null;

      return {
        seatIndex,
        seatNumber: seatIndex + 1,
        guestId: guest?.id ?? null,
        guestName: guest?.name ?? null,
        category,
        categoryVisual: categoryVisual
          ? {
            id: categoryVisual.id,
            label: categoryVisual.label,
            printColor: categoryVisual.printColor,
            floorBorder: categoryVisual.floorBorder,
            floorBackground: categoryVisual.floorBackground,
            isBuiltin: categoryVisual.isBuiltin,
          }
          : null,
        isEmpty: !guest,
      };
    });

    return {
      id: table?.id ?? `table-${originalIndex + 1}`,
      label: String(table?.label ?? '').trim(),
      originalIndex,
      table,
      type,
      rotation,
      customShape,
      customShapeSignature: buildCustomShapeSignature(customShape),
      sourceTopLeft: resolved.topLeft,
      sourceCenter: center,
      positionSource: resolved.positionSource,
      usedDefaultPosition: resolved.usedDefaultPosition,
      seats,
      occupancy: seats.filter(seat => !seat.isEmpty).length,
      capacity,
    };
  });
}

function buildBounds(points, padding = 0) {
  if (points.length === 0) {
    return {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      center: { x: 0, y: 0 },
    };
  }

  const minX = Math.min(...points.map(point => point.x)) - padding;
  const minY = Math.min(...points.map(point => point.y)) - padding;
  const maxX = Math.max(...points.map(point => point.x)) + padding;
  const maxY = Math.max(...points.map(point => point.y)) + padding;

  return {
    x: round(minX),
    y: round(minY),
    width: round(maxX - minX),
    height: round(maxY - minY),
    minX: round(minX),
    minY: round(minY),
    maxX: round(maxX),
    maxY: round(maxY),
    center: {
      x: round((minX + maxX) / 2),
      y: round((minY + maxY) / 2),
    },
  };
}

function buildCentroid(points, canvasW = DEFAULT_CANVAS_WIDTH, canvasH = DEFAULT_CANVAS_HEIGHT) {
  if (points.length === 0) {
    return { x: canvasW / 2, y: canvasH / 2 };
  }

  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

function buildPositionTransform({
  contentFrame,
  sourceCentroid,
  sourceCenters,
  tableGeometry,
  canvasWidth: cw = DEFAULT_CANVAS_WIDTH,
  canvasHeight: ch = DEFAULT_CANVAS_HEIGHT,
}) {
  const sourceCenterBoundingBox = buildBounds(sourceCenters);
  const sourceBoundingBox = buildBounds(sourceCenters, tableGeometry.footprintRadius);
  const fitSourceWidth = Math.max(cw, MIN_FIT_EXTENT);
  const fitSourceHeight = Math.max(ch, MIN_FIT_EXTENT);
  const scale = Math.min(contentFrame.width / fitSourceWidth, contentFrame.height / fitSourceHeight);
  const frameCenter = {
    x: contentFrame.x + contentFrame.width / 2,
    y: contentFrame.y + contentFrame.height / 2,
  };
  const translate = {
    x: frameCenter.x - cw / 2 * scale,
    y: frameCenter.y - ch / 2 * scale,
  };

  return {
    sourceCenterBoundingBox,
    sourceBoundingBox,
    transform: {
      type: 'uniform-scale-translate',
      scaleX: round(scale, 6),
      scaleY: round(scale, 6),
      scalePxToMm: round(scale, 6),
      translateX: round(translate.x, 6),
      translateY: round(translate.y, 6),
      sourceCentroid: {
        x: round(sourceCentroid.x),
        y: round(sourceCentroid.y),
      },
      breathingScale: 1,
      sourceCenterOffset: { ...tableGeometry.centerOffset },
      sourceFootprintRadius: tableGeometry.footprintRadius,
    },
  };
}

function transformPoint(point, transform) {
  return {
    x: point.x * transform.scalePxToMm + transform.translateX,
    y: point.y * transform.scalePxToMm + transform.translateY,
  };
}

function clampCenterToFrame(center, radius, frame) {
  return {
    x: clamp(center.x, frame.x + radius, frame.x + frame.width - radius),
    y: clamp(center.y, frame.y + radius, frame.y + frame.height - radius),
  };
}

function groupAxisLanes(values, epsilon = AXIS_LANE_EPSILON_MM) {
  const sorted = values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value || a.index - b.index);
  const lanes = [];

  sorted.forEach(item => {
    const last = lanes[lanes.length - 1];
    if (!last || Math.abs(item.value - last.value) > epsilon) {
      lanes.push({
        value: item.value,
        indexes: [item.index],
      });
      return;
    }

    last.indexes.push(item.index);
    last.value = last.indexes.reduce((sum, index) => sum + values[index], 0) / last.indexes.length;
  });

  return lanes;
}

function resolveCenteredLanePositions(
  laneCount,
  targetDistance,
  minCenter,
  maxCenter,
  anchor,
  centerAisleExtraGapMm = 0
) {
  if (laneCount === 1) return [anchor];

  const appliedCenterAisleExtraGapMm = laneCount % 2 === 0
    ? centerAisleExtraGapMm
    : 0;
  const totalSpan = (laneCount - 1) * targetDistance + appliedCenterAisleExtraGapMm;
  const startPos = anchor - totalSpan / 2;
  const centerAisleStartsAt = laneCount / 2;
  const buildPositions = distance =>
    Array.from({ length: laneCount }, (_, index) =>
      startPos +
      index * distance +
      (index >= centerAisleStartsAt ? appliedCenterAisleExtraGapMm : 0)
    );

  if (startPos >= minCenter && startPos + totalSpan <= maxCenter) {
    return buildPositions(targetDistance);
  }

  const availableSpan = maxCenter - minCenter;
  const evenSpacing = Math.max(
    0,
    (availableSpan - appliedCenterAisleExtraGapMm) / (laneCount - 1)
  );
  return Array.from({ length: laneCount }, (_, index) =>
    minCenter +
    index * evenSpacing +
    (index >= centerAisleStartsAt ? appliedCenterAisleExtraGapMm : 0)
  );
}

function enforceAxisLaneSpacing(
  values,
  radius,
  axisMin,
  axisMax,
  minGapMm,
  centerAisleExtraGapMm = 0
) {
  // Use a proportional epsilon: tables within ~50% of the seat-orbit radius
  // are considered in the same column/row. This tolerates canvas positioning
  // noise where the user aligned tables "roughly" but not pixel-perfect.
  const laneEpsilon = Math.max(AXIS_LANE_EPSILON_MM, radius * 0.5);
  const lanes = groupAxisLanes(values, laneEpsilon);
  const minCenter = axisMin + radius;
  const maxCenter = axisMax - radius;
  const targetDistance = radius * 2 + minGapMm;
  const laneValues = new Array(values.length);
  const anchor = round((minCenter + maxCenter) / 2);

  if (lanes.length === 0) {
    return {
      values: laneValues,
      laneCount: 0,
      requestedGapMm: minGapMm,
      actualMinimumGapMm: null,
      baseMinimumGapMm: null,
      expansionScale: 1,
      anchor,
      movedNegativeCount: 0,
      movedPositiveCount: 0,
      satisfied: true,
    };
  }

  const basePositions = lanes.map(lane => clamp(lane.value, minCenter, maxCenter));
  const baseMinimumCenterDistance = basePositions.length > 1
    ? Math.min(...basePositions.slice(1).map((value, index) => value - basePositions[index]))
    : null;
  const n = lanes.length;

  // Compare requested spacing against the same centered zero-gap baseline.
  // Raw canvas positions may be off-center and would report misleading one-sided movement.
  const positions = resolveCenteredLanePositions(
    n,
    targetDistance,
    minCenter,
    maxCenter,
    anchor,
    centerAisleExtraGapMm
  );
  const baselinePositions = resolveCenteredLanePositions(
    n,
    radius * 2,
    minCenter,
    maxCenter,
    anchor,
    centerAisleExtraGapMm
  );
  const movementDeltas = positions.map((value, index) => value - baselinePositions[index]);

  lanes.forEach((lane, laneIndex) => {
    lane.indexes.forEach(index => {
      laneValues[index] = round(positions[laneIndex]);
    });
  });

  const actualMinimumGapMm = positions.length > 1
    ? round(Math.min(...positions.slice(1).map((value, index) =>
      value - positions[index] - radius * 2
    )))
    : null;

  return {
    values: laneValues,
    laneCount: lanes.length,
    requestedGapMm: minGapMm,
    actualMinimumGapMm,
    baseMinimumGapMm: baseMinimumCenterDistance === null
      ? null
      : round(baseMinimumCenterDistance - radius * 2),
    expansionScale: 1,
    anchor,
    centerAisleExtraGapMm,
    actualCenterAisleGapMm: n > 1 && n % 2 === 0
      ? round(positions[n / 2] - positions[n / 2 - 1] - radius * 2)
      : null,
    movedNegativeCount: movementDeltas.filter(delta => delta < -0.01).length,
    movedPositiveCount: movementDeltas.filter(delta => delta > 0.01).length,
    satisfied: actualMinimumGapMm === null || actualMinimumGapMm >= minGapMm - 0.01,
  };
}

function enforceAxisLaneSpacingWithAnchors(
  values,
  radius,
  axisMin,
  axisMax,
  minGapMm,
  anchorIndexes = [],
  centerAisleExtraGapMm = 0
) {
  const anchorSet = new Set(anchorIndexes);
  const movingIndexes = values
    .map((_, index) => index)
    .filter(index => !anchorSet.has(index));

  if (movingIndexes.length === values.length) {
    return {
      ...enforceAxisLaneSpacing(
        values,
        radius,
        axisMin,
        axisMax,
        minGapMm,
        centerAisleExtraGapMm
      ),
      anchorIndexes: [],
      anchorCount: 0,
    };
  }

  const solution = enforceAxisLaneSpacing(
    movingIndexes.map(index => values[index]),
    radius,
    axisMin,
    axisMax,
    minGapMm,
    centerAisleExtraGapMm
  );
  const minCenter = axisMin + radius;
  const maxCenter = axisMax - radius;
  const resolvedValues = values.map(value => round(clamp(value, minCenter, maxCenter)));

  movingIndexes.forEach((sourceIndex, solutionIndex) => {
    resolvedValues[sourceIndex] = solution.values[solutionIndex];
  });

  return {
    ...solution,
    values: resolvedValues,
    anchorIndexes: [...anchorIndexes],
    anchorCount: anchorIndexes.length,
  };
}

function measureAxisLaneSpacing(values, radius, minGapMm) {
  const laneEpsilon = Math.max(AXIS_LANE_EPSILON_MM, radius * 0.5);
  const lanes = groupAxisLanes(values, laneEpsilon);
  const lanePositions = lanes.map(lane => lane.value).sort((a, b) => a - b);
  const actualMinimumGapMm = lanePositions.length > 1
    ? round(Math.min(...lanePositions.slice(1).map((value, index) =>
      value - lanePositions[index] - radius * 2
    )))
    : null;

  return {
    values: values.map(value => round(value)),
    laneCount: lanes.length,
    requestedGapMm: minGapMm,
    actualMinimumGapMm,
    baseMinimumGapMm: actualMinimumGapMm,
    expansionScale: 1,
    anchor: null,
    movedNegativeCount: 0,
    movedPositiveCount: 0,
    satisfied: actualMinimumGapMm === null || actualMinimumGapMm >= minGapMm - 0.01,
  };
}

function findHorizontalAnchorTableIndexes(tableEntries, centers, radius, frame) {
  if (tableEntries.length < 3) return [];

  const frameCenterX = frame.x + frame.width / 2;
  const candidates = tableEntries
    .map((table, index) => ({ table, center: centers[index], index }))
    .filter(({ table, center, index }) => {
      if (!isHeadTableLabel(table.label)) return false;
      if (Math.abs(center.x - frameCenterX) > radius * 1.5) return false;

      const others = centers.filter((_, otherIndex) => otherIndex !== index);
      const hasTablesOnBothSides =
        others.some(other => other.x < center.x - radius) &&
        others.some(other => other.x > center.x + radius);
      const firstRegularRowY = Math.min(...others.map(other => other.y));
      const sitsAboveRegularRows = center.y + radius * 2 <= firstRegularRowY;

      return hasTablesOnBothSides && sitsAboveRegularRows;
    })
    .sort((a, b) => a.center.y - b.center.y);

  return candidates.length > 0 ? [candidates[0].index] : [];
}

function measureSourcePositionCenters(
  baseCenters,
  radius,
  minHorizontalGapMm,
  minVerticalGapMm
) {
  return {
    centers: baseCenters,
    horizontal: measureAxisLaneSpacing(
      baseCenters.map(center => center.x),
      radius,
      minHorizontalGapMm
    ),
    vertical: measureAxisLaneSpacing(
      baseCenters.map(center => center.y),
      radius,
      minVerticalGapMm
    ),
  };
}

function solveTableCenters(
  baseCenters,
  tableEntries,
  radius,
  frame,
  minHorizontalGapMm,
  minVerticalGapMm,
  centerAisleExtraGapMm = CENTER_AISLE_EXTRA_GAP_MM
) {
  const clampedCenters = baseCenters.map(center => clampCenterToFrame(center, radius, frame));
  const horizontalAnchorIndexes = findHorizontalAnchorTableIndexes(
    tableEntries,
    clampedCenters,
    radius,
    frame
  );
  const horizontal = enforceAxisLaneSpacingWithAnchors(
    clampedCenters.map(center => center.x),
    radius,
    frame.x,
    frame.x + frame.width,
    minHorizontalGapMm,
    horizontalAnchorIndexes,
    horizontalAnchorIndexes.length > 0 ? centerAisleExtraGapMm : 0
  );
  const vertical = enforceAxisLaneSpacing(
    clampedCenters.map(center => center.y),
    radius,
    frame.y,
    frame.y + frame.height,
    minVerticalGapMm
  );

  return {
    centers: clampedCenters.map((_, index) => ({
      x: horizontal.values[index],
      y: vertical.values[index],
    })),
    horizontal,
    vertical,
  };
}


function splitNameLines(name, maxCharsPerLine) {
  const chars = Array.from(String(name ?? '').trim());
  if (chars.length === 0) return [''];
  if (chars.length <= maxCharsPerLine) return [chars.join('')];

  const splitAt = Math.ceil(chars.length / 2);
  return [
    chars.slice(0, splitAt).join(''),
    chars.slice(splitAt).join(''),
  ].filter(Boolean);
}

function fitFloorDesignLabel(name, tableKind, compact = false, fontScale = DEFAULT_GUEST_NAME_FONT_SCALE) {
  const isMain = tableKind === 'main';
  const baseConfig = isMain
    ? {
      minWidth: 11,
      maxWidth: compact ? 20 : 23,
      minHeight: 5.8,
      maxHeight: 8,
      minFontPt: 6.2,
      maxFontPt: 8,
      maxCharsPerLine: compact ? 5 : 6,
      paddingX: compact ? 0.9 : 1.2,
      paddingY: compact ? 0.6 : 0.8,
    }
    : {
      minWidth: compact ? 7.2 : 8,
      maxWidth: compact ? 13.5 : 17,
      minHeight: 4.2,
      maxHeight: 6.6,
      minFontPt: 5.5,
      maxFontPt: 7,
      maxCharsPerLine: compact ? 4 : 5,
      paddingX: compact ? 0.55 : 0.8,
      paddingY: compact ? 0.32 : 0.45,
    };
  const scale = clamp(fontScale, MIN_GUEST_NAME_FONT_SCALE, MAX_GUEST_NAME_FONT_SCALE);
  const config = {
    ...baseConfig,
    minWidth: baseConfig.minWidth * scale,
    maxWidth: baseConfig.maxWidth * scale,
    minHeight: baseConfig.minHeight * scale,
    maxHeight: baseConfig.maxHeight * scale,
    minFontPt: baseConfig.minFontPt * scale,
    maxFontPt: baseConfig.maxFontPt * scale,
    paddingX: baseConfig.paddingX * scale,
    paddingY: baseConfig.paddingY * scale,
  };
  const lines = splitNameLines(name, config.maxCharsPerLine);
  const longestLineLength = Math.max(...lines.map(line => Array.from(line).length), 1);
  const estimatedFont = (config.maxWidth - config.paddingX * 2) / (longestLineLength * 0.36);
  const fontSizePt = Math.max(config.minFontPt, Math.min(config.maxFontPt, estimatedFont));
  const width = Math.min(
    config.maxWidth,
    Math.max(config.minWidth, longestLineLength * fontSizePt * 0.36 + config.paddingX * 2)
  );
  const height = Math.min(
    config.maxHeight,
    Math.max(config.minHeight, lines.length * fontSizePt * 0.36 * 1.08 + config.paddingY * 2)
  );

  return {
    lines,
    fontSizePt: round(fontSizePt),
    width: round(width),
    height: round(height),
    compact,
  };
}

function labelBoxForSector(seatPoint, textFit, sector, gap, dotRadius = 0) {
  const { width, height } = textFit;
  const offset = gap + Math.max(0, dotRadius);
  const horizontalCenter = seatPoint.x - width / 2;
  const verticalCenter = seatPoint.y - height / 2;
  const positions = {
    top: {
      x: horizontalCenter,
      y: seatPoint.y - offset - height,
    },
    'top-right': {
      x: seatPoint.x + offset,
      y: seatPoint.y - offset - height,
    },
    right: {
      x: seatPoint.x + offset,
      y: verticalCenter,
    },
    'bottom-right': {
      x: seatPoint.x + offset,
      y: seatPoint.y + offset,
    },
    bottom: {
      x: horizontalCenter,
      y: seatPoint.y + offset,
    },
    'bottom-left': {
      x: seatPoint.x - offset - width,
      y: seatPoint.y + offset,
    },
    left: {
      x: seatPoint.x - offset - width,
      y: verticalCenter,
    },
    'top-left': {
      x: seatPoint.x - offset - width,
      y: seatPoint.y - offset - height,
    },
  };
  const position = positions[sector] ?? positions.right;

  return {
    x: round(position.x),
    y: round(position.y),
    width: round(width),
    height: round(height),
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function clampLabelBoxToFrame(labelBox, frame) {
  return {
    ...labelBox,
    x: round(clamp(labelBox.x, frame.x, frame.x + frame.width - labelBox.width)),
    y: round(clamp(labelBox.y, frame.y, frame.y + frame.height - labelBox.height)),
  };
}

function clampBoxTopLeftToFrame(point, size, frame) {
  return {
    x: round(clamp(point.x, frame.x, frame.x + frame.width - size.width)),
    y: round(clamp(point.y, frame.y, frame.y + frame.height - size.height)),
  };
}

function nearestPointOnBox(point, box) {
  return {
    x: clamp(point.x, box.x, box.x + box.width),
    y: clamp(point.y, box.y, box.y + box.height),
  };
}

function labelBoxCornerRadius(labelBox) {
  const requestedRadius = Math.max(2.1, labelBox.height / 2);
  return round(Math.min(requestedRadius, labelBox.width / 2, labelBox.height / 2));
}

function nearestPointOnRoundedBox(point, box, cornerRadius = 0) {
  const radius = Math.min(
    Math.max(0, cornerRadius),
    box.width / 2,
    box.height / 2
  );

  if (radius <= 0.001) return nearestPointOnBox(point, box);

  const minX = box.x;
  const minY = box.y;
  const maxX = box.x + box.width;
  const maxY = box.y + box.height;
  const nearest = nearestPointOnBox(point, box);
  const inLeftArc = nearest.x < minX + radius;
  const inRightArc = nearest.x > maxX - radius;
  const inTopArc = nearest.y < minY + radius;
  const inBottomArc = nearest.y > maxY - radius;
  let cornerCenter = null;

  if (inLeftArc && inTopArc) {
    cornerCenter = { x: minX + radius, y: minY + radius };
  } else if (inRightArc && inTopArc) {
    cornerCenter = { x: maxX - radius, y: minY + radius };
  } else if (inRightArc && inBottomArc) {
    cornerCenter = { x: maxX - radius, y: maxY - radius };
  } else if (inLeftArc && inBottomArc) {
    cornerCenter = { x: minX + radius, y: maxY - radius };
  }

  if (!cornerCenter) return nearest;

  let dx = point.x - cornerCenter.x;
  let dy = point.y - cornerCenter.y;
  let distance = Math.hypot(dx, dy);

  if (distance <= 0.001) {
    const center = labelCenter(box);
    dx = point.x - center.x;
    dy = point.y - center.y;
    distance = Math.hypot(dx, dy);
  }

  if (distance <= 0.001) return nearest;

  return {
    x: cornerCenter.x + (dx / distance) * radius,
    y: cornerCenter.y + (dy / distance) * radius,
  };
}

function labelCenter(labelBox) {
  return {
    x: labelBox.x + labelBox.width / 2,
    y: labelBox.y + labelBox.height / 2,
  };
}

function distanceMetrics(
  seatPoint,
  labelBox,
  dotRadius = 0,
  cornerRadius = labelBoxCornerRadius(labelBox)
) {
  const nearest = nearestPointOnRoundedBox(seatPoint, labelBox, cornerRadius);
  const center = labelCenter(labelBox);
  let dx = seatPoint.x - nearest.x;
  let dy = seatPoint.y - nearest.y;
  let edgeToCenterLength = Math.hypot(dx, dy);

  if (edgeToCenterLength <= 0.001) {
    dx = seatPoint.x - center.x;
    dy = seatPoint.y - center.y;
    edgeToCenterLength = Math.hypot(dx, dy);
  }

  if (edgeToCenterLength <= 0.001) {
    dx = 0;
    dy = -1;
    edgeToCenterLength = 1;
  }

  const ux = dx / edgeToCenterLength;
  const uy = dy / edgeToCenterLength;
  const dotEdgeOffset = Math.min(
    Math.max(0, dotRadius),
    edgeToCenterLength
  );
  const dotEdgePoint = {
    x: seatPoint.x - ux * dotEdgeOffset,
    y: seatPoint.y - uy * dotEdgeOffset,
  };
  const connectorLength = Math.hypot(
    dotEdgePoint.x - nearest.x,
    dotEdgePoint.y - nearest.y
  );
  const centerToDotEdgeLength = Math.max(
    0,
    Math.hypot(center.x - seatPoint.x, center.y - seatPoint.y) - dotEdgeOffset
  );

  return {
    nearestPoint: {
      x: round(nearest.x),
      y: round(nearest.y),
    },
    labelEdgePoint: {
      x: round(nearest.x),
      y: round(nearest.y),
    },
    dotEdgePoint: {
      x: round(dotEdgePoint.x),
      y: round(dotEdgePoint.y),
    },
    edgeDistance: round(connectorLength),
    centerDistance: round(centerToDotEdgeLength),
    connectorLength: round(connectorLength),
  };
}

function labelBoxesOverlap(a, b, padding = 0.25) {
  return !(
    a.x + a.width + padding <= b.x ||
    b.x + b.width + padding <= a.x ||
    a.y + a.height + padding <= b.y ||
    b.y + b.height + padding <= a.y
  );
}

function isExplicitMainTableLabel(label) {
  const normalized = String(label ?? '').trim();
  return normalized === '主桌' || normalized.includes('主桌');
}

function isHeadTableLabel(label) {
  const normalized = String(label ?? '').trim().replace(/\s+/gu, '');
  return isExplicitMainTableLabel(normalized) || /^(?:第)?1桌$/u.test(normalized);
}

function labelBoxIntersectsTable(labelBox, table, padding = 0.8) {
  const center = {
    x: table.printPosition.centerX,
    y: table.printPosition.centerY,
  };
  const nearest = nearestPointOnBox(center, labelBox);
  const distance = Math.hypot(nearest.x - center.x, nearest.y - center.y);
  return distance < table.printPosition.radius + padding;
}

function evaluateLayoutSpacing(tables) {
  let minimumTableGapMm = Number.POSITIVE_INFINITY;
  let crossTableLabelCollisions = 0;
  let labelTableCollisions = 0;

  for (let firstIndex = 0; firstIndex < tables.length; firstIndex += 1) {
    const first = tables[firstIndex];

    for (let secondIndex = firstIndex + 1; secondIndex < tables.length; secondIndex += 1) {
      const second = tables[secondIndex];
      const centerDistance = Math.hypot(
        first.printPosition.centerX - second.printPosition.centerX,
        first.printPosition.centerY - second.printPosition.centerY
      );
      // Use seatOrbitRadius (visible seat ring) for gap measurement,
      // not footprintRadius (which includes label bleed area).
      const r1 = first.printPosition.seatOrbitRadius ?? first.printPosition.radius;
      const r2 = second.printPosition.seatOrbitRadius ?? second.printPosition.radius;
      const tableGap = centerDistance - r1 - r2;
      minimumTableGapMm = Math.min(minimumTableGapMm, tableGap);

      first.seatLabels.forEach(firstLabel => {
        second.seatLabels.forEach(secondLabel => {
          if (labelBoxesOverlap(firstLabel.labelBox, secondLabel.labelBox, 0.6)) {
            crossTableLabelCollisions += 1;
          }
        });
        if (labelBoxIntersectsTable(firstLabel.labelBox, second)) {
          labelTableCollisions += 1;
        }
      });
      second.seatLabels.forEach(secondLabel => {
        if (labelBoxIntersectsTable(secondLabel.labelBox, first)) {
          labelTableCollisions += 1;
        }
      });
    }
  }

  return {
    minimumTableGapMm: Number.isFinite(minimumTableGapMm) ? round(minimumTableGapMm) : null,
    crossTableLabelCollisions,
    labelTableCollisions,
    collisionCount: crossTableLabelCollisions + labelTableCollisions,
  };
}

function isMainTableLabel(label, hasExplicitMainTable = false) {
  const normalized = String(label ?? '').trim();
  return isExplicitMainTableLabel(label) || (hasExplicitMainTable && normalized === '主桌');
}

function visibleLeaderLimits(tableKind) {
  const limits = LABEL_DISTANCE_LIMITS[tableKind] ?? LABEL_DISTANCE_LIMITS.regular;

  return {
    ...limits,
    edgeMax: Math.max(limits.edgeMax, limits.connectorMax),
  };
}

function buildSeatLabels(
  table,
  seatDots,
  contentFrame,
  hasExplicitMainTable,
  guestNameFontScale,
  compact = false,
  labelOverrides = {},
  manualAdjustmentFrame = contentFrame
) {
  const tableKind = isMainTableLabel(table.label, hasExplicitMainTable) ? 'main' : 'regular';
  const gap = tableKind === 'main' ? 1.4 : 1.2;
  const limits = visibleLeaderLimits(tableKind);

  return table.seats
    .filter(seat => !seat.isEmpty)
    .map(seat => {
      const seatDot = seatDots.find(dot => dot.seatIndex === seat.seatIndex);
      const sector = SEAT_LOCAL_SECTORS[seat.seatIndex] ?? 'right';
      const textFit = fitFloorDesignLabel(seat.guestName, tableKind, compact, guestNameFontScale);
      const manualPosition = labelOverrides[seat.guestId] ?? null;
      const rawLabelBox = manualPosition
        ? {
          x: manualPosition.x,
          y: manualPosition.y,
          width: textFit.width,
          height: textFit.height,
        }
        : labelBoxForSector(seatDot.printPoint, textFit, sector, gap, seatDot.dotRadius);
      const labelBox = clampLabelBoxToFrame(
        rawLabelBox,
        manualPosition ? manualAdjustmentFrame : contentFrame
      );
      const cornerRadius = labelBoxCornerRadius(labelBox);
      const distance = distanceMetrics(
        seatDot.printPoint,
        labelBox,
        seatDot.dotRadius,
        cornerRadius
      );

      return {
        guestId: seat.guestId,
        guestName: seat.guestName,
        tableId: table.id,
        tableLabel: table.label,
        seatIndex: seat.seatIndex,
        seatNumber: seat.seatNumber,
        localSector: manualPosition ? 'manual' : sector,
        labelBox,
        cornerRadius,
        textFit,
        seatPoint: seatDot.printPoint,
        manualPosition: Boolean(manualPosition),
        connector: {
          fromX: distance.labelEdgePoint.x,
          fromY: distance.labelEdgePoint.y,
          toX: distance.dotEdgePoint.x,
          toY: distance.dotEdgePoint.y,
          bendPoints: [],
          length: distance.connectorLength,
          dotRadius: seatDot.dotRadius,
        },
        distance: {
          edgeDistance: distance.edgeDistance,
          centerDistance: distance.centerDistance,
          connectorLength: distance.connectorLength,
          edgeMax: limits.edgeMax,
          centerMax: limits.centerMax,
          connectorMax: limits.connectorMax,
          withinLimit:
            distance.edgeDistance <= limits.edgeMax &&
            distance.centerDistance <= limits.centerMax &&
            distance.connectorLength <= limits.connectorMax,
        },
        compactMode: compact,
        categoryVisual: seat.categoryVisual,
      };
    });
}

function buildCompactAwareSeatLabels(
  table,
  seatDots,
  contentFrame,
  hasExplicitMainTable,
  guestNameFontScale,
  labelOverrides = {},
  manualAdjustmentFrame = contentFrame
) {
  const labels = buildSeatLabels(
    table,
    seatDots,
    contentFrame,
    hasExplicitMainTable,
    guestNameFontScale,
    false,
    labelOverrides,
    manualAdjustmentFrame
  );
  const hasCollision = labels.some((label, index) =>
    labels.some((other, otherIndex) =>
      otherIndex > index && labelBoxesOverlap(label.labelBox, other.labelBox)
    )
  );

  return hasCollision
    ? buildSeatLabels(
      table,
      seatDots,
      contentFrame,
      hasExplicitMainTable,
      guestNameFontScale,
      true,
      labelOverrides,
      manualAdjustmentFrame
    )
    : labels;
}

function buildSeatDots(table, printCenter, transform, tableGeometry, sourceGeometry) {
  const printSeatRadius = tableGeometry.seatRadius * transform.scalePxToMm;

  return table.seats.map(seat => {
    const sourceGeometrySeatPoint = geometrySeatPoint(sourceGeometry, seat.seatIndex);
    const sourceSeatPoint = {
      x: table.sourceTopLeft.x + sourceGeometrySeatPoint.x,
      y: table.sourceTopLeft.y + sourceGeometrySeatPoint.y,
    };
    const printSeatPoint = transformGeometryPoint(
      sourceGeometrySeatPoint,
      sourceGeometry,
      printCenter,
      transform.scalePxToMm
    );

    return {
      seatIndex: seat.seatIndex,
      seatNumber: seat.seatNumber,
      guestId: seat.guestId,
      isEmpty: seat.isEmpty,
      sourcePoint: {
        x: round(sourceSeatPoint.x),
        y: round(sourceSeatPoint.y),
      },
      printPoint: {
        x: round(printSeatPoint.x),
        y: round(printSeatPoint.y),
      },
      dotRadius: round(printSeatRadius),
      categoryVisual: seat.categoryVisual,
    };
  });
}

/**
 * What a table occupies on the page: its seats and top (`solid`), its own names, and the
 * wider surface that only other tables' names have to stay out of.
 */
function measureTableBoxes({ printPosition, printGeometry, seatDots, seatLabels }, hasExplicitMainTable, label) {
  const { centerX, centerY, radius, seatOrbitRadius } = printPosition;
  // The main-table medallion has a minimum size of its own (see the SVG builder).
  const medallion = isMainTableLabel(label, hasExplicitMainTable)
    ? Math.max(6, radius * 0.42) + 3
    : 0;
  const reach = Math.max(seatOrbitRadius, medallion);
  const dotReach = dot => Math.max(0.9, dot.dotRadius);
  const around = (x, y, size, kind) => ({ x1: x - size, y1: y - size, x2: x + size, y2: y + size, kind });

  return [
    {
      x1: Math.min(centerX - reach, printGeometry.bounds.left, ...seatDots.map(dot => dot.printPoint.x - dotReach(dot))),
      y1: Math.min(centerY - reach, printGeometry.bounds.top, ...seatDots.map(dot => dot.printPoint.y - dotReach(dot))),
      x2: Math.max(centerX + reach, printGeometry.bounds.right, ...seatDots.map(dot => dot.printPoint.x + dotReach(dot))),
      y2: Math.max(centerY + reach, printGeometry.bounds.bottom, ...seatDots.map(dot => dot.printPoint.y + dotReach(dot))),
      kind: 'solid',
    },
    around(centerX, centerY, radius + 0.8, 'surface'),
    ...seatLabels.map(({ labelBox }) => ({
      x1: labelBox.x,
      y1: labelBox.y,
      x2: labelBox.x + labelBox.width,
      y2: labelBox.y + labelBox.height,
      kind: 'name',
    })),
  ];
}

/** `limits[a][b]`: how much further row `a` may move down than row `b` without covering more. */
function measureRowLimits(rows) {
  const unlimited = () => rows.map(() => rows.map(() => Number.POSITIVE_INFINITY));
  const gaps = unlimited();
  const order = unlimited();
  const padding = MIN_HEADER_FIT_CLEARANCE_MM;

  rows.forEach((row, rowIndex) => {
    rows.forEach((other, otherIndex) => {
      if (otherIndex === rowIndex) return;
      // Rows never pass each other, which also keeps a dragged position reversible.
      const distance = other.y - row.y;
      if (distance > -0.001) order[rowIndex][otherIndex] = Math.max(0, distance) * 0.9;
      if (otherIndex < rowIndex) return;

      row.boxes.forEach(first => {
        other.boxes.forEach(second => {
          const surfaceOnly = first.kind === 'surface' || second.kind === 'surface';
          if (surfaceOnly && first.kind !== 'name' && second.kind !== 'name') return;
          if (first.x1 >= second.x2 + padding || second.x1 >= first.x2 + padding) return;

          const firstIsUpper = first.y1 + first.y2 <= second.y1 + second.y2;
          const [upper, lower] = firstIsUpper ? [first, second] : [second, first];
          const from = firstIsUpper ? rowIndex : otherIndex;
          const to = firstIsUpper ? otherIndex : rowIndex;
          gaps[from][to] = Math.min(gaps[from][to], Math.max(0, lower.y1 - upper.y2));
        });
      });
    });
  });

  return clearance => gaps.map((row, rowIndex) => row.map((gap, otherIndex) => (
    Math.min(order[rowIndex][otherIndex], Math.max(0, gap - clearance))
  )));
}

/**
 * Header avoidance may only use spare room. Rows move straight down: all by the same
 * distance when there is room for that, which keeps the arrangement as it is, otherwise
 * each as little as the header or the row above requires. Nothing is resized, and
 * nothing is brought close enough to cover something it did not already cover.
 */
function resolveRowShifts(rows, headerBottom, frameBottom) {
  const visible = row => row.boxes.filter(box => box.kind !== 'surface');
  const needs = rows.map(row => (
    row.isTable ? Math.max(0, headerBottom - Math.min(...visible(row).map(box => box.y1))) : 0
  ));
  const maxNeed = Math.max(0, ...needs);
  if (maxNeed <= 0.001) return { shifts: rows.map(() => 0), cleared: true };

  const rooms = rows.map(row => (
    row.fixed ? 0 : Math.max(0, frameBottom - Math.max(...visible(row).map(box => box.y2)))
  ));
  const limitsAt = measureRowLimits(rows);
  const together = rows.map(row => (row.fixed ? 0 : maxNeed));
  const fitsTogether = together.every((shift, index) => shift <= rooms[index] + 1e-6)
    && limitsAt(MIN_HEADER_FIT_CLEARANCE_MM).every((row, from) => (
      row.every((limit, to) => together[from] - together[to] <= limit + 1e-6)
    ));
  if (fitsTogether) return { shifts: together, cleared: true };

  const solve = clearance => {
    const limits = limitsAt(clearance);
    const relax = apply => {
      let changed = true;
      while (changed) {
        changed = false;
        limits.forEach((row, from) => row.forEach((limit, to) => {
          changed = apply(from, to, limit) || changed;
        }));
      }
    };
    // The furthest each row could go, then the least it has to.
    const most = rooms.map(room => Math.min(room, maxNeed));
    relax((from, to, limit) => {
      if (most[from] <= most[to] + limit + 1e-6) return false;
      most[from] = most[to] + limit;
      return true;
    });
    const shifts = needs.map((need, index) => Math.min(need, most[index]));
    relax((from, to, limit) => {
      if (shifts[to] >= shifts[from] - limit - 1e-6) return false;
      shifts[to] = shifts[from] - limit;
      return true;
    });

    return { shifts, cleared: needs.every((need, index) => shifts[index] >= need - 0.001) };
  };

  // Share the squeeze evenly: keep the widest clearance that still clears the header.
  let best = solve(MIN_HEADER_FIT_CLEARANCE_MM);
  if (!best.cleared) return best;
  let low = MIN_HEADER_FIT_CLEARANCE_MM;
  let high = MAX_HEADER_FIT_CLEARANCE_MM;
  for (let step = 0; step < 16; step += 1) {
    const middle = (low + high) / 2;
    const candidate = solve(middle);
    if (candidate.cleared) {
      best = candidate;
      low = middle;
    } else {
      high = middle;
    }
  }

  return best;
}

/** Linear between `[x, value]` points sorted by x, constant beyond both ends. */
function interpolate(points, x) {
  if (points.length === 0) return 0;
  const next = points.findIndex(([pointX]) => pointX >= x);
  if (next === 0) return points[0][1];
  if (next < 0) return points[points.length - 1][1];
  const [x0, value0] = points[next - 1];
  const [x1, value1] = points[next];
  return x1 - x0 < 1e-6 ? value1 : value0 + (value1 - value0) * (x - x0) / (x1 - x0);
}

/** The position before header avoidance that is now shown at `shiftedY`. */
function removeHeaderShift(anchors, shiftedY) {
  return shiftedY - interpolate(anchors.map(([y, shift]) => [y + shift, shift]), shiftedY);
}

/** Where names and venue objects can be dropped on screen: the frame follows the vertical offset. */
export function getManualAdjustmentFrame(layoutModel) {
  const frame = layoutModel?.manualAdjustmentFrame ?? layoutModel?.contentFrame;
  return frame && { ...frame, y: round(frame.y + (layoutModel.effectiveContentOffsetY ?? 0)) };
}

/**
 * Overrides are stored as positions in the layout before header avoidance, so that
 * old and new drags mean the same thing. Converts a point the preview is about to
 * commit (the point shown on screen) into that stored form.
 */
export function toStoredOverridePoint(layoutModel, type, id, point) {
  const { anchors = [], venuesFollow = false } = layoutModel?.headerShift ?? {};

  if (type === 'label') {
    const table = layoutModel?.tables?.find(item => item.seatLabels.some(label => label.guestId === id));
    return { x: point.x, y: round(point.y - (table?.headerShiftMm ?? 0)) };
  }
  if (type === 'table') {
    const table = layoutModel?.tables?.find(item => item.id === id);
    if (!table) return { ...point };
    // A table override is the top-left before the vertical offset slider is applied.
    const toCenter = table.printPosition.seatOrbitRadius + layoutModel.effectiveContentOffsetY;
    return { x: point.x, y: round(removeHeaderShift(anchors, point.y + toCenter) - toCenter) };
  }
  if (type === 'venue' && venuesFollow) {
    const element = layoutModel?.venueElements?.find(item => item.id === id);
    if (!element) return { ...point };
    const toCenter = element.printBox.height / 2;
    return { x: point.x, y: round(removeHeaderShift(anchors, point.y + toCenter) - toCenter) };
  }

  return { ...point };
}

const shiftDown = (box, distance) => ({ ...box, y: round(box.y + distance) });

function buildRelativePositionSignature(sourceCenter, printCenter, sourceCentroid, printCentroid) {
  const sourceDx = sourceCenter.x - sourceCentroid.x;
  const sourceDy = sourceCenter.y - sourceCentroid.y;
  const printDx = printCenter.x - printCentroid.x;
  const printDy = printCenter.y - printCentroid.y;

  return {
    sourceDx: round(sourceDx),
    sourceDy: round(sourceDy),
    sourceDistance: round(Math.hypot(sourceDx, sourceDy)),
    printDx: round(printDx),
    printDy: round(printDy),
    printDistance: round(Math.hypot(printDx, printDy)),
  };
}

function buildLayoutSignature({
  page,
  sourceCanvas,
  contentFrame,
  layoutMode,
  positionTransform,
  guestNameFontScale,
  showTableOccupancy,
  labelOverrideSignature = 'none',
  venueOverrideSignature = 'none',
  tableOverrideSignature = 'none',
  tables,
  venueElements = [],
  manualAdjustmentFrame,
}) {
  const tableSignature = tables
    .map(table => [
      table.id,
      table.type,
      table.positionSource,
      'rot:' + (table.rotation ?? 0),
      'shape:' + (table.customShapeSignature ?? 'none'),
      `${table.sourcePosition.centerX},${table.sourcePosition.centerY}`,
      `${table.printPosition.centerX},${table.printPosition.centerY}`,
      `seats:${(table.seats ?? []).map(seat => seat.guestId ?? '-').join(',')}`,
    ].join('@'))
    .join('|');
  const venueSignature = buildVenueElementSignature(venueElements);

  return [
    SIGNATURE_VERSION,
    `mode:${layoutMode}`,
    `canvas:${sourceCanvas.width}x${sourceCanvas.height}`,
    `page:${page.width}x${page.height}:${page.orientation}`,
    `frame:${contentFrame.x},${contentFrame.y},${contentFrame.width},${contentFrame.height}`,
    `manualFrame:${manualAdjustmentFrame.x},${manualAdjustmentFrame.y},${manualAdjustmentFrame.width},${manualAdjustmentFrame.height}`,
    `scale:${positionTransform.scalePxToMm}`,
    `gapX:${positionTransform.minHorizontalTableGapMm}`,
    `gapY:${positionTransform.minVerticalTableGapMm}`,
    `nameScale:${guestNameFontScale}`,
    `showCount:${showTableOccupancy}`,
    `labelOverrides:${labelOverrideSignature}`,
    `venueOverrides:${venueOverrideSignature}`,
    `tableOverrides:${tableOverrideSignature}`,
    `venues:${venueSignature}`,
    tableSignature,
  ].join('::');
}

function normalizeLayoutMode(options) {
  if (options.layoutMode === LAYOUT_MODE_ALIGNED_GRID || options.autoSpacing === true) {
    return LAYOUT_MODE_ALIGNED_GRID;
  }

  return LAYOUT_MODE_SOURCE_POSITION;
}

export function buildFloorDesignLayoutModel(state, options = {}) {
  const legacyMinTableGapMm = normalizeNonNegativeNumber(options.minTableGapMm, DEFAULT_MIN_TABLE_GAP_MM);
  const minHorizontalTableGapMm = normalizeNonNegativeNumber(
    options.minHorizontalTableGapMm ?? options.minTableGapXmm ?? options.minTableGapMm,
    legacyMinTableGapMm
  );
  const minVerticalTableGapMm = normalizeNonNegativeNumber(
    options.minVerticalTableGapMm ?? options.minTableGapYmm ?? options.minTableGapMm,
    legacyMinTableGapMm
  );
  const minTableGapMm = Math.min(minHorizontalTableGapMm, minVerticalTableGapMm);
  const guestNameFontScale = clamp(
    normalizePositiveNumber(options.guestNameFontScale, DEFAULT_GUEST_NAME_FONT_SCALE),
    MIN_GUEST_NAME_FONT_SCALE,
    MAX_GUEST_NAME_FONT_SCALE
  );
  const labelOverrides = normalizeLabelOverrides(options.labelOverrides);
  const labelOverrideSignature = buildLabelOverrideSignature(labelOverrides);
  const venueElementOverrides = normalizeVenueElementOverrides(options.venueElementOverrides);
  const venueOverrideSignature = buildVenueElementOverrideSignature(venueElementOverrides);
  const showTableOccupancy = options.showTableOccupancy !== false;
  const layoutMode = normalizeLayoutMode(options);
  const autoSpacing = layoutMode === LAYOUT_MODE_ALIGNED_GRID;
  const centerAisleGapMm = normalizeNonNegativeNumber(options.centerAisleGap, CENTER_AISLE_EXTRA_GAP_MM);
  const tableOverrides = normalizeTableOverrides(options.tableOverrides);
  const tableOverrideSignature = buildTableOverrideSignature(tableOverrides);

  const tableGeometry = {
    ...FLOOR_DESIGN_SOURCE_TABLE_GEOMETRY,
    ...(options.tableGeometry ?? {}),
  };
  const canvasW = normalizePositiveNumber(options.canvasWidth, DEFAULT_CANVAS_WIDTH);
  const canvasH = normalizePositiveNumber(options.canvasHeight, DEFAULT_CANVAS_HEIGHT);
  const sourceCanvas = {
    unit: 'px',
    width: canvasW,
    height: canvasH,
  };
  const page = resolveFloorDesignPage(canvasW, canvasH);
  const contentFrame = options.contentFrame
    ? normalizeFrame(options.contentFrame, resolveFloorDesignContentFrame(page))
    : resolveFloorDesignContentFrame(page);
  const contentOffsetY = normalizeNonNegativeNumber(options.contentOffsetY, 0);
  const headerMetrics = resolveFloorDesignHeaderMetrics(page, contentFrame);
  const manualAdjustmentFrame = resolveFloorDesignManualAdjustmentFrame(page, contentFrame);
  const tableEntries = resolveTableEntries(state, tableGeometry);
  const venueEntries = resolveVenueElementEntries(state);
  const sourceCenters = tableEntries.map(table => table.sourceCenter);
  const sourceCentroid = buildCentroid(sourceCenters, canvasW, canvasH);
  const {
    sourceCenterBoundingBox,
    sourceBoundingBox,
    transform: rawTransform,
  } = buildPositionTransform({
    contentFrame,
    sourceCentroid,
    sourceCenters,
    tableGeometry,
    canvasWidth: canvasW,
    canvasHeight: canvasH,
  });
  // Phase 1: compute layout with original contentFrame (no offset).
  // The offset is applied as a pure Y shift AFTER the solver finishes,
  // so horizontal distribution, anchor detection, and scale are all unaffected.
  const baseTransform = rawTransform;
  const printTableRadius = tableGeometry.footprintRadius * baseTransform.scalePxToMm;
  const printSpacingRadius = tableGeometry.seatOrbitRadius * baseTransform.scalePxToMm;
  const basePrintCenters = sourceCenters.map(center => transformPoint(center, baseTransform));
  const spacingSolution = autoSpacing
    ? solveTableCenters(
      basePrintCenters,
      tableEntries,
      printSpacingRadius,
      contentFrame,
      minHorizontalTableGapMm,
      minVerticalTableGapMm,
      centerAisleGapMm
    )
    : measureSourcePositionCenters(
      basePrintCenters,
      printSpacingRadius,
      minHorizontalTableGapMm,
      minVerticalTableGapMm
    );
  const printCenters = spacingSolution.centers;
  const sourceGeometries = tableEntries.map(table => buildSourceTableGeometry(table, tableGeometry));
  const hasExplicitMainTable = tableEntries.some(table => isExplicitMainTableLabel(table.label));
  const baseResolvedPrintCenters = tableEntries.map((table, index) => {
    const override = tableOverrides[table.id];
    if (!override) return printCenters[index];

    const center = {
      x: override.x + printSpacingRadius,
      y: override.y + printSpacingRadius,
    };
    return clampCenterToFrame(center, printSpacingRadius, contentFrame);
  });

  // Phase 2: compute effective offset — cap at the available room below
  // the bottom-most table so tables never overflow the content frame.
  // Only the table center is constrained (not the full circle), allowing
  // the bottom-most table to partially extend beyond the frame edge.
  // The user controls this via the slider and can see the result in preview.
  const maxTableBottomY = baseResolvedPrintCenters.length > 0
    ? Math.max(...baseResolvedPrintCenters.map(c => c.y))
    : contentFrame.y;
  const contentBottomY = contentFrame.y + contentFrame.height;
  const maxContentOffsetY = Math.max(0, round(contentBottomY - maxTableBottomY));
  const effectiveContentOffsetY = Math.min(contentOffsetY, maxContentOffsetY);

  // Phase 3: apply effective offset as a pure Y shift.
  const resolvedPrintCenters = effectiveContentOffsetY > 0
    ? baseResolvedPrintCenters.map(c => ({ x: c.x, y: c.y + effectiveContentOffsetY }))
    : baseResolvedPrintCenters;
  const transform = effectiveContentOffsetY > 0
    ? { ...baseTransform, translateY: round(baseTransform.translateY + effectiveContentOffsetY, 6) }
    : baseTransform;
  const shiftedManualAdjustmentFrame = effectiveContentOffsetY > 0
    ? {
      x: manualAdjustmentFrame.x,
      y: round(manualAdjustmentFrame.y + effectiveContentOffsetY),
      width: manualAdjustmentFrame.width,
      height: manualAdjustmentFrame.height,
    }
    : manualAdjustmentFrame;
  // The layout before header avoidance: what stored overrides and storage keys describe.
  const unshiftedVenueElements = buildVenueElementLayouts(venueEntries, transform, venueElementOverrides, shiftedManualAdjustmentFrame);
  const unshiftedCentroid = buildCentroid(resolvedPrintCenters);

  /** One table drawn `shift` mm below the given centre; its names keep their places around it. */
  const buildTable = (table, index, centerPoint, shift, overrides) => {
    const printCenter = {
      x: round(centerPoint.x),
      y: round(centerPoint.y + shift),
    };
    const printRadius = round(printTableRadius);
    const sourceGeometry = sourceGeometries[index];
    const printGeometry = buildPrintTableGeometry(sourceGeometry, printCenter, transform);
    const seatDots = buildSeatDots(table, printCenter, transform, tableGeometry, sourceGeometry);
    const seatLabels = buildCompactAwareSeatLabels(
      table,
      seatDots,
      shiftDown(contentFrame, shift),
      hasExplicitMainTable,
      guestNameFontScale,
      Object.fromEntries(Object.entries(overrides).map(([guestId, point]) => [guestId, shiftDown(point, shift)])),
      { ...shiftedManualAdjustmentFrame, height: shiftedManualAdjustmentFrame.height + shift }
    );

    return {
      id: table.id,
      label: table.label,
      type: table.type,
      rotation: table.rotation,
      customShapeSignature: table.customShapeSignature,
      originalIndex: table.originalIndex,
      positionSource: table.positionSource,
      usedDefaultPosition: table.usedDefaultPosition,
      sourcePosition: {
        x: round(table.sourceTopLeft.x),
        y: round(table.sourceTopLeft.y),
        centerX: round(table.sourceCenter.x),
        centerY: round(table.sourceCenter.y),
      },
      printPosition: {
        x: round(printCenter.x - printRadius),
        y: round(printCenter.y - printRadius),
        centerX: printCenter.x,
        centerY: printCenter.y,
        radius: printRadius,
        seatOrbitRadius: round(printSpacingRadius),
        diameter: round(printRadius * 2),
      },
      printGeometry,
      relativePositionSignature: buildRelativePositionSignature(
        table.sourceCenter,
        printCenter,
        sourceCentroid,
        unshiftedCentroid
      ),
      seats: table.seats,
      seatDots,
      seatLabels,
      occupancy: table.occupancy,
      capacity: table.capacity,
      headerShiftMm: shift,
    };
  };

  // Header avoidance is measured on the automatic placement only, so that dragging
  // one thing never moves the others. `avoidHeader: false` is used to compare.
  const avoidHeader = options.avoidHeader !== false;
  const automaticCenters = printCenters.map(c => ({ x: c.x, y: c.y + effectiveContentOffsetY }));
  const tableLanes = avoidHeader ? groupAxisLanes(automaticCenters.map(c => c.y)) : [];
  const tableRows = tableLanes.map(lane => ({
    y: lane.value,
    isTable: true,
    indexes: lane.indexes,
    boxes: lane.indexes.flatMap(index => {
      const table = tableEntries[index];
      return measureTableBoxes(
        buildTable(table, index, automaticCenters[index], 0, {}),
        hasExplicitMainTable,
        table.label
      );
    }),
  }));
  const venueRows = avoidHeader
    ? buildVenueElementLayouts(venueEntries, transform, {}, shiftedManualAdjustmentFrame).map(({ id, printBox }) => ({
      y: printBox.centerY,
      id,
      // The aligned grid rearranges tables only; venue objects stay where they are.
      fixed: autoSpacing,
      boxes: [{ x1: printBox.x, y1: printBox.y, x2: printBox.x + printBox.width, y2: printBox.y + printBox.height, kind: 'solid' }],
    }))
    : [];
  const rows = [...tableRows, ...venueRows];
  const rowShifts = resolveRowShifts(rows, headerMetrics.safeBottomY, contentFrame.y + contentFrame.height);
  const tableShifts = tableEntries.map(() => 0);
  const venueShifts = new Map();
  rows.forEach((row, rowIndex) => {
    const shift = round(rowShifts.shifts[rowIndex]);
    if (row.isTable) row.indexes.forEach(index => { tableShifts[index] = shift; });
    else venueShifts.set(row.id, shift);
  });
  const shiftAnchors = rows
    .map((row, rowIndex) => [row.y, round(rowShifts.shifts[rowIndex])])
    .filter((_, rowIndex) => rows[rowIndex].isTable || !autoSpacing)
    .sort((first, second) => first[0] - second[0]);

  // A dragged table moves like the part of the floor it was dropped on. Its stored
  // position can be above the content frame once the shift is taken off, so the
  // top edge of the frame applies to where the table is shown.
  const draggedTableShift = (override, unshiftedY) => {
    const bottom = contentFrame.y + contentFrame.height;
    const droppedY = Math.min(override.y + printSpacingRadius, bottom - printSpacingRadius) + effectiveContentOffsetY;
    const shownY = Math.max(
      droppedY + interpolate(shiftAnchors, droppedY),
      contentFrame.y + printSpacingRadius + effectiveContentOffsetY
    );
    return round(shownY - unshiftedY);
  };
  const tables = tableEntries.map((table, index) => buildTable(
    table,
    index,
    resolvedPrintCenters[index],
    tableOverrides[table.id]
      ? draggedTableShift(tableOverrides[table.id], resolvedPrintCenters[index].y)
      : tableShifts[index],
    labelOverrides
  ));

  const venueOverrideShift = (element) => {
    if (autoSpacing) return 0;
    const override = venueElementOverrides[element.id];
    if (!override) return venueShifts.get(element.id) ?? 0;
    return round(interpolate(shiftAnchors, override.y + element.height * transform.scalePxToMm / 2));
  };
  const maxShift = Math.max(0, ...shiftAnchors.map(([, shift]) => shift));
  const venueElements = buildVenueElementLayouts(
    venueEntries,
    transform,
    Object.fromEntries(venueEntries
      .filter(element => venueElementOverrides[element.id])
      .map(element => [element.id, shiftDown(venueElementOverrides[element.id], venueOverrideShift(element))])),
    { ...shiftedManualAdjustmentFrame, height: shiftedManualAdjustmentFrame.height + maxShift }
  ).map((element, index) => {
    if (venueElementOverrides[element.id]) return element;
    const shift = venueOverrideShift(venueEntries[index]);
    return {
      ...element,
      printBox: { ...shiftDown(element.printBox, shift), centerY: round(element.printBox.centerY + shift) },
    };
  });
  const printCentroid = buildCentroid(tables.map(table => ({
    x: table.printPosition.centerX,
    y: table.printPosition.centerY,
  })));

  const resolvedAxisSpacing = {
    horizontal: measureAxisLaneSpacing(
      tables.map(table => table.printPosition.centerX),
      printSpacingRadius,
      minHorizontalTableGapMm
    ),
    vertical: measureAxisLaneSpacing(
      tables.map(table => table.printPosition.centerY),
      printSpacingRadius,
      minVerticalTableGapMm
    ),
  };

  const model = {
    page,
    sourceCanvas,
    contentFrame,
    manualAdjustmentFrame,
    headerMetrics,
    sourceCenterBoundingBox,
    sourceBoundingBox,
    layoutMode,
    autoSpacing,
    minTableGapMm,
    minHorizontalTableGapMm,
    minVerticalTableGapMm,
    guestNameFontScale,
    labelOverrides,
    labelOverrideSignature,
    venueElementOverrides,
    venueOverrideSignature,
    tableOverrides,
    tableOverrideSignature,
    showTableOccupancy,
    effectiveContentOffsetY,
    centerAisleGapMm,
    axisSpacing: {
      horizontal: spacingSolution.horizontal,
      vertical: spacingSolution.vertical,
    },
    resolvedAxisSpacing,
    positionTransform: {
      ...transform,
      minTableGapMm,
      minHorizontalTableGapMm,
      minVerticalTableGapMm,
    },
    breathingScale: 1,
    sourceCentroid: {
      x: round(sourceCentroid.x),
      y: round(sourceCentroid.y),
    },
    printCentroid: {
      x: round(printCentroid.x),
      y: round(printCentroid.y),
    },
    headerShift: { anchors: shiftAnchors, venuesFollow: !autoSpacing },
    tables,
    venueElements,
    warnings: [],
  };

  model.spacingMetrics = {
    ...evaluateLayoutSpacing(tables),
    minimumHorizontalTableGapMm: resolvedAxisSpacing.horizontal.actualMinimumGapMm,
    minimumVerticalTableGapMm: resolvedAxisSpacing.vertical.actualMinimumGapMm,
  };
  const unsatisfiedConstraints = [
    model.spacingMetrics.collisionCount > 0 ? 'label-collision' : null,
    model.spacingMetrics.minimumTableGapMm !== null &&
      model.spacingMetrics.minimumTableGapMm < minTableGapMm - 0.01
      ? 'minimum-table-gap'
      : null,
    autoSpacing && !resolvedAxisSpacing.horizontal.satisfied ? 'horizontal-spacing' : null,
    autoSpacing && !resolvedAxisSpacing.vertical.satisfied ? 'vertical-spacing' : null,
  ].filter(Boolean);
  const unresolved = unsatisfiedConstraints.length > 0;
  model.warnings = unresolved
    ? [{
      code: 'floor-design-spacing-limit',
      message: '目前畫布比例頁面空間不足，無法在維持目前桌位比例下完全滿足桌距或姓名標註；請降低間距、縮小姓名字體，或回互動畫布調整桌位。',
      details: {
        collisionCount: model.spacingMetrics.collisionCount,
        minimumTableGapMm: model.spacingMetrics.minimumTableGapMm,
        minimumHorizontalTableGapMm: model.spacingMetrics.minimumHorizontalTableGapMm,
        minimumVerticalTableGapMm: model.spacingMetrics.minimumVerticalTableGapMm,
        requestedMinTableGapMm: minTableGapMm,
        requestedMinHorizontalTableGapMm: minHorizontalTableGapMm,
        requestedMinVerticalTableGapMm: minVerticalTableGapMm,
        unsatisfiedConstraints,
      },
    }]
    : [];
  if (!rowShifts.cleared) {
    model.warnings.unshift({
      code: 'floor-design-header-space',
      message: HEADER_SPACE_MESSAGE,
      details: { unsatisfiedConstraints: ['header-space'] },
    });
  }

  return {
    ...model,
    // Identifies the inputs for stored overrides, so it describes the placement before
    // header avoidance. Deriving it from `model` would orphan saved manual positions.
    baseLayoutSignature: buildLayoutSignature({
      ...model,
      venueElements: unshiftedVenueElements,
      tables: tables.map((table, index) => ({
        ...table,
        printPosition: {
          centerX: round(resolvedPrintCenters[index].x),
          centerY: round(resolvedPrintCenters[index].y),
        },
      })),
      labelOverrideSignature: 'none',
      venueOverrideSignature: 'none',
      tableOverrideSignature: 'none',
    }),
    layoutSignature: buildLayoutSignature(model),
  };
}
