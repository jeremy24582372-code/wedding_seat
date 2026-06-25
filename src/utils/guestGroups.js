import { v4 as uuidv4 } from 'uuid';

export const GROUP_PREFERENCES = [
  { id: 'same-table', label: '同桌優先' },
  { id: 'nearby', label: '鄰近即可' },
  { id: 'separate', label: '分開安排' },
];

const GROUP_PREFERENCE_IDS = new Set(GROUP_PREFERENCES.map(item => item.id));
const DEFAULT_GROUP_PREFERENCE = 'same-table';

export function normalizeGroupPriority(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 50;
  return Math.min(100, Math.max(0, Math.floor(parsed)));
}

function normalizeMinSplit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(16, Math.max(1, Math.floor(parsed)));
}

function uniqueValidGuestIds(guestIds, validGuestIds) {
  const valid = validGuestIds ? new Set(validGuestIds) : null;
  const seen = new Set();
  return (guestIds ?? [])
    .map(id => String(id ?? '').trim())
    .filter(id => {
      if (!id || seen.has(id)) return false;
      if (valid && !valid.has(id)) return false;
      seen.add(id);
      return true;
    });
}

function normalizeAvoidSameTableGuestIds(guestIds, validGuestIds, memberGuestIds = []) {
  const memberIds = new Set(memberGuestIds);
  return uniqueValidGuestIds(guestIds, validGuestIds)
    .filter(guestId => !memberIds.has(guestId));
}

export function normalizeGroupPreference(value) {
  return GROUP_PREFERENCE_IDS.has(value) ? value : DEFAULT_GROUP_PREFERENCE;
}

export function getGroupPreferenceLabel(value) {
  return GROUP_PREFERENCES.find(item => item.id === value)?.label ?? '同桌優先';
}

export function compareGuestGroupsByPriority(left = {}, right = {}) {
  const priorityDiff = normalizeGroupPriority(right?.priority) - normalizeGroupPriority(left?.priority);
  if (priorityDiff !== 0) return priorityDiff;

  const nameDiff = String(left?.name ?? '').localeCompare(String(right?.name ?? ''), 'zh-Hant');
  if (nameDiff !== 0) return nameDiff;

  return String(left?.id ?? '').localeCompare(String(right?.id ?? ''), 'zh-Hant');
}

export function findGuestGroupConflicts(groups = [], guests = []) {
  const guestNameById = new Map((guests ?? []).map(guest => [guest.id, guest.name]));
  const memberships = new Map();

  (groups ?? []).forEach(group => {
    (group.guestIds ?? []).forEach(guestId => {
      const id = String(guestId ?? '').trim();
      if (!id) return;
      const current = memberships.get(id) ?? [];
      current.push({
        groupId: group.id,
        groupName: group.name,
        preference: normalizeGroupPreference(group.preference),
      });
      memberships.set(id, current);
    });
  });

  return Array.from(memberships.entries())
    .filter(([, groupRefs]) => groupRefs.length > 1)
    .map(([guestId, groupRefs]) => ({
      guestId,
      guestName: guestNameById.get(guestId) ?? '未知賓客',
      groupIds: groupRefs.map(group => group.groupId),
      groupNames: groupRefs.map(group => group.groupName),
      preferences: groupRefs.map(group => group.preference),
    }));
}

export function syncGuestGroupLocks(groups, lockedAssignments = {}) {
  return (groups ?? []).map(group => ({
    ...group,
    locked: group.guestIds.length > 0 && group.guestIds.every(id => lockedAssignments[id] === true),
  }));
}

export function appendGuestsToGroup(groups, groupId, guestIds, validGuestIds = null, lockedAssignments = {}) {
  const idsToAdd = uniqueValidGuestIds(guestIds, validGuestIds);
  const targetGroupId = String(groupId ?? '').trim();
  if (!targetGroupId || idsToAdd.length === 0) {
    return normalizeGuestGroups(groups, validGuestIds, lockedAssignments);
  }

  return normalizeGuestGroups(
    (groups ?? []).map(group => {
      if (String(group?.id ?? '').trim() !== targetGroupId) return group;
      return {
        ...group,
        guestIds: [...(group.guestIds ?? []), ...idsToAdd],
      };
    }),
    validGuestIds,
    lockedAssignments
  );
}

export function appendGuestToGroup(groups, groupId, guestId, validGuestIds = null, lockedAssignments = {}) {
  return appendGuestsToGroup(groups, groupId, [guestId], validGuestIds, lockedAssignments);
}

export function normalizeGuestGroups(value = [], validGuestIds = null, lockedAssignments = {}) {
  if (!Array.isArray(value)) return [];

  const groups = value
    .map(group => {
      const guestIds = uniqueValidGuestIds(group?.guestIds, validGuestIds);
      if (guestIds.length === 0) return null;

      const sourcePartyId = String(group?.sourcePartyId ?? '').trim() || null;
      const name = String(group?.name ?? '').trim() || '未命名群組';
      const notes = String(group?.notes ?? '').trim().slice(0, 200);

      return {
        id: String(group?.id ?? '').trim() || uuidv4(),
        name: name.slice(0, 100),
        guestIds,
        sourcePartyId,
        preference: normalizeGroupPreference(group?.preference),
        priority: normalizeGroupPriority(group?.priority),
        allowSplit: group?.allowSplit !== false,
        minPerSplitTable: normalizeMinSplit(group?.minPerSplitTable),
        avoidSameTableGuestIds: normalizeAvoidSameTableGuestIds(
          group?.avoidSameTableGuestIds,
          validGuestIds,
          guestIds
        ),
        locked: group?.locked === true,
        notes,
      };
    })
    .filter(Boolean);

  return syncGuestGroupLocks(groups, lockedAssignments);
}

