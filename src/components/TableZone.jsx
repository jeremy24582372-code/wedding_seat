import { useState, useRef, useEffect } from 'react';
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
  normalizeTableType,
} from '../utils/constants';
import { buildTableGeometry } from '../utils/tableGeometry';
import LockBadge from './LockBadge';


// ── Per-seat droppable slot ──────────────────────────────────────
// SeatSlot needs its own confirm state, so we isolate it.
function SeatSlot({ tableId, seatIndex, guest, locked, onMoveOut, onEdit, onDelete, cx, cy, seatR }) {
  const isEmpty = !guest;
  // Always register as droppable (even occupied) so dnd-kit tracks it;
  // actual accept/reject logic is in handleDragEnd via elementFromPoint.
  const { setNodeRef: setDroppableNodeRef, isOver } = useDroppable({
    id: `${tableId}:seat:${seatIndex}`,
    data: { tableId, seatIndex, isEmpty }, // isEmpty passed for accurate drop validation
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
    disabled: isEmpty,
  });
  const draggableListeners = listeners ?? {};
  const draggableAttributes = attributes ?? {};
  const setNodeRef = (node) => {
    setDroppableNodeRef(node);
    setDraggableNodeRef(node);
  };

  const categoryVisual = guest ? getCategoryVisual(guest.category) : null;
  const partyLabel = guest?.partyId
    ? guest.partyRole === 'companion' ? '同行座位' : '主要座位'
    : '';

  const style = {
    left:   cx - seatR,
    top:    cy - seatR,
    width:  seatR * 2,
    height: seatR * 2,
    position: 'absolute',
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
  };

  // ── Seat-level delete confirm state ──
  const [pendingDelete, setPendingDelete] = useState(false);
  const resetTimer = useRef(null);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const handleSeatDeleteClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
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
        className={`table-zone__seat table-zone__seat--empty${isOver ? ' table-zone__seat--over' : ''}`}
        style={style}
        aria-label={`座位 ${seatIndex + 1}（空）`}
        {...dataAttrs}
      >
        <span className="table-zone__seat-num" style={{ pointerEvents: 'none' }}>{seatIndex + 1}</span>
      </div>
    );
  }

  const handleFilledSeatKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onMoveOut(guest.id);
    }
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
        isDragging ? 'table-zone__seat--dragging' : '',
      ].filter(Boolean).join(' ')}
      style={style}
      {...draggableListeners}
      {...draggableAttributes}
      onClick={() => onMoveOut(guest.id)}
      title={`${guest.name}（${categoryVisual.label}）${partyLabel ? '\n' + partyLabel : ''}${guest.diet ? '\n飲食: ' + guest.diet : ''}\n點擊移回未分配`}
      aria-label={`${guest.name}，${partyLabel || categoryVisual.label}，點擊移回未分配`}
      {...dataAttrs}
      role="button"
      tabIndex={0}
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
      {(onEdit || onDelete) && (
        <span className="table-zone__seat-actions">
          {onEdit && (
            <span
              className="table-zone__seat-btn"
              onClick={(e) => { e.stopPropagation(); onEdit(guest); }}
              onPointerDown={(e) => e.stopPropagation()}
              title="編輯賓客資料"
              role="button"
              aria-label={`編輯 ${guest.name}`}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onEdit(guest); } }}
            >
              編
            </span>
          )}
          {onDelete && (
            <span
              className={`table-zone__seat-btn table-zone__seat-delete${pendingDelete ? ' table-zone__seat-delete--confirm' : ''}`}
              onClick={handleSeatDeleteClick}
              onPointerDown={(e) => e.stopPropagation()}
              title={pendingDelete ? '再按一次確認刪除' : '刪除賓客'}
              role="button"
              aria-label={pendingDelete ? `確認刪除 ${guest.name}` : `刪除 ${guest.name}`}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSeatDeleteClick(e); }}
            >
              {pendingDelete ? '!' : '刪'}
            </span>
          )}
        </span>
      )}
    </div>
  );
}

export default function TableZone({
  table,
  guests,
  lockedAssignments = {},
  onMoveOut,
  onRename,
  onRemove,
  onEdit,
  onDelete,
  onUpdateTableSettings,
  tableLocked = false,
  tableLockVersion = 0,
  isDraggingGuest = false,
}) {
  const capacity = normalizeTableCapacity(table.seats);
  const tableType = normalizeTableType(table.type);
  const filledCount = table.guestIds.filter(Boolean).length;
  const isFull      = filledCount >= capacity;
  const remainingSeats = Math.max(0, capacity - filledCount);
  const isAlmostFull = remainingSeats > 0 && remainingSeats <= 2;

  // Inline rename (double-click on centre label)
  const [editing, setEditing]       = useState(false);
  const [labelDraft, setLabelDraft] = useState(table.label);
  const inputRef = useRef(null);
  const [pendingRemove, setPendingRemove] = useState(false);
  const [pendingRemoveLockVersion, setPendingRemoveLockVersion] = useState(null);
  const removeResetTimer = useRef(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  useEffect(() => () => clearTimeout(removeResetTimer.current), []);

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

  const handleRemoveClick = () => {
    if (tableLocked) return;

    if (filledCount === 0) {
      onRemove(table.id);
      return;
    }

    const removeConfirmationActive = pendingRemove && pendingRemoveLockVersion === tableLockVersion;

    if (!removeConfirmationActive) {
      setPendingRemove(true);
      setPendingRemoveLockVersion(tableLockVersion);
      clearTimeout(removeResetTimer.current);
      removeResetTimer.current = setTimeout(() => {
        setPendingRemove(false);
        setPendingRemoveLockVersion(null);
      }, 4000);
      return;
    }

    clearTimeout(removeResetTimer.current);
    setPendingRemove(false);
    setPendingRemoveLockVersion(null);
    onRemove(table.id);
  };

  // Layout constants
  const SIZE       = 260;
  const SEAT_R     = 26;
  const geometry = buildTableGeometry(tableType, capacity, {
    centerX: SIZE / 2,
    centerY: SIZE / 2,
    seatRadius: SEAT_R,
  });
  const removeConfirmationActive = pendingRemove && !tableLocked && pendingRemoveLockVersion === tableLockVersion;

  const handleCapacityChange = (event) => {
    const nextCapacity = normalizeTableCapacity(event.target.value);
    onUpdateTableSettings?.(table.id, { seats: Math.max(nextCapacity, filledCount) });
  };

  const handleTypeChange = (event) => {
    onUpdateTableSettings?.(table.id, { type: event.target.value });
  };

  return (
    <article
      className={[
        'table-zone',
        `table-zone--type-${tableType}`,
        isFull ? 'table-zone--full table-zone--locked' : '',
        isAlmostFull ? 'table-zone--almost-full' : '',
        tableLocked ? 'table-zone--table-locked' : '',
        isDraggingGuest && !isFull ? 'table-zone--drop-ready' : '',
      ].filter(Boolean).join(' ')}
      data-full={isFull ? 'true' : 'false'}
      data-table-type={tableType}
      aria-label={`${table.label}，${filledCount}/${capacity} 人，${getTableTypeLabel(tableType)}${isFull ? '，已滿桌' : ''}`}
    >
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
        </svg>

        {/* ── Seat slots (HTML layer for interaction) ── */}
        {Array.from({ length: capacity }).map((_, i) => {
          const seat = geometry.seats[i];
          const guestId  = table.guestIds[i];
          const guest    = guestId ? guests.find(g => g.id === guestId) : null;

          return (
            <SeatSlot
              key={`${table.id}:${i}:${guestId ?? 'empty'}`}
              tableId={table.id}
              seatIndex={i}
              guest={guest}
              locked={Boolean(guest && lockedAssignments?.[guest.id])}
              onMoveOut={onMoveOut}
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
              onDoubleClick={() => setEditing(true)}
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
      <div className="table-zone__settings" aria-label={`${table.label} 桌型與容量`}>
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
            disabled={tableLocked}
            aria-label={`${table.label} 容量`}
          />
        </label>
      </div>

      <footer className="table-zone__footer">
        <button
          className={`table-zone__remove-btn${removeConfirmationActive ? ' table-zone__remove-btn--confirm' : ''}`}
          onClick={handleRemoveClick}
          disabled={tableLocked}
          title={
            tableLocked
              ? '桌子已鎖定，請先解鎖再刪除此桌'
              : filledCount === 0
              ? '刪除此空桌'
              : removeConfirmationActive
                ? `再按一次確認，將 ${filledCount} 位賓客移回未分配`
                : `此桌有 ${filledCount} 位賓客，需二次確認`
          }
          aria-label={
            tableLocked
              ? `${table.label} 已鎖定，請先解鎖再刪除此桌`
              : filledCount === 0
              ? `刪除空桌 ${table.label}`
              : removeConfirmationActive
                ? `確認刪除 ${table.label}，釋放 ${filledCount} 位賓客`
                : `刪除 ${table.label}，此桌有 ${filledCount} 位賓客，需二次確認`
          }
        >
          {tableLocked ? '桌子已鎖定' : filledCount > 0 && removeConfirmationActive ? `確認釋放 ${filledCount} 位` : '刪除此桌'}
        </button>
        {isFull && <span className="table-zone__full-badge">已滿 · {capacity} 人</span>}
        {isAlmostFull && <span className="table-zone__almost-full-badge">剩 {remainingSeats} 位</span>}
      </footer>
    </article>
  );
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
        className={className}
      />
    );
  }

  return (
    <polygon
      key={key}
      {...shapeProps}
      points={shape.points.map(point => `${point.x},${point.y}`).join(' ')}
      className={className}
    />
  );
}