import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_TABLE_CAPACITY, normalizeCategory } from './constants.js';
import {
  buildCompanionName,
  normalizeHeadcountWithDiagnostics,
  normalizeImportSourceType,
  normalizePartyRole,
  normalizePartyRows,
  PARTY_ROLE_COMPANION,
  PARTY_ROLE_PRIMARY,
} from './partyRows.js';
import {
  ensurePartyGuestGroups,
  normalizeLockedAssignmentsForGuests,
} from './guestGroups.js';
import { deriveGuestTableState, emptySeats, normalizeSeatArray } from './seatingHelpers.js';
import { normalizeCanvasLayerOrder } from './canvasLayerOrder.js';

export function normalizeImportedTableLabel(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const compact = raw.replace(/\s+/g, '');
  const upper = compact.toUpperCase();
  if (['-', '--', 'NA', 'N/A', '無', '無桌次', '未安排', '未分配'].includes(upper)) {
    return '';
  }

  const numericMatch =
    compact.match(/^(\d+)$/) ??
    compact.match(/^第?(\d+)桌$/) ??
    compact.match(/^桌(\d+)$/);

  if (numericMatch) return `${Number(numericMatch[1])}桌`;
  return raw;
}

function tableMatchKey(label) {
  return normalizeImportedTableLabel(label).replace(/\s+/g, '').toLowerCase();
}

function getRawTableLabel(guest) {
  return String(guest?.tableLabel ?? guest?.table ?? guest?.['桌次'] ?? '').trim();
}

// A blank cell or missing column means "not supplied": existing values are kept.
// Sheet and paste rows arrive with defaults already filled in, so they carry
// _source* markers that say what the source really contained.
function getIncomingHeadcount(guest) {
  const diagnostic = normalizeHeadcountWithDiagnostics(guest?.headcount ?? guest?.['人數']);
  const status = guest?._sourceHeadcountStatus ?? diagnostic.status;
  return {
    value: diagnostic.value,
    supplied: status === 'ok' || status === 'truncated',
  };
}

function getSuppliedFields(guest) {
  const category = guest?._sourceMissingCategory ? '' : String(guest?.category ?? '').trim();
  const diet = String(guest?.diet ?? '').trim();
  return {
    ...(category ? { category: normalizeCategory(category) } : {}),
    ...(diet ? { diet } : {}),
  };
}

function ensureImportTable(tables, label, result) {
  const normalizedLabel = normalizeImportedTableLabel(label);
  if (!normalizedLabel) return null;

  const key = tableMatchKey(normalizedLabel);
  const existing = tables.find(t => tableMatchKey(t.label) === key);
  if (existing) return existing;

  const table = {
    id: uuidv4(),
    label: normalizedLabel,
    type: 'round',
    rotation: 0,
    seats: DEFAULT_TABLE_CAPACITY,
    guestIds: emptySeats(DEFAULT_TABLE_CAPACITY),
  };
  tables.push(table);
  result.createdTables += 1;
  return table;
}

function removeGuestsFromTableSeats(tables, guestIds) {
  const ids = new Set(guestIds);
  tables.forEach(table => {
    table.guestIds = table.guestIds.map(id => (ids.has(id) ? null : id));
  });
}

function isAutoCompanionName(name, sourceName) {
  const prefix = `${sourceName} 同行`;
  return name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length));
}

function fillSeats(seats, guests) {
  let placed = 0;
  for (let index = 0; index < seats.length && placed < guests.length; index += 1) {
    if (seats[index] !== null) continue;
    seats[index] = guests[placed].id;
    placed += 1;
  }
  return placed;
}

