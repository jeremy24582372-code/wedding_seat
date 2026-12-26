import { memo, useState, useRef, useEffect, useMemo } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import './TableZone.css';
import {
  MAX_TABLE_CAPACITY,
  MIN_TABLE_CAPACITY,
  TABLE_TYPES,
  getCategoryVisual,
  getTableTypeLabel,
  normalizeTableCapacity,
  normalizeTableRotation,
  normalizeTableType,
} from '../utils/constants';
import { buildTableGeometry } from '../utils/tableGeometry';
import {
  MAX_TABLE_CUSTOM_SHAPE_POINTS,
  MIN_TABLE_CUSTOM_SHAPE_POINTS,
  createDefaultTableCustomShape,
  insertTableCustomShapePoint,
  normalizeTableCustomShape,
  removeTableCustomShapePoint,
  updateTableCustomShapePoint,
} from '../utils/tableCustomShape';
import { MOBILE_FLOOR_PLAN_EDIT_ZOOM } from '../utils/floorPlanTouch';
import { areTableZonePropsEqual, resolveGuestForSeat } from '../utils/tablePerf';
import LockBadge from './LockBadge';

const MOBILE_EDIT_ZOOM_PERCENT = Math.round(MOBILE_FLOOR_PLAN_EDIT_ZOOM * 100);
const TABLE_DIAGRAM_SIZE = 260;
const SEAT_RADIUS = 26;

// ── Per-seat droppable slot ──────────────────────────────────────
// SeatSlot needs its own confirm state, so we isolate it.
const SeatSlot = memo(function SeatSlot({
  tableId,
  seatIndex,
  guest,
  locked,
  found = false,
  disabled = false,
  interactionDisabled = false,
  onMoveOut,
  onOpenMenu,
  onEdit,
  onDelete,
  cx,
  cy,
  seatR,
  nearest,
}) {
  const isEmpty = !guest;
  // Always register as droppable (even occupied) so dnd-kit tracks it;
  // actual accept/reject logic is in handleDragEnd via elementFromPoint.
  const { setNodeRef: setDroppableNodeRef, isOver } = useDroppable({
    id: `${tableId}:seat:${seatIndex}`,
    data: { tableId, seatIndex, isEmpty }, // isEmpty passed for accurate drop validation
    disabled,
  });
  const {
    attributes,
    listeners,
    setNodeRef: setDraggableNodeRef,
    transform,
    isDragging,
  } = useDraggable({
    id: guest?.id ?? `${tableId}:seat:${seatIndex}:empty`,
    data: { guestId: guest?.id ?? null, tableId, seatIndex },
    disabled: isEmpty || disabled,
  });
  const draggableListeners = disabled ? {} : listeners ?? {};
  const draggableAttributes = disabled ? {} : attributes ?? {};
  const setNodeRef = (node) => {
    setDroppableNodeRef(node);
    setDraggableNodeRef(node);
  };

  const categoryVisual = guest ? getCategoryVisual(guest.category) : null;
  const partyLabel = guest?.partyId
    ? guest.partyRole === 'companion' ? '同行座位' : '主要座位'
    : '';
  const disabledReason = interactionDisabled
    ? `請先放大至 ${MOBILE_EDIT_ZOOM_PERCENT}% 編輯座位`
    : '桌型編輯中';

  const style = {
    left:   cx - seatR,
    top:    cy - seatR,
    width:  seatR * 2,
    height: seatR * 2,
    position: 'absolute',
    // How far the phone hit area may grow before it would reach a neighbour.
    '--seat-nearest': `${nearest}px`,
    // When dragging, DON'T move the original seat element.  Keep it in
    // place as a dim placeholder — only the DragOverlay ghost follows the
    // cursor.  If we applied the transform, the original seat would land
    // on top of the target seat and elementsFromPoint would resolve it as
    // the drop target (source === target → swap is a no-op → guest snaps
    // back).
    transform: isDragging ? undefined : CSS.Translate.toString(transform),
    ...(categoryVisual
      ? {
        '--seat-cat-border': categoryVisual.floorBorder,
        '--seat-cat-bg': categoryVisual.floorBackground,
      }
      : {}),
  };

  // data-* attrs are used by elementFromPoint in handleDragEnd
  const dataAttrs = {
    'data-table-id':  tableId,
    'data-seat-index': String(seatIndex),
    'data-seat-empty': isEmpty ? 'true' : 'false',
    'data-seat-disabled': disabled ? 'true' : 'false',
  };

  // ── Seat-level delete confirm state ──
  const [pendingDelete, setPendingDelete] = useState(false);
  const resetTimer = useRef(null);
  const lastPointerTypeRef = useRef('mouse');

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const stopSeatActionEvent = (event) => {
    event.stopPropagation();
  };

  const handleSeatActionClick = (event, action) => {
    event.stopPropagation();
    event.preventDefault();
    action?.();
  };

  const handleSeatDeleteClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (disabled || !guest) return;
    if (!pendingDelete) {
      setPendingDelete(true);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setPendingDelete(false), 3000);
    } else {
      clearTimeout(resetTimer.current);
      setPendingDelete(false);
      onDelete?.(guest.id);
    }
  };

  if (isEmpty) {
    return (
      <div
        ref={setNodeRef}
        className={`table-zone__seat table-zone__seat--empty${isOver ? ' table-zone__seat--over' : ''}${disabled ? ' table-zone__seat--disabled' : ''}`}
        style={style}
        aria-label={`座位 ${seatIndex + 1}${disabled ? `（${disabledReason}）` : '（空）'}`}
        aria-disabled={disabled ? 'true' : undefined}
        {...dataAttrs}
      >
        <span className="table-zone__seat-num" style={{ pointerEvents: 'none' }}>{seatIndex + 1}</span>
      </div>
    );
  }

  const handleFilledSeatKeyDown = (e) => {
    if (disabled || e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onOpenMenu) onOpenMenu(guest.id, e.currentTarget);
      else onMoveOut(guest.id);
    }
  };

  const handleFilledSeatClick = (event) => {
    if (event.defaultPrevented || event.target?.closest?.('[data-seat-action]')) return;
    if (lastPointerTypeRef.current === 'touch') {
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      return;
    }
    onMoveOut(guest.id);
  };

  const handleFilledSeatPointerDown = (event) => {
    lastPointerTypeRef.current = event.pointerType || 'mouse';
    draggableListeners.onPointerDown?.(event);
  };

  return (
    <div
      ref={setNodeRef}
      className={[
        'table-zone__seat',
        'table-zone__seat--filled',
        isOver ? 'table-zone__seat--swap-target' : '',
        guest.partyId ? 'table-zone__seat--party' : '',
        guest.partyRole === 'companion' ? 'table-zone__seat--companion' : '',
        locked ? 'table-zone__seat--locked' : '',
        found ? 'table-zone__seat--found' : '',
        disabled ? 'table-zone__seat--disabled' : '',
        isDragging ? 'table-zone__seat--dragging' : '',
      ].filter(Boolean).join(' ')}
      style={style}
      {...draggableListeners}
      {...draggableAttributes}
      onPointerDown={disabled ? undefined : handleFilledSeatPointerDown}
      onClick={disabled ? undefined : handleFilledSeatClick}
      title={`${guest.name}（${categoryVisual.label}）${partyLabel ? '\n' + partyLabel : ''}${guest.diet ? '\n飲食: ' + guest.diet : ''}${disabled ? `\n${disabledReason}` : '\n點一下移回未分配；鍵盤按 Enter 開啟座位選單'}`}
      aria-label={disabled ? `${guest.name}，${disabledReason}` : `${guest.name}，${partyLabel || categoryVisual.label}，第 ${seatIndex + 1} 座，按 Enter 開啟座位選單`}
      aria-haspopup={disabled ? undefined : 'menu'}
      aria-roledescription={undefined}
      aria-describedby={undefined}
      aria-disabled={disabled ? 'true' : undefined}
      {...dataAttrs}
      role={disabled ? undefined : 'button'}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={handleFilledSeatKeyDown}
    >
      <span className="table-zone__seat-name" style={{ pointerEvents: 'none' }}>{guest.name}</span>
      {partyLabel && (
        <span className="table-zone__seat-party" aria-hidden="true">
          {guest.partyRole === 'companion' ? '同' : '主'}
        </span>
      )}
      <span className="table-zone__seat-lock">
        <LockBadge locked={locked} compact />
      </span>

      {/* Seat action overlay: edit + delete */}
      {!disabled && (onEdit || onDelete) && (
        <span
          className="table-zone__seat-actions"
          data-seat-action="menu"
          onPointerDown={stopSeatActionEvent}
          onMouseDown={stopSeatActionEvent}
          onTouchStart={stopSeatActionEvent}
          onClick={stopSeatActionEvent}
          onDoubleClick={stopSeatActionEvent}
        >
          <button
            type="button"
            className="table-zone__seat-btn table-zone__seat-move-out"
            data-seat-action="move-out"
            onClick={(event) => handleSeatActionClick(event, () => onMoveOut(guest.id))}
            onPointerDown={stopSeatActionEvent}
            title="移回未分配"
            aria-label={`將 ${guest.name} 移回未分配`}
          >
            移
          </button>
          {onEdit && (
            <button
              type="button"
              className="table-zone__seat-btn"
              data-seat-action="edit"
              onClick={(event) => handleSeatActionClick(event, () => onEdit(guest))}
              onPointerDown={stopSeatActionEvent}
              title="編輯賓客資料"
              aria-label={`編輯 ${guest.name}`}
            >
              編
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className={`table-zone__seat-btn table-zone__seat-delete${pendingDelete ? ' table-zone__seat-delete--confirm' : ''}`}
              data-seat-action="delete"
              onClick={handleSeatDeleteClick}
              onPointerDown={stopSeatActionEvent}
              title={pendingDelete ? '再按一次確認刪除' : '刪除賓客'}
              aria-label={pendingDelete ? `確認刪除 ${guest.name}` : `刪除 ${guest.name}`}
            >
              {pendingDelete ? '!' : '刪'}
            </button>
          )}
        </span>
      )}
    </div>
  );
});