export function normalizeLockedAssignmentsForGuests(value = {}, validGuestIds = null) {
  const valid = validGuestIds ? new Set(validGuestIds) : null;
  return Object.entries(value ?? {}).reduce((acc, [guestId, locked]) => {
    const id = String(guestId ?? '').trim();
    if (!id || locked !== true) return acc;
    if (valid && !valid.has(id)) return acc;
    acc[id] = true;
    return acc;
  }, {});
}

export function ensurePartyGuestGroups(existingGroups, partyRows, validGuestIds, lockedAssignments = {}) {
  const valid = new Set(validGuestIds ?? []);
  const normalizedExisting = normalizeGuestGroups(existingGroups, valid, lockedAssignments);
  const autoPartyIds = new Set(
    (partyRows ?? [])
      .filter(row => (row.guestIds ?? []).filter(id => valid.has(id)).length > 1)
      .map(row => row.id)
  );

  const manualGroups = normalizedExisting.filter(group =>
    !group.sourcePartyId || !autoPartyIds.has(group.sourcePartyId)
  );
  const existingByPartyId = new Map(
    normalizedExisting
      .filter(group => group.sourcePartyId)
      .map(group => [group.sourcePartyId, group])
  );

  const partyGroups = (partyRows ?? [])
    .map(row => {
      const guestIds = uniqueValidGuestIds(row.guestIds, valid);
      if (guestIds.length <= 1) return null;

      const existing = existingByPartyId.get(row.id);
      const existingGuestIds = uniqueValidGuestIds(existing?.guestIds, valid);
      const mergedGuestIds = [
        ...guestIds,
        ...existingGuestIds.filter(id => !guestIds.includes(id)),
      ];

      return {
        id: existing?.id ?? uuidv4(),
        name: existing?.name ?? `${row.sourceName} 同行`,
        guestIds: mergedGuestIds,
        sourcePartyId: row.id,
        preference: existing?.preference ?? DEFAULT_GROUP_PREFERENCE,
        priority: existing?.priority,
        allowSplit: existing?.allowSplit,
        minPerSplitTable: existing?.minPerSplitTable,
        avoidSameTableGuestIds: existing?.avoidSameTableGuestIds,
        locked: existing?.locked === true,
        notes: existing?.notes ?? '',
      };
    })
    .filter(Boolean);

  return normalizeGuestGroups([...manualGroups, ...partyGroups], valid, lockedAssignments);
}

export function buildGuestGroupStats(group, state = {}) {
  const guests = Array.isArray(state.guests) ? state.guests : [];
  const guestById = new Map(guests.map(guest => [guest.id, guest]));
  const tableIdByGuestId = new Map(guests.map(guest => [guest.id, guest.tableId ?? null]));
  const memberIds = (group?.guestIds ?? []).filter(guestId => guestById.has(guestId));
  const memberIdSet = new Set(memberIds);
  const assignedMembers = memberIds
    .map(guestId => guestById.get(guestId))
    .filter(guest => guest?.tableId);
  const assignedTableIds = Array.from(new Set(assignedMembers.map(guest => guest.tableId)));
  const assignedTableIdSet = new Set(assignedTableIds);
  const avoidSameTableGuestIds = uniqueValidGuestIds(group?.avoidSameTableGuestIds, guestById.keys())
    .filter(guestId => !memberIdSet.has(guestId));
  const avoidSameTableCollisions = avoidSameTableGuestIds
    .map(guestId => ({
      guestId,
      tableId: tableIdByGuestId.get(guestId) ?? null,
    }))
    .filter(item => item.tableId && assignedTableIdSet.has(item.tableId));
  const avoidSameTableTableIds = Array.from(new Set(
    avoidSameTableCollisions.map(item => item.tableId)
  ));
  const isSplit = assignedTableIds.length > 1;
  const allowSplit = group?.allowSplit !== false;
  const mustSameTable = normalizeGroupPreference(group?.preference) === 'same-table' || allowSplit === false;
  const minPerSplitTable = normalizeMinSplit(group?.minPerSplitTable);
  const countsByTable = assignedMembers.reduce((acc, guest) => {
    acc[guest.tableId] = (acc[guest.tableId] ?? 0) + 1;
    return acc;
  }, {});
  const violatesMinSplit = isSplit && allowSplit && Object.values(countsByTable).some(count => count < minPerSplitTable);
  const violatesAvoidSameTable = avoidSameTableCollisions.length > 0;
  const violatesRule = (mustSameTable && isSplit) || violatesMinSplit || violatesAvoidSameTable;

  return {
    groupId: group?.id ?? null,
    total: memberIds.length,
    assigned: assignedMembers.length,
    unassigned: Math.max(0, memberIds.length - assignedMembers.length),
    tableCount: assignedTableIds.length,
    assignedTableIds,
    isSplit,
    violatesRule,
    violatesMinSplit,
    violatesAvoidSameTable,
    avoidSameTableGuestIds,
    avoidSameTableCollisions,
    avoidSameTableTableIds,
    status: violatesRule ? 'violation' : isSplit ? 'split' : assignedMembers.length === memberIds.length ? 'complete' : 'partial',
  };
}

export function buildGuestGroupStatsList(state = {}) {
  return (state.guestGroups ?? []).map(group => buildGuestGroupStats(group, state));
}