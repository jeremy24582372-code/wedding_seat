import { v4 as uuidv4 } from 'uuid';
import {
  AUTOSAVE_DEBOUNCE_MS,
  DEFAULT_TABLE_CAPACITY,
  DEFAULT_TABLE_COUNT,
  DEFAULT_TABLE_TYPE,
  MAX_TABLE_CAPACITY,
  normalizeTableCapacity,
  normalizeTableType,
} from './constants.js';
import { DEFAULT_SEATING_RULES } from './autoSeatPlanner.js';
import { buildDefaultCanvasLayerOrder } from './canvasLayerOrder.js';
import { emptySeats, normalizeSeatArray } from './seatingHelpers.js';

export { AUTOSAVE_DEBOUNCE_MS };

export function buildInitialState(options = {}) {
  const tableCount = normalizeInitialTableCount(options.tableCount);
  const tableCapacity = normalizeTableCapacity(options.defaultTableCapacity ?? options.defaultTableSize, DEFAULT_TABLE_CAPACITY);
  const tableType = normalizeTableType(options.defaultTableType ?? DEFAULT_TABLE_TYPE);
  const tables = Array.from({ length: tableCount }, (_, i) => ({
    id: uuidv4(),
    label: `${i + 1}桌`,
    type: i === 0 && tableType === 'round' ? 'head' : tableType,
    rotation: 0,
    seats: tableCapacity,
    guestIds: emptySeats(tableCapacity),
  }));

  return {
    guests: [],
    tables,
    unassignedGuestIds: [],
    tablePositions: {},
    partyRows: [],
    guestGroups: [],
    seatingRules: DEFAULT_SEATING_RULES,
    lockedAssignments: {},
    venueElements: [],
    canvasLayerOrder: buildDefaultCanvasLayerOrder(tables, []),
    lastSaved: null,
  };
}

export function validateTableCapacity(tables) {
  return (tables ?? []).every(table => {
    const capacity = normalizeTableCapacity(table?.seats);
    return (table?.guestIds ?? []).filter(Boolean).length <= capacity;
  });
}

export function isValidSeatIndex(index, capacity = MAX_TABLE_CAPACITY) {
  return Number.isInteger(index) && index >= 0 && index < normalizeTableCapacity(capacity, MAX_TABLE_CAPACITY);
}

function uniqueGuestIds(values = [], validGuestIds = null) {
  const valid = validGuestIds ? new Set(validGuestIds) : null;
  const seen = new Set();
  return (values ?? [])
    .map(id => String(id ?? '').trim())
    .filter(id => {
      if (!id || seen.has(id)) return false;
      if (valid && !valid.has(id)) return false;
      seen.add(id);
      return true;
    });
}

function insertGuestIntoUnassignedOrder(currentIds, guestId, guests = []) {
  const guestIds = uniqueGuestIds((guests ?? []).map(guest => guest.id));
  const ids = uniqueGuestIds(currentIds, guestIds);
  if (ids.includes(guestId)) return ids;

  const orderByGuestId = new Map((guests ?? []).map((guest, index) => [guest.id, index]));
  const guestOrder = orderByGuestId.get(guestId);
  if (!Number.isInteger(guestOrder)) return [...ids, guestId];

  const insertAt = ids.findIndex(id => {
    const order = orderByGuestId.has(id) ? orderByGuestId.get(id) : Number.POSITIVE_INFINITY;
    return order > guestOrder;
  });

  if (insertAt === -1) return [...ids, guestId];
  return [...ids.slice(0, insertAt), guestId, ...ids.slice(insertAt)];
}

export function reorderUnassignedGuestIds(unassignedGuestIds, guestId, targetGuestId, position = 'before') {
  const ids = uniqueGuestIds(unassignedGuestIds);
  if (!guestId || !targetGuestId || guestId === targetGuestId) return ids;
  if (!ids.includes(guestId) || !ids.includes(targetGuestId)) return ids;

  const next = ids.filter(id => id !== guestId);
  const targetIndex = next.indexOf(targetGuestId);
  if (targetIndex === -1) return ids;

  const insertAt = position === 'after' ? targetIndex + 1 : targetIndex;
  return [...next.slice(0, insertAt), guestId, ...next.slice(insertAt)];
}

export function moveGuestRecordNearGuest(guests, guestId, targetGuestId, position = 'before') {
  if (!guestId || !targetGuestId || guestId === targetGuestId) return guests;

  const movingGuest = (guests ?? []).find(guest => guest.id === guestId);
  if (!movingGuest) return guests;

  const withoutMoving = (guests ?? []).filter(guest => guest.id !== guestId);
  const targetIndex = withoutMoving.findIndex(guest => guest.id === targetGuestId);
  if (targetIndex === -1) return guests;

  const insertAt = position === 'after' ? targetIndex + 1 : targetIndex;
  return [
    ...withoutMoving.slice(0, insertAt),
    movingGuest,
    ...withoutMoving.slice(insertAt),
  ];
}

export function computeGuestMove(prev, guestId, targetTableId, seatIndex = null) {
  const guest = prev.guests.find(g => g.id === guestId);
  if (!guest) {
    return { nextState: prev, result: { success: false, reason: '賓客不存在' } };
  }

  const updatedTables = prev.tables.map(table => ({
    ...table,
    guestIds: table.guestIds.map(id => (id === guestId ? null : id)),
  }));
  const validGuestIds = (prev.guests ?? []).map(item => item.id);
  const currentUnassigned = uniqueGuestIds(prev.unassignedGuestIds, validGuestIds);
  const wasUnassigned = currentUnassigned.includes(guestId);
  let updatedUnassigned = currentUnassigned.filter(id => id !== guestId);

  if (targetTableId !== null) {
    const tableIndex = updatedTables.findIndex(table => table.id === targetTableId);
    if (tableIndex === -1) {
      return { nextState: prev, result: { success: false, reason: '桌次不存在' } };
    }

    const capacity = normalizeTableCapacity(updatedTables[tableIndex].seats);
    const seats = normalizeSeatArray(updatedTables[tableIndex].guestIds, capacity);

    if (seatIndex !== null) {
      if (!isValidSeatIndex(seatIndex, capacity)) {
        return { nextState: prev, result: { success: false, reason: '座位不存在' } };
      }

      if (seats[seatIndex] !== null && seats[seatIndex] !== guestId) {
        return { nextState: prev, result: { success: false, reason: '該座位已有人' } };
      }
      seats[seatIndex] = guestId;
    } else {
      const emptyIndex = seats.indexOf(null);
      if (emptyIndex === -1) {
        return {
          nextState: prev,
          result: { success: false, reason: `${updatedTables[tableIndex].label} 已滿 (${capacity} 人)` },
        };
      }
      seats[emptyIndex] = guestId;
    }

    updatedTables[tableIndex] = { ...updatedTables[tableIndex], guestIds: seats };
  } else {
    updatedUnassigned = wasUnassigned
      ? currentUnassigned
      : insertGuestIntoUnassignedOrder(updatedUnassigned, guestId, prev.guests);
  }

  return {
    nextState: {
      ...prev,
      guests: prev.guests.map(g =>
        g.id === guestId ? { ...g, tableId: targetTableId } : g
      ),
      tables: updatedTables,
      unassignedGuestIds: updatedUnassigned,
      lastSaved: new Date().toISOString(),
    },
    result: { success: true },
  };
}


function normalizeInitialTableCount(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TABLE_COUNT;
  return Math.min(80, Math.max(1, Math.floor(parsed)));
}
