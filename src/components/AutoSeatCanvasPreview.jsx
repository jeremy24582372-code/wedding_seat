import { useId, useMemo, useState } from 'react';
import {
  DEFAULT_CANVAS_HEIGHT,
  DEFAULT_CANVAS_WIDTH,
  defaultTablePosition,
  normalizeTableCapacity,
  getCategoryVisual,
} from '../utils/constants';
import { buildTableGeometry } from '../utils/tableGeometry';

const TABLE_CENTER_OFFSET = { x: 150, y: 170 };
const SEAT_RADIUS = 13;
const VIEWBOX_PADDING = 120;
const MIN_VIEWBOX_SIZE = 720;
const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

export default function AutoSeatCanvasPreview({ preview, canvasWidth, canvasHeight }) {
  const CANVAS_WIDTH = canvasWidth ?? DEFAULT_CANVAS_WIDTH;
  const CANVAS_HEIGHT = canvasHeight ?? DEFAULT_CANVAS_HEIGHT;
  const patternId = useId().replace(/:/g, '');
  const model = useMemo(
    () => buildPreviewCanvasModel(preview, CANVAS_WIDTH, CANVAS_HEIGHT),
    [preview, CANVAS_WIDTH, CANVAS_HEIGHT],
  );
  const [zoom, setZoom] = useState(MIN_ZOOM);

  const zoomBy = (delta) => {
    setZoom(current => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current + delta)));
  };

  return (
    <figure className="auto-seat-canvas">
      <div className="auto-seat-canvas__toolbar" aria-label="預覽圖縮放控制">
        <button
          type="button"
          onClick={() => zoomBy(-ZOOM_STEP)}
          disabled={zoom <= MIN_ZOOM}
          aria-label="縮小預覽圖"
        >
          －
        </button>
        <output aria-label="目前預覽圖縮放比例">{Math.round(zoom * 100)}%</output>
        <button
          type="button"
          onClick={() => zoomBy(ZOOM_STEP)}
          disabled={zoom >= MAX_ZOOM}
          aria-label="放大預覽圖"
        >
          ＋
        </button>
        <button type="button" onClick={() => setZoom(MIN_ZOOM)} disabled={zoom === MIN_ZOOM}>
          重置
        </button>
      </div>

      <div className="auto-seat-canvas__viewport">
        <div
          className="auto-seat-canvas__zoom-area"
          style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
        >
          <svg
            className="auto-seat-canvas__svg"
            viewBox={model.viewBox}
            preserveAspectRatio="xMidYMin meet"
            role="img"
            aria-labelledby={`${patternId}-title ${patternId}-description`}
          >
            <title id={`${patternId}-title`}>自動排座套用後座位圖</title>
            <desc id={`${patternId}-description`}>
              顯示套用預覽後的桌次位置、每桌座位姓名與本次建議安排座位。
            </desc>

            <defs>
              <pattern id={`${patternId}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="1.5" className="auto-seat-canvas__grid-dot" />
              </pattern>
            </defs>

            <rect
              className="auto-seat-canvas__background"
              x={model.bounds.x}
              y={model.bounds.y}
              width={model.bounds.width}
              height={model.bounds.height}
              rx="24"
            />
            <rect
              x={model.bounds.x}
              y={model.bounds.y}
              width={model.bounds.width}
              height={model.bounds.height}
              rx="24"
              fill={`url(#${patternId}-grid)`}
            />

            <text
              className="auto-seat-canvas__room-label"
              x={model.bounds.x + 42}
              y={model.bounds.y + 58}
            >
              婚宴廳
            </text>


            {model.tables.map(table => (
              <g
                key={table.id}
                className={[
                  'auto-seat-canvas__table',
                  `auto-seat-canvas__table--type-${table.type}`,
                  table.created ? 'auto-seat-canvas__table--created' : '',
                ].filter(Boolean).join(' ')}
                data-table-type={table.type}
                data-table-rotation={table.geometry.rotation}
              >
                <title>{`${table.label}，${table.filledCount}/${table.capacity} 位${table.geometry.rotation ? `，方向 ${table.geometry.rotation} 度` : ''}${table.created ? '，預計新增桌次' : ''}`}</title>
                {renderPreviewShape(table.geometry.orbit, 'auto-seat-canvas__orbit')}
                {renderPreviewShape(table.geometry.surface, 'auto-seat-canvas__surface')}
                {table.geometry.accents.map((shape, index) => renderPreviewShape(
                  shape,
                  'auto-seat-canvas__surface-accent',
                  { key: `accent-${index}` }
                ))}
                <text className="auto-seat-canvas__table-label" x={table.cx} y={table.cy - 2}>
                  {table.label}
                </text>
                <text className="auto-seat-canvas__table-count" x={table.cx} y={table.cy + 30}>
                  {table.filledCount}/{table.capacity}
                </text>

                {table.seats.map(seat => (
                  <g key={seat.index}>
                    <title>{seat.title}</title>
                    <circle
                      className={[
                        'auto-seat-canvas__seat',
                        seat.guest ? 'auto-seat-canvas__seat--filled' : 'auto-seat-canvas__seat--empty',
                        seat.moved ? 'auto-seat-canvas__seat--moved' : '',
                      ].filter(Boolean).join(' ')}
                      cx={seat.cx}
                      cy={seat.cy}
                      r={SEAT_RADIUS}
                      style={seat.visual ? {
                        '--preview-seat-fill': seat.visual.floorBackground,
                        '--preview-seat-stroke': seat.visual.floorBorder,
                      } : undefined}
                    />
                    {seat.guest && (
                      <text
                        className={`auto-seat-canvas__seat-name${seat.moved ? ' auto-seat-canvas__seat-name--moved' : ''}`}
                        x={seat.labelX}
                        y={seat.labelY}
                        textAnchor={seat.textAnchor}
                      >
                        {seat.guest.name}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            ))}
          </svg>
        </div>
      </div>

      <figcaption className="auto-seat-canvas__legend">
        <span><i className="auto-seat-canvas__legend-dot auto-seat-canvas__legend-dot--moved" />本次建議安排</span>
        <span><i className="auto-seat-canvas__legend-dot auto-seat-canvas__legend-dot--existing" />原有或保留座位</span>
        <span><i className="auto-seat-canvas__legend-table" />預計新增桌次</span>
      </figcaption>
    </figure>
  );
}

function renderPreviewShape(shape, className, extraProps = {}) {
  const { key, ...shapeProps } = extraProps;

  if (shape.kind === 'circle') {
    return (
      <circle
        key={key}
        {...shapeProps}
        className={className}
        cx={shape.cx}
        cy={shape.cy}
        r={shape.r}
      />
    );
  }

  if (shape.kind === 'ellipse') {
    return (
      <ellipse
        key={key}
        {...shapeProps}
        className={className}
        cx={shape.cx}
        cy={shape.cy}
        rx={shape.rx}
        ry={shape.ry}
        transform={shapeRotationTransform(shape)}
      />
    );
  }

  if (shape.kind === 'rect') {
    return (
      <rect
        key={key}
        {...shapeProps}
        className={className}
        x={shape.x}
        y={shape.y}
        width={shape.width}
        height={shape.height}
        rx={shape.rx}
        transform={shapeRotationTransform(shape)}
      />
    );
  }

  return (
    <polygon
      key={key}
      {...shapeProps}
      className={className}
      points={shape.points.map(point => `${point.x},${point.y}`).join(' ')}
    />
  );
}

function shapeRotationTransform(shape) {
  if (!shape.rotation) return undefined;
  const centerX = shape.cx ?? shape.x + shape.width / 2;
  const centerY = shape.cy ?? shape.y + shape.height / 2;
  return `rotate(${shape.rotation} ${centerX} ${centerY})`;
}

function buildPreviewCanvasModel(preview, canvasW = DEFAULT_CANVAS_WIDTH, canvasH = DEFAULT_CANVAS_HEIGHT) {
  const nextState = preview?.plan?.nextState ?? {};
  const guests = nextState.guests ?? [];
  const tables = nextState.tables ?? [];
  const positions = nextState.tablePositions ?? {};
  const guestById = new Map(guests.map(guest => [guest.id, guest]));
  const movedGuestIds = new Set((preview?.moves ?? []).map(move => move.guestId));
  const createdTableIds = new Set((preview?.createdTables ?? []).map(table => table.id));

  const previewTables = tables.map((table, index) => {
    const position = positions[table.id] ?? defaultTablePosition(index);
    const cx = position.x + TABLE_CENTER_OFFSET.x;
    const cy = position.y + TABLE_CENTER_OFFSET.y;

    const capacity = normalizeTableCapacity(table.seats);
    const geometry = buildTableGeometry(table.type, capacity, {
      centerX: cx,
      centerY: cy,
      seatRadius: SEAT_RADIUS,
      rotationDeg: table.rotation,
      customShape: table.customShape,
    });

    return {
      id: table.id,
      label: table.label,
      type: geometry.type,
      cx,
      cy,
      geometry,
      created: createdTableIds.has(table.id),
      filledCount: table.guestIds.filter(Boolean).length,
      capacity,
      seats: Array.from({ length: capacity }, (_, seatIndex) => {
        const guestId = table.guestIds[seatIndex] ?? null;
        const guest = guestId ? guestById.get(guestId) : null;
        const seatGeometry = geometry.seats[seatIndex];

        return {
          index: seatIndex,
          guest,
          moved: Boolean(guestId && movedGuestIds.has(guestId)),
          visual: guest ? getCategoryVisual(guest.category) : null,
          cx: seatGeometry.x,
          cy: seatGeometry.y,
          labelX: seatGeometry.labelX,
          labelY: seatGeometry.labelY,
          textAnchor: seatGeometry.textAnchor,
          title: guest
            ? `${seatIndex + 1} 號座位：${guest.name}${movedGuestIds.has(guestId) ? '，本次建議安排' : ''}`
            : `${seatIndex + 1} 號座位：空位`,
        };
      }),
    };
  });
  const bounds = buildPreviewBounds(previewTables, canvasW, canvasH);
  return {
    tables: previewTables,
    bounds,
    viewBox: `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
  };
}

function buildPreviewBounds(tables, canvasW = DEFAULT_CANVAS_WIDTH, canvasH = DEFAULT_CANVAS_HEIGHT) {
  let minX = canvasW;
  let maxX = 0;
  let minY = 0;
  let maxY = 150;

  tables.forEach(table => {
    minX = Math.min(minX, table.geometry.bounds.left);
    maxX = Math.max(maxX, table.geometry.bounds.right);
    maxY = Math.max(maxY, table.geometry.bounds.bottom);
  });

  return normalizeBounds({
    minX: minX - VIEWBOX_PADDING,
    maxX: maxX + VIEWBOX_PADDING,
    minY,
    maxY: maxY + VIEWBOX_PADDING,
  }, canvasW, canvasH);
}

function normalizeBounds({ minX, maxX, minY, maxY }, canvasW = DEFAULT_CANVAS_WIDTH, canvasH = DEFAULT_CANVAS_HEIGHT) {
  let x = Math.max(0, minX);
  let y = Math.max(0, minY);
  let width = Math.min(canvasW, maxX) - x;
  let height = Math.min(canvasH, maxY) - y;

  if (width < MIN_VIEWBOX_SIZE) {
    x = Math.max(0, x - (MIN_VIEWBOX_SIZE - width) / 2);
    width = Math.min(MIN_VIEWBOX_SIZE, canvasW - x);
  }
  if (height < MIN_VIEWBOX_SIZE) {
    height = Math.min(MIN_VIEWBOX_SIZE, canvasH - y);
  }

  return { x, y, width, height };
}