// Seats every requested party at once, so that parties can trade places and a
// party that cannot move keeps its seats before anyone else is offered them.
function seatImportedParties(tables, requests, lockedAssignments, result) {
  const { tableIdByGuestId } = deriveGuestTableState([], tables);
  const moves = [];

  requests.forEach(({ partyId, sourceName, tableLabel, members }) => {
    const key = tableMatchKey(tableLabel);
    const requested = tables.find(t => tableMatchKey(t.label) === key);
    const isElsewhere = guest => !requested || tableIdByGuestId.get(guest.id) !== requested.id;
    const isPinned = members.some(guest => lockedAssignments[guest.id] === true)
      && members.some(guest => (
        (lockedAssignments[guest.id] === true || tableIdByGuestId.has(guest.id)) && isElsewhere(guest)
      ));

    if (isPinned) {
      result.assigned += members.filter(guest => !isElsewhere(guest)).length;
      result.lockedPartiesNotMoved.push({
        partyId,
        sourceName,
        tableLabel,
        names: members.filter(isElsewhere).map(guest => guest.name),
      });
      return;
    }

    const table = ensureImportTable(tables, tableLabel, result);
    const movers = members.filter(guest => tableIdByGuestId.get(guest.id) !== table.id);
    result.assigned += members.length - movers.length;
    if (movers.length === 0) return;

    moves.push({
      partyId,
      sourceName,
      tableLabel,
      table,
      movers,
      seated: movers.filter(guest => tableIdByGuestId.has(guest.id)),
    });
  });

  // Parties that already hold seats move together or not at all.
  let relocating = moves.filter(move => move.seated.length > 0);
  let layout;
  let blocked;
  do {
    const leaving = new Set(relocating.flatMap(move => move.movers.map(guest => guest.id)));
    layout = new Map(tables.map(table => [
      table.id,
      table.guestIds.map(id => (leaving.has(id) ? null : id)),
    ]));
    blocked = relocating.find(move => {
      const seats = layout.get(move.table.id);
      if (seats.filter(id => id === null).length < move.movers.length) return true;
      fillSeats(seats, move.movers);
      return false;
    });
    if (blocked) relocating = relocating.filter(move => move !== blocked);
  } while (blocked);

  moves.forEach(move => {
    if (relocating.includes(move)) {
      result.assigned += move.movers.length;
      return;
    }

    const placed = move.seated.length > 0 ? 0 : fillSeats(layout.get(move.table.id), move.movers);
    result.assigned += placed;
    const unassigned = move.movers.slice(placed).filter(guest => !tableIdByGuestId.has(guest.id));
    if (move.seated.length === 0 && unassigned.length === 0) return;

    result.unassignedDueToFullTables += unassigned.length;
    result.fullTablePartiesNotMoved.push({
      partyId: move.partyId,
      sourceName: move.sourceName,
      tableLabel: move.tableLabel,
      keptSeatNames: move.seated.map(guest => guest.name),
      unassignedNames: unassigned.map(guest => guest.name),
    });
  });

  tables.forEach(table => {
    table.guestIds = layout.get(table.id);
  });
}

export function applyGuestImport(prev, guestList, options = {}) {
  const result = {
    added: 0,
    updated: 0,
    skipped: 0,
    sourceDuplicateRows: 0,
    assigned: 0,
    createdTables: 0,
    unassignedDueToFullTables: 0,
    partyIds: [],
    duplicates: [],
    companionNameConflicts: [],
    removedCompanions: [],
    protectedCompanionsKept: [],
    lockedPartiesNotMoved: [],
    fullTablePartiesNotMoved: [],
  };
  const lockedAssignmentsBefore = prev.lockedAssignments ?? {};
  const importSourceType = normalizeImportSourceType(options.sourceType);
  const incomingByName = new Map();
  const duplicatesByName = new Map();
  (guestList ?? []).forEach(g => {
    const name = g.name?.trim();
    if (!name) return;
    if (incomingByName.has(name)) {
      result.skipped += 1;
      result.sourceDuplicateRows += 1;
      duplicatesByName.set(name, (duplicatesByName.get(name) ?? 0) + 1);
      return;
    }
    incomingByName.set(name, { ...g, name });
  });
  const incomingGuests = Array.from(incomingByName.values());
  result.duplicates = Array.from(duplicatesByName, ([name, extraRows]) => ({ name, extraRows }));

  const tables = (prev.tables ?? []).map(t => ({
    ...t,
    guestIds: normalizeSeatArray(t.guestIds, t.seats),
  }));
  let guests = (prev.guests ?? []).map(g => ({
    ...g,
    category: normalizeCategory(g.category),
    diet: g.diet ?? g.note ?? '',
    tableId: g.tableId ?? null,
    partyId: g.partyId ?? null,
    partyRole: normalizePartyRole(g.partyRole),
  }));
  let partyRows = normalizePartyRows(prev.partyRows);

  // With several guests of one name there is no telling whose diet a row holds.
  const nameCounts = new Map();
  guests.forEach(g => nameCounts.set(g.name, (nameCounts.get(g.name) ?? 0) + 1));

  const getPartyGuests = (partyId, partyGuestIds = []) => {
    const orderedIds = [
      ...partyGuestIds,
      ...guests.filter(g => g.partyId === partyId).map(g => g.id),
    ];
    const seen = new Set();
    return orderedIds
      .filter(id => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map(id => guests.find(g => g.id === id))
      .filter(Boolean);
  };

  const seatRequests = new Map();

  const patchGuest = (guestId, patch) => {
    guests = guests.map(g => (g.id === guestId ? { ...g, ...patch } : g));
  };

  const deleteGuestIds = (guestIds) => {
    const removeIds = new Set(guestIds);
    if (removeIds.size === 0) return;
    guests = guests.filter(g => !removeIds.has(g.id));
    removeGuestsFromTableSeats(tables, removeIds);
  };

  incomingGuests.forEach(incoming => {
    const sourceName = incoming.name;
    const suppliedFields = getSuppliedFields(incoming);
    // Companions already on the list each keep their own diet.
    const existingGuestFields = { ...suppliedFields };
    delete existingGuestFields.diet;
    const primaryFields = nameCounts.get(sourceName) > 1 ? existingGuestFields : suppliedFields;
    const defaultFields = {
      category: normalizeCategory(suppliedFields.category),
      diet: suppliedFields.diet ?? '',
    };
    const headcount = getIncomingHeadcount(incoming);
    const rawTableLabel = getRawTableLabel(incoming);
    const tableLabel = normalizeImportedTableLabel(rawTableLabel);

    const existingParty = partyRows.find(row => row.sourceName === sourceName);
    // A companion that happens to carry this name is not the source of this row.
    const existingPrimary = guests.find(g => g.name === sourceName && g.partyRole !== PARTY_ROLE_COMPANION);
    const namesake = existingParty || existingPrimary ? null : guests.find(g => g.name === sourceName);
    if (namesake) {
      result.companionNameConflicts.push({ name: sourceName });
      if (namesake.partyId) result.partyIds.push(namesake.partyId);
      return;
    }

    const partyId = existingParty?.id ?? existingPrimary?.partyId ?? uuidv4();
    const existingPartyGuests = getPartyGuests(partyId, existingParty?.guestIds);
    const isExistingSource = Boolean(existingParty || existingPrimary);
    result.partyIds.push(partyId);

    let primaryGuest = existingPartyGuests.find(g => g.partyRole === PARTY_ROLE_PRIMARY)
      ?? existingPartyGuests.find(g => g.name === sourceName)
      ?? existingPrimary;

    if (primaryGuest) {
      patchGuest(primaryGuest.id, {
        name: sourceName,
        ...primaryFields,
        source: 'import',
        sourceType: importSourceType,
        partyId,
        partyRole: PARTY_ROLE_PRIMARY,
      });
    } else {
      primaryGuest = {
        id: uuidv4(),
        name: sourceName,
        ...defaultFields,
        tableId: null,
        source: 'import',
        sourceType: importSourceType,
        partyId,
        partyRole: PARTY_ROLE_PRIMARY,
      };
      guests = [...guests, primaryGuest];
      result.added += 1;
    }

    const refreshedPartyGuests = getPartyGuests(partyId, existingParty?.guestIds);
    const companionGuests = refreshedPartyGuests
      .filter(g => g.id !== primaryGuest.id)
      .sort((a, b) => {
        const aIndex = existingParty?.guestIds?.indexOf(a.id) ?? -1;
        const bIndex = existingParty?.guestIds?.indexOf(b.id) ?? -1;
        return aIndex - bIndex;
      });

    const desiredCompanionCount = headcount.supplied || !isExistingSource
      ? headcount.value - 1
      : companionGuests.length;
    const isProtected = g => g.nameEdited === true || lockedAssignmentsBefore[g.id] === true;

    // Trim from the end of the party, stepping over renamed or locked companions.
    let surplus = companionGuests.length - desiredCompanionCount;
    const removedIds = new Set();
    for (let index = companionGuests.length - 1; index >= 0 && surplus > 0; index -= 1) {
      if (isProtected(companionGuests[index])) continue;
      removedIds.add(companionGuests[index].id);
      surplus -= 1;
    }
    companionGuests
      .filter(g => removedIds.has(g.id))
      .forEach(g => result.removedCompanions.push({ guestId: g.id, name: g.name, sourceName }));
    companionGuests
      .slice(Math.max(0, desiredCompanionCount))
      .filter(isProtected)
      .forEach(g => result.protectedCompanionsKept.push({
        guestId: g.id,
        name: g.name,
        sourceName,
        reason: g.nameEdited === true ? 'renamed' : 'locked',
      }));

    const keptCompanions = companionGuests.filter(g => !removedIds.has(g.id));
    deleteGuestIds(removedIds);

    for (let i = keptCompanions.length + 1; i <= desiredCompanionCount; i += 1) {
      const companion = {
        id: uuidv4(),
        name: buildCompanionName(sourceName, i),
        category: defaultFields.category,
        diet: '',
        tableId: null,
        source: 'import',
        sourceType: importSourceType,
        partyId,
        partyRole: PARTY_ROLE_COMPANION,
        nameEdited: false, // New companions start unlocked
      };
      guests = [...guests, companion];
      keptCompanions.push(companion);
      result.added += 1;
    }

    // Renamed companions, and locked ones still carrying their number, keep
    // their names; the others are numbered around them.
    const keepsName = g => g.nameEdited === true
      || (lockedAssignmentsBefore[g.id] === true && isAutoCompanionName(g.name, sourceName));
    const takenNames = new Set(keptCompanions.filter(keepsName).map(g => g.name));

    keptCompanions.forEach((companion, index) => {
      let name = null;
      if (!keepsName(companion)) {
        name = buildCompanionName(sourceName, index + 1);
        for (let i = 1; takenNames.has(name); i += 1) name = buildCompanionName(sourceName, i);
        takenNames.add(name);
      }
      // New companions start with an empty diet; existing companions keep their own.
      patchGuest(companion.id, {
        ...(name ? { name } : {}),
        ...existingGuestFields,
        source: 'import',
        sourceType: importSourceType,
        partyId,
        partyRole: PARTY_ROLE_COMPANION,
      });
    });

    const partyGuestIds = [primaryGuest.id, ...keptCompanions.map(g => g.id)];
    const partyRow = {
      id: partyId,
      sourceName,
      category: suppliedFields.category ?? existingParty?.category ?? normalizeCategory(primaryGuest.category),
      tableLabel: rawTableLabel ? tableLabel : existingParty?.tableLabel ?? '',
      headcount: partyGuestIds.length,
      guestIds: partyGuestIds,
      source: 'import',
      sourceType: importSourceType,
    };
    partyRows = [
      ...partyRows.filter(row => row.id !== partyId && row.sourceName !== sourceName),
      partyRow,
    ];

    if (isExistingSource) result.updated += 1;

    if (tableLabel) {
      seatRequests.set(partyId, { partyId, sourceName, tableLabel, memberIds: partyGuestIds });
    }
  });

  const guestById = new Map(guests.map(g => [g.id, g]));
  seatImportedParties(
    tables,
    Array.from(seatRequests.values(), ({ memberIds, ...request }) => ({
      ...request,
      members: memberIds.map(id => guestById.get(id)).filter(Boolean),
    })),
    lockedAssignmentsBefore,
    result
  );

  const derived = deriveGuestTableState(guests, tables);
  const validGuestIds = new Set(derived.guests.map(g => g.id));
  const lockedAssignments = normalizeLockedAssignmentsForGuests(prev.lockedAssignments, validGuestIds);
  const normalizedPartyRows = partyRows
    .map(row => ({
      ...row,
      guestIds: row.guestIds.filter(guestId => validGuestIds.has(guestId)),
    }))
    .filter(row => row.guestIds.length > 0)
    .map(row => ({
      ...row,
      headcount: row.guestIds.length,
    }));

  return {
    result,
    nextState: {
      ...prev,
      guests:             derived.guests,
      tables,
      canvasLayerOrder: normalizeCanvasLayerOrder(prev.canvasLayerOrder, tables, prev.venueElements),
      unassignedGuestIds: derived.unassignedGuestIds,
      partyRows:          normalizedPartyRows,
      guestGroups:        ensurePartyGuestGroups(prev.guestGroups, normalizedPartyRows, validGuestIds, lockedAssignments),
      lockedAssignments,
      lastSaved:          new Date().toISOString(),
    },
  };
}
