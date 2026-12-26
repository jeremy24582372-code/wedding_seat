import { normalizeTableCapacity } from './constants.js';

export function buildGuestByIdMap(guests) {
  const map = new Map();
  if (!Array.isArray(guests)) return map;
  for (let i = 0; i < guests.length; i += 1) {
    const guest = guests[i];
    if (guest && guest.id != null) {
      map.set(guest.id, guest);
    }
  }
  return map;
}

export function resolveGuestForSeat(guestId, guestById, guests) {
  if (!guestId) return null;
  if (guestById && typeof guestById.get === 'function') {
    return guestById.get(guestId) ?? null;
  }
  if (Array.isArray(guests)) {
    return guests.find(g => g.id === guestId) ?? null;
  }
  return null;
}

function isTableFull(table) {
  if (!table) return false;
  const capacity = normalizeTableCapacity(table.seats);
  const guestIds = table.guestIds ?? [];
  let filled = 0;
  for (let i = 0; i < guestIds.length; i += 1) {
    if (guestIds[i]) filled += 1;
  }
  return filled >= capacity;
}

export function areTableZonePropsEqual(prev, next) {
  if (prev.table !== next.table) return false;
  if (prev.tableLocked !== next.tableLocked) return false;
  if (prev.tableLockVersion !== next.tableLockVersion) return false;
  if (prev.seatInteractionDisabled !== next.seatInteractionDisabled) return false;
  if (prev.found !== next.found) return false;
  if (prev.foundGuestId !== next.foundGuestId) return false;

  // Only non-full tables visually respond to isDraggingGuest (drop-ready highlight).
  const prevDropReady = Boolean(prev.isDraggingGuest) && !isTableFull(prev.table);
  const nextDropReady = Boolean(next.isDraggingGuest) && !isTableFull(next.table);
  if (prevDropReady !== nextDropReady) return false;

  if (prev.onMoveOut !== next.onMoveOut) return false;
  if (prev.onRename !== next.onRename) return false;
  if (prev.onRemove !== next.onRemove) return false;
  if (prev.onEdit !== next.onEdit) return false;
  if (prev.onDelete !== next.onDelete) return false;
  if (prev.onUpdateTableSettings !== next.onUpdateTableSettings) return false;
  if (prev.onOpenSeatMenu !== next.onOpenSeatMenu) return false;

  const guestIds = next.table?.guestIds ?? [];
  for (let i = 0; i < guestIds.length; i += 1) {
    const guestId = guestIds[i];
    if (!guestId) continue;

    const prevGuest = resolveGuestForSeat(guestId, prev.guestById, prev.guests);
    const nextGuest = resolveGuestForSeat(guestId, next.guestById, next.guests);
    if (prevGuest !== nextGuest) return false;

    const prevLocked = Boolean(prev.lockedAssignments?.[guestId]);
    const nextLocked = Boolean(next.lockedAssignments?.[guestId]);
    if (prevLocked !== nextLocked) return false;
  }

  return true;
}
