import {
  DEFAULT_TABLE_CAPACITY,
  MAX_CANVAS_SIZE,
  MAX_VENUE_ELEMENT_HEIGHT,
  MAX_VENUE_ELEMENT_WIDTH,
  MIN_VENUE_ELEMENT_HEIGHT,
  MIN_VENUE_ELEMENT_WIDTH,
  defaultTablePosition,
  normalizeCategory,
  normalizeTableCapacity,
  normalizeTableRotation,
  normalizeTableType,
  normalizeVenueLabelFontSize,
  isLegacyStageVenueElement,
} from './constants.js';
import { normalizeLockedAssignments, normalizeSeatingRules } from './autoSeatPlanner.js';
import { CANVAS_LAYER_TABLE, makeCanvasLayerRef, normalizeCanvasLayerOrder, removeCanvasLayerRef } from './canvasLayerOrder.js';
import { normalizeGuestGroups, normalizeLockedAssignmentsForGuests } from './guestGroups.js';
import { normalizePartyRole, normalizePartyRows } from './partyRows.js';
import { emptySeats } from './seatingHelpers.js';
import { normalizeTableCustomShape } from './tableCustomShape.js';
import { createDefaultVenueCustomShape, normalizeVenueCustomShape } from './venueCustomShape.js';

function normalizeId(value) {
  return String(value ?? '').trim();
}

function listValues(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, item]) => item);
}

function uniqueIds(values, validGuestIds = null) {
  const valid = validGuestIds ? new Set(validGuestIds) : null;
  const seen = new Set();
  return (values ?? [])
    .map(normalizeId)
    .filter(id => {
      if (!id || seen.has(id)) return false;
      if (valid && !valid.has(id)) return false;
      seen.add(id);
      return true;
    });
}

function orderedSeatEntries(guestIds) {
  return Object.entries(guestIds ?? {})
    .map(([index, guestId]) => ({
      index: Number(index),
      guestId: normalizeId(guestId),
    }))
    .filter(entry => Number.isInteger(entry.index) && entry.guestId)
    .sort((a, b) => a.index - b.index);
}

function buildGuestTableMap(tables) {
  const tableIdByGuestId = new Map();
  (tables ?? []).forEach(table => {
    (table.guestIds ?? []).forEach(guestId => {
      if (guestId) tableIdByGuestId.set(guestId, table.id);
    });
  });
  return tableIdByGuestId;
}

function normalizeGuestRecords(guests) {
  const seenGuestIds = new Set();
  return listValues(guests)
    .map(guest => {
      const id = normalizeId(guest?.id);
      if (!id || seenGuestIds.has(id)) return null;
      seenGuestIds.add(id);

      return {
        ...guest,
        id,
        name: String(guest?.name ?? '').trim(),
        tableId: guest?.tableId ?? null,
        category: normalizeCategory(guest?.category),
        source: guest?.source ?? 'manual',
        diet: guest?.diet ?? guest?.note ?? '',
        partyId: guest?.partyId ?? null,
        partyRole: normalizePartyRole(guest?.partyRole),
        nameEdited: guest?.nameEdited === true, // Preserve user-locked companion names; fallback false for old data
      };
    })
    .filter(guest => guest && guest.name);
}

function normalizeTableRecords(tables, validGuestIds) {
  const assignedGuestIds = new Set();
  const releasedGuestIds = [];

  const normalizedTables = listValues(tables)
    .map(table => {
      const id = normalizeId(table?.id);
      const label = String(table?.label ?? '').trim();
      if (!id || !label) return null;

      const capacity = normalizeTableCapacity(table?.seats ?? table?.capacity, DEFAULT_TABLE_CAPACITY);
      const seats = emptySeats(capacity);
      orderedSeatEntries(table?.guestIds).forEach(({ index, guestId }) => {
        if (!validGuestIds.has(guestId)) return;
        if (assignedGuestIds.has(guestId)) return;

        if (index >= 0 && index < capacity && seats[index] === null) {
          seats[index] = guestId;
          assignedGuestIds.add(guestId);
          return;
        }

        releasedGuestIds.push(guestId);
      });

      const type = normalizeTableType(table?.type);
      const customShape = normalizeTableCustomShape(table?.customShape);

      return {
        ...table,
        id,
        label,
        type,
        rotation: normalizeTableRotation(table?.rotation, type),
        seats: capacity,
        guestIds: seats,
        customShape: customShape ?? undefined,
      };
    })
    .filter(Boolean);

  return {
    tables: normalizedTables,
    assignedGuestIds,
    releasedGuestIds: uniqueIds(releasedGuestIds, validGuestIds),
  };
}

function normalizeUnassignedGuestIds(rawIds, guests, assignedGuestIds, extraReleasedIds = []) {
  const validGuestIds = new Set((guests ?? []).map(guest => guest.id));
  const allUnassignedCandidates = [
    ...listValues(rawIds),
    ...extraReleasedIds,
    ...guests
      .filter(guest => !assignedGuestIds.has(guest.id))
      .map(guest => guest.id),
  ];

  return uniqueIds(allUnassignedCandidates, validGuestIds)
    .filter(guestId => !assignedGuestIds.has(guestId));
}

function normalizeTablePositions(positions, validTableIds) {
  const valid = new Set(validTableIds);
  return Object.entries(positions ?? {}).reduce((acc, [tableId, position]) => {
    if (!valid.has(tableId)) return acc;
    const x = Number(position?.x);
    const y = Number(position?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return acc;
    acc[tableId] = { x, y };
    return acc;
  }, {});
}

function clampVenueNumber(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function normalizeVenueElementLabel(element, fallback) {
  if (!element || !Object.prototype.hasOwnProperty.call(element, 'label') || element.label == null) {
    return fallback;
  }

  return String(element.label).trim();
}

function normalizeVenueElements(value) {
  return listValues(value)
    .map((element, index) => {
      const id = normalizeId(element?.id) || `venue-${index + 1}`;
      const rawType = String(element?.type ?? 'custom').trim() || 'custom';
      const label = normalizeVenueElementLabel(element, '場地元素');
      if (isLegacyStageVenueElement(element)) return null;
      const type = rawType === 'stage' ? 'rectangle' : rawType;
      const x = Number(element?.x);
      const y = Number(element?.y);
      const width = Number(element?.width);
      const height = Number(element?.height);
      const rotation = Number(element?.rotation);
      const customShape = type === 'custom-shape'
        ? normalizeVenueCustomShape(element?.customShape) ?? createDefaultVenueCustomShape()
        : undefined;

      return {
        ...element,
        id,
        type,
        label,
        x: clampVenueNumber(x, 0, MAX_CANVAS_SIZE, 120),
        y: clampVenueNumber(y, 0, MAX_CANVAS_SIZE, 120),
        width: clampVenueNumber(width, MIN_VENUE_ELEMENT_WIDTH, MAX_VENUE_ELEMENT_WIDTH, 160),
        height: clampVenueNumber(height, MIN_VENUE_ELEMENT_HEIGHT, MAX_VENUE_ELEMENT_HEIGHT, 64),
        rotation: Number.isFinite(rotation) ? ((rotation % 360) + 360) % 360 : 0,
        labelFontSize: normalizeVenueLabelFontSize(element?.labelFontSize),
        locked: element?.locked === true,
        customShape,
      };
    })
    .filter(Boolean);
}
function normalizePartyRowsForGuests(partyRows, validGuestIds) {
  const valid = new Set(validGuestIds);
  return normalizePartyRows(listValues(partyRows))
    .map(row => ({
      ...row,
      guestIds: uniqueIds(row.guestIds, valid),
    }))
    .filter(row => row.guestIds.length > 0)
    .map(row => ({
      ...row,
      headcount: row.guestIds.length,
    }));
}

export function createNextTableLabel(tables = []) {
  const usedNumbers = new Set(
    (tables ?? [])
      .map(table => String(table?.label ?? '').replace(/\s+/g, '').match(/^(\d+)桌$/)?.[1])
      .filter(Boolean)
      .map(Number)
      .filter(number => Number.isInteger(number) && number > 0)
  );

  let nextNumber = 1;
  while (usedNumbers.has(nextNumber)) nextNumber += 1;
  return `${nextNumber}桌`;
}

export function normalizeSeatingState(rawData) {
  const guests = normalizeGuestRecords(rawData?.guests);
  const validGuestIds = new Set(guests.map(guest => guest.id));
  const { tables, assignedGuestIds, releasedGuestIds } = normalizeTableRecords(
    rawData?.tables,
    validGuestIds
  );
  const tableIdByGuestId = buildGuestTableMap(tables);
  const normalizedGuests = guests.map(guest => ({
    ...guest,
    tableId: tableIdByGuestId.get(guest.id) ?? null,
  }));
  const released = new Set(releasedGuestIds);
  const lockedAssignments = normalizeLockedAssignmentsForGuests(
    normalizeLockedAssignments(rawData?.lockedAssignments),
    validGuestIds
  );
  released.forEach(guestId => {
    delete lockedAssignments[guestId];
  });
  const partyRows = normalizePartyRowsForGuests(rawData?.partyRows, validGuestIds);
  const venueElements = normalizeVenueElements(rawData?.venueElements);

  return {
    guests: normalizedGuests,
    tables,
    unassignedGuestIds: normalizeUnassignedGuestIds(
      rawData?.unassignedGuestIds,
      normalizedGuests,
      assignedGuestIds,
      releasedGuestIds
    ),
    tablePositions: normalizeTablePositions(
      rawData?.tablePositions,
      tables.map(table => table.id)
    ),
    partyRows,
    guestGroups: normalizeGuestGroups(listValues(rawData?.guestGroups), validGuestIds, lockedAssignments),
    seatingRules: normalizeSeatingRules(rawData?.seatingRules),
    lockedAssignments,
    venueElements,
    canvasLayerOrder: normalizeCanvasLayerOrder(rawData?.canvasLayerOrder, tables, venueElements),
    lastSaved: rawData?.lastSaved ?? null,
    // Only present after a large import; see backupState.js.
    ...(rawData?.largeImport?.sourceRows > 0 ? { largeImport: rawData.largeImport } : {}),
  };
}

export const normalizeSeatingStateFromFirebase = normalizeSeatingState;

export function removeTableFromState(prev, tableId) {
  const table = (prev.tables ?? []).find(item => item.id === tableId);
  if (!table) return prev;

  const validGuestIds = new Set((prev.guests ?? []).map(guest => guest.id));
  const releasedGuestIds = uniqueIds([
    ...(table.guestIds ?? []),
    ...(prev.guests ?? [])
      .filter(guest => guest?.tableId === tableId)
      .map(guest => guest.id),
  ], validGuestIds);
  const released = new Set(releasedGuestIds);
  const remainingTables = (prev.tables ?? []).filter(item => item.id !== tableId);
  const tableIdByGuestId = buildGuestTableMap(remainingTables);
  const stillAssigned = new Set(tableIdByGuestId.keys());
  const lockedAssignments = Object.entries(prev.lockedAssignments ?? {}).reduce((acc, [guestId, locked]) => {
    if (locked === true && validGuestIds.has(guestId) && !released.has(guestId)) {
      acc[guestId] = true;
    }
    return acc;
  }, {});
  // Freeze default positions of remaining tables before removal.
  // Tables without a stored position use defaultTablePosition(index),
  // which depends on the array index. After removing a table the remaining
  // array indexes shift, which would cause those tables to jump. By
  // recording their current position we make them immune to index changes.
  const prevTables = prev.tables ?? [];
  const prevPositions = prev.tablePositions ?? {};
  const tablePositions = { ...prevPositions };
  prevTables.forEach((t, idx) => {
    if (t.id !== tableId && !prevPositions[t.id]) {
      tablePositions[t.id] = defaultTablePosition(idx);
    }
  });
  delete tablePositions[tableId];

  return {
    ...prev,
    guests: (prev.guests ?? []).map(guest => ({
      ...guest,
      tableId: tableIdByGuestId.get(guest.id) ?? (released.has(guest.id) ? null : (guest.tableId ?? null)),
    })),
    tables: remainingTables,
    unassignedGuestIds: uniqueIds(
      [...(prev.unassignedGuestIds ?? []), ...releasedGuestIds],
      validGuestIds
    ).filter(guestId => !stillAssigned.has(guestId)),
    tablePositions,
    canvasLayerOrder: removeCanvasLayerRef(
      normalizeCanvasLayerOrder(prev.canvasLayerOrder, remainingTables, prev.venueElements),
      makeCanvasLayerRef(CANVAS_LAYER_TABLE, tableId)
    ),
    lockedAssignments,
    guestGroups: normalizeGuestGroups(prev.guestGroups, validGuestIds, lockedAssignments),
    lastSaved: new Date().toISOString(),
  };
}
