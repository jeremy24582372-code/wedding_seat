import { normalizeTableCapacity } from './constants.js';
import { isGuestLockedForExport } from './exportShared.js';

/**
 * What seating `guestIds` together at a table would take. Locked guests stay where
 * they are and guests already there need no seat; everyone else must fit.
 */
export function planBatchAssignment(state, guestIds, tableId) {
  const table = (state?.tables ?? []).find(item => item.id === tableId);
  if (!table) return null;

  const guestById = new Map((state.guests ?? []).map(guest => [guest.id, guest]));
  const seatedHere = new Set((table.guestIds ?? []).filter(Boolean));
  const movers = [];
  const alreadyThere = [];
  const locked = [];

  [...new Set(guestIds)].forEach(id => {
    const guest = guestById.get(id);
    if (!guest) return;
    if (seatedHere.has(id)) alreadyThere.push(guest);
    else if (isGuestLockedForExport(state, id)) locked.push(guest);
    else movers.push(guest);
  });

  const free = Math.max(0, normalizeTableCapacity(table.seats) - seatedHere.size);
  return {
    tableId,
    tableLabel: table.label,
    free,
    movers,
    alreadyThere,
    locked,
    fits: movers.length <= free,
    canApply: movers.length > 0 && movers.length <= free,
  };
}

/** The sentence shown before the move is applied. */
export function describeBatchPlan(plan) {
  if (!plan) return '';
  const parts = [];
  if (!plan.fits) {
    parts.push(`「${plan.tableLabel}」只剩 ${plan.free} 個空位，放不下要移動的 ${plan.movers.length} 位。請減少選取或換一桌，系統不會只安排一部分。`);
  } else if (plan.movers.length > 0) {
    parts.push(`「${plan.tableLabel}」剩 ${plan.free} 個空位，可安排全部 ${plan.movers.length} 位。`);
  } else {
    parts.push('沒有需要移動的賓客。');
  }
  if (plan.alreadyThere.length > 0) parts.push(`${plan.alreadyThere.length} 位已在該桌。`);
  if (plan.locked.length > 0) {
    parts.push(`${plan.locked.length} 位已鎖定，不會移動：${plan.locked.map(guest => guest.name).join('、')}。`);
  }
  return parts.join('');
}