function TableZone({
  table,
  guests,
  guestById,
  lockedAssignments = {},
  onMoveOut,
  onRename,
  onRemove,
  onEdit,
  onDelete,
  onUpdateTableSettings,
  tableLocked = false,
  isDraggingGuest = false,
  seatInteractionDisabled = false,
  found = false,
  foundGuestId = null,
  onOpenSeatMenu,
}) {
  const capacity = normalizeTableCapacity(table.seats);
  const tableType = normalizeTableType(table.type);
  const tableRotation = normalizeTableRotation(table.rotation, tableType);
  const customShape = normalizeTableCustomShape(table.customShape) ?? createDefaultTableCustomShape();
  const isCustomTable = tableType === 'custom';
  const canEditCustomShape = isCustomTable && !tableLocked && !seatInteractionDisabled;
  const filledCount = (table.guestIds ?? []).filter(Boolean).length;
  const isFull      = filledCount >= capacity;
  const isAlmostFull = !isFull && capacity - filledCount <= 2;

  // Inline rename (double-click on centre label)
  const [editing, setEditing]       = useState(false);
  const [labelDraft, setLabelDraft] = useState(table.label);
  const inputRef = useRef(null);
  const articleRef = useRef(null);
  const [customEditMode, setCustomEditMode] = useState(false);
  const [selectedCustomPoint, setSelectedCustomPoint] = useState(null);
  const customDragRef = useRef(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const customEditModeActive = customEditMode && canEditCustomShape;

  useEffect(() => {
    if (!canEditCustomShape) {
      customDragRef.current = null;
    }
  }, [canEditCustomShape]);

  const commitRename = () => {
    setEditing(false);
    const trimmed = labelDraft.trim();
    if (trimmed && trimmed !== table.label) onRename(table.id, trimmed);
    else setLabelDraft(table.label);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter')  commitRename();
    if (e.key === 'Escape') { setLabelDraft(table.label); setEditing(false); }
  };

  const handleRemoveClick = (event) => {
    event.stopPropagation();
    if (tableLocked) return;
    onRemove?.(table.id);
  };

  // Layout constants
  const SIZE       = TABLE_DIAGRAM_SIZE;
  const SEAT_R     = SEAT_RADIUS;
  const geometry = useMemo(() => buildTableGeometry(tableType, capacity, {
    centerX: SIZE / 2,
    centerY: SIZE / 2,
    seatRadius: SEAT_R,
    rotationDeg: tableRotation,
    customShape: table.customShape,
  }), [SIZE, SEAT_R, tableType, capacity, tableRotation, table.customShape]);
  const seatNearestDistances = useMemo(
    () => Array.from({ length: capacity }, (_, i) => nearestSeatDistance(geometry.seats, i, capacity)),
    [geometry.seats, capacity]
  );
  const editableSurfacePoints = isCustomTable && geometry.surface.kind === 'polygon'
    ? geometry.surface.points
    : [];
  const editableSeatPathPoints = isCustomTable && geometry.orbit.kind === 'polygon'
    ? geometry.orbit.points
    : [];
  const customEditorHelpId = `${table.id}-custom-shape-help`;

  const handleCapacityChange = (event) => {
    const nextCapacity = normalizeTableCapacity(event.target.value);
    onUpdateTableSettings?.(table.id, { seats: Math.max(nextCapacity, filledCount) });
  };

  const handleTypeChange = (event) => {
    onUpdateTableSettings?.(table.id, { type: event.target.value });
  };

  const commitCustomShape = (nextShape) => {
    const normalized = normalizeTableCustomShape(nextShape);
    if (normalized) onUpdateTableSettings?.(table.id, { customShape: normalized });
  };

  const getSvgPoint = (event) => {
    const svg = event.currentTarget.ownerSVGElement ?? event.currentTarget;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * SIZE,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * SIZE,
    };
  };

  const getCustomShapePoint = (event) => {
    const point = getSvgPoint(event);
    return tableRotation
      ? rotatePointDegrees(point, SIZE / 2, SIZE / 2, -tableRotation)
      : point;
  };

  const handleCustomEditToggle = () => {
    if (!canEditCustomShape) return;
    setCustomEditMode(active => !active);
    setSelectedCustomPoint(null);
    customDragRef.current = null;
  };

  const handleCustomPointPointerDown = (event, pointIndex) => {
    if (!canEditCustomShape || !customEditModeActive) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    articleRef.current?.focus({ preventScroll: true });
    customDragRef.current = { pointerId: event.pointerId, pointIndex };
    setSelectedCustomPoint(pointIndex);
  };

  const handleCustomPointPointerMove = (event, pointIndex) => {
    const activeDrag = customDragRef.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId || activeDrag.pointIndex !== pointIndex) return;
    event.stopPropagation();
    event.preventDefault();
    commitCustomShape(updateTableCustomShapePoint(customShape, pointIndex, getCustomShapePoint(event)));
  };

  const handleCustomPointPointerUp = (event) => {
    const activeDrag = customDragRef.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    customDragRef.current = null;
  };

  const handleCustomPathDoubleClick = (event) => {
    if (!canEditCustomShape || !customEditModeActive) return;
    event.stopPropagation();
    event.preventDefault();
    const nextShape = insertTableCustomShapePoint(customShape, getCustomShapePoint(event));
    commitCustomShape(nextShape);
    setSelectedCustomPoint(Math.min(nextShape.surface.points.length - 1, selectedCustomPoint ?? 0));
  };

  const handleCustomEditorKeyDown = (event) => {
    if (!customEditModeActive) return;
    if (event.target?.matches?.('input, select, button, textarea')) return;

    if (event.key === 'Escape' || event.key === 'Enter') {
      event.preventDefault();
      setCustomEditMode(false);
      setSelectedCustomPoint(null);
      customDragRef.current = null;
      return;
    }

    if ((event.key === 'Backspace' || event.key === 'Delete') && selectedCustomPoint !== null) {
      event.preventDefault();
      const nextShape = removeTableCustomShapePoint(customShape, selectedCustomPoint);
      commitCustomShape(nextShape);
      setSelectedCustomPoint(Math.min(selectedCustomPoint, nextShape.surface.points.length - 1));
    }
  };

  return (
    <article
      ref={articleRef}
      className={[
        'table-zone',
        `table-zone--type-${tableType}`,
        isFull ? 'table-zone--full table-zone--locked' : '',
        isAlmostFull ? 'table-zone--almost-full' : '',
        tableLocked ? 'table-zone--table-locked' : '',
        found ? 'table-zone--found' : '',
        customEditModeActive ? 'table-zone--editing-custom' : '',
        seatInteractionDisabled ? 'table-zone--seat-interaction-disabled' : '',
        isDraggingGuest && !isFull && !customEditModeActive && !seatInteractionDisabled ? 'table-zone--drop-ready' : '',
      ].filter(Boolean).join(' ')}
      data-full={isFull ? 'true' : 'false'}
      data-table-type={tableType}
      data-table-rotation={tableRotation}
      data-custom-shape-editing={customEditModeActive ? 'true' : 'false'}
      tabIndex={customEditModeActive ? 0 : undefined}
      onKeyDown={handleCustomEditorKeyDown}
      aria-describedby={customEditModeActive ? customEditorHelpId : undefined}
      aria-label={`${table.label}，${filledCount}/${capacity} 人，${getTableTypeLabel(tableType)}${tableRotation ? `，方向 ${tableRotation} 度` : ''}${isFull ? '，已滿桌' : ''}${customEditModeActive ? '，桌型編輯中' : ''}`}
    >
      <button
        type="button"
        className="table-zone__remove-icon"
        onClick={handleRemoveClick}
        onPointerDown={event => event.stopPropagation()}
        disabled={tableLocked}
        title={tableLocked ? '桌子已鎖定，請先解鎖再刪除此桌' : '刪除此桌'}
        aria-label={tableLocked ? `${table.label} 已鎖定，請先解鎖再刪除此桌` : `刪除 ${table.label}`}
      >
        X
      </button>

      {/* ── Shape-driven table diagram ── */}
      <div
        className="table-zone__diagram"
        id={`table-drop-${table.id}`}
        style={{ width: SIZE, height: SIZE }}
      >
        {/* SVG background elements */}
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="table-zone__svg"
          aria-hidden="true"
        >
          {/* Table surface */}
          {renderTableShape(geometry.surface, 'table-zone__surface')}
          {geometry.accents.map((shape, index) => renderTableShape(
            shape,
            'table-zone__surface-accent',
            { key: `accent-${index}` }
          ))}
          {/* Seat orbit guide ring */}
          {renderTableShape(geometry.orbit, 'table-zone__orbit')}
          {customEditModeActive && editableSeatPathPoints.length >= MIN_TABLE_CUSTOM_SHAPE_POINTS && (
            <polygon
              className="table-zone__custom-editor-seat-path"
              points={toSvgPoints(editableSeatPathPoints)}
            />
          )}
          {customEditModeActive && editableSurfacePoints.length >= MIN_TABLE_CUSTOM_SHAPE_POINTS && (
            <polygon
              className="table-zone__custom-editor-path"
              points={toSvgPoints(editableSurfacePoints)}
              onDoubleClick={handleCustomPathDoubleClick}
            />
          )}
          {customEditModeActive && editableSurfacePoints.map((point, index) => (
            <circle
              key={`custom-point-${index}`}
              className={[
                'table-zone__custom-editor-point',
                selectedCustomPoint === index ? 'table-zone__custom-editor-point--selected' : '',
              ].filter(Boolean).join(' ')}
              cx={point.x}
              cy={point.y}
              r="7"
              data-custom-shape-point={String(index)}
              onPointerDown={event => handleCustomPointPointerDown(event, index)}
              onPointerMove={event => handleCustomPointPointerMove(event, index)}
              onPointerUp={handleCustomPointPointerUp}
              onPointerCancel={handleCustomPointPointerUp}
            />
          ))}
        </svg>

        {/* ── Seat slots (HTML layer for interaction) ── */}
        {Array.from({ length: capacity }).map((_, i) => {
          const seat = geometry.seats[i];
          const guestId  = table.guestIds[i];
          const guest    = resolveGuestForSeat(guestId, guestById, guests);

          return (
            <SeatSlot
              key={`${table.id}:${i}:${guestId ?? 'empty'}`}
              tableId={table.id}
              seatIndex={i}
              guest={guest}
              locked={Boolean(guest && lockedAssignments?.[guest.id])}
              found={Boolean(guest) && guest.id === foundGuestId}
              disabled={customEditModeActive || seatInteractionDisabled}
              interactionDisabled={seatInteractionDisabled}
              onMoveOut={onMoveOut}
              onOpenMenu={onOpenSeatMenu}
              nearest={seatNearestDistances[i]}
              onEdit={onEdit}
              onDelete={onDelete}
              cx={seat.x}
              cy={seat.y}
              seatR={SEAT_R}
            />
          );
        })}

        {/* ── Table centre label ── */}
        <div
          className="table-zone__center-label"
          style={{
            width: geometry.labelBox.width,
            height: geometry.labelBox.height,
            left: geometry.labelBox.left,
            top: geometry.labelBox.top,
          }}
        >
          {editing ? (
            <input
              ref={inputRef}
              className="table-zone__rename-input"
              value={labelDraft}
              onChange={e => setLabelDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={handleKeyDown}
              maxLength={12}
              aria-label="重新命名桌次"
            />
          ) : (
            <span
              className="table-zone__label"
              onDoubleClick={() => { setLabelDraft(table.label); setEditing(true); }}
              title="雙擊重新命名"
            >
              {table.label}
            </span>
          )}
          <span className="table-zone__count">
            {filledCount}/{capacity}
          </span>
        </div>
      </div>

      {/* ── Controls ── */}
      <div
        className={`table-zone__settings${isCustomTable ? ' table-zone__settings--custom' : ''}`}
        aria-label={`${table.label} 桌型與容量`}
      >
        <label>
          <span>桌型</span>
          <select value={tableType} onChange={handleTypeChange} disabled={tableLocked}>
            {TABLE_TYPES.map(type => (
              <option key={type.id} value={type.id}>{type.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>容量</span>
          <input
            type="number"
            min={Math.max(MIN_TABLE_CAPACITY, filledCount)}
            max={MAX_TABLE_CAPACITY}
            value={capacity}
            onChange={handleCapacityChange}
            disabled={tableLocked || seatInteractionDisabled}
            aria-label={`${table.label} 容量`}
          />
        </label>
        {isCustomTable && (
          <button
            type="button"
            className="table-zone__custom-edit-btn"
            onClick={handleCustomEditToggle}
            disabled={tableLocked || seatInteractionDisabled}
            aria-pressed={customEditModeActive}
          >
            {customEditModeActive ? '完成' : '編輯桌型'}
          </button>
        )}
        {customEditModeActive && (
          <div id={customEditorHelpId} className="table-zone__custom-editor-help">
            拖曳角點；雙擊外框新增；Delete 刪除選取點（{customShape.surface.points.length}/{MAX_TABLE_CUSTOM_SHAPE_POINTS}）
          </div>
        )}
      </div>
    </article>
  );
}

export default memo(TableZone, areTableZonePropsEqual);

function nearestSeatDistance(seats, index, capacity) {
  const { x, y } = seats[index];
  const distances = seats.slice(0, capacity)
    .filter((_, other) => other !== index)
    .map(seat => Math.hypot(seat.x - x, seat.y - y));
  return distances.length > 0 ? Math.floor(Math.min(...distances)) : 1000;
}

function renderTableShape(shape, className, extraProps = {}) {
  const { key, ...shapeProps } = extraProps;

  if (shape.kind === 'circle') {
    return (
      <circle
        key={key}
        {...shapeProps}
        cx={shape.cx}
        cy={shape.cy}
        r={shape.r}
        className={className}
      />
    );
  }

  if (shape.kind === 'ellipse') {
    return (
      <ellipse
        key={key}
        {...shapeProps}
        cx={shape.cx}
        cy={shape.cy}
        rx={shape.rx}
        ry={shape.ry}
        transform={shapeRotationTransform(shape)}
        className={className}
      />
    );
  }

  if (shape.kind === 'rect') {
    return (
      <rect
        key={key}
        {...shapeProps}
        x={shape.x}
        y={shape.y}
        width={shape.width}
        height={shape.height}
        rx={shape.rx}
        transform={shapeRotationTransform(shape)}
        className={className}
      />
    );
  }

  return (
    <polygon
      key={key}
      {...shapeProps}
      points={toSvgPoints(shape.points)}
      className={className}
    />
  );
}

function rotatePointDegrees(point, centerX, centerY, rotation) {
  const radians = (rotation * Math.PI) / 180;
  const dx = point.x - centerX;
  const dy = point.y - centerY;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: centerX + dx * cos - dy * sin,
    y: centerY + dx * sin + dy * cos,
  };
}

function shapeRotationTransform(shape) {
  if (!shape.rotation) return undefined;
  const centerX = shape.cx ?? shape.x + shape.width / 2;
  const centerY = shape.cy ?? shape.y + shape.height / 2;
  return `rotate(${shape.rotation} ${centerX} ${centerY})`;
}

function toSvgPoints(points) {
  return points.map(point => `${point.x},${point.y}`).join(' ');
}
