import { normalizeTableCapacity } from './constants.js';
import { buildGuestGroupStatsList } from './guestGroups.js';

export const CONFLICT_SEVERITY = {
  error: 'error',
  warning: 'warning',
  notice: 'notice',
};

export function analyzeSeatingConflicts(state = {}) {
  const guests = Array.isArray(state.guests) ? state.guests : [];
  const tables = Array.isArray(state.tables) ? state.tables : [];
  const guestById = new Map(guests.map(guest => [guest.id, guest]));
  const tableById = new Map(tables.map(table => [table.id, table]));
  const assignments = buildAssignmentIndex(tables);
  const issues = [];

  addUnassignedGuestIssue(issues, guests, assignments, state.unassignedGuestIds);
  addDuplicateAssignmentIssues(issues, assignments, guestById);
  addTableCapacityIssues(issues, tables);
  addEmptyTableIssue(issues, tables);
  addHeadTableIssue(issues, tables);
  addGroupRuleIssues(issues, state, guestById);
  addLockedAssignmentIssues(issues, state.lockedAssignments, guestById, assignments);
  addDietNoticeIssue(issues, guests);

  const summary = issues.reduce((acc, issue) => {
    acc.total += 1;
    acc[issue.severity] = (acc[issue.severity] ?? 0) + 1;
    return acc;
  }, { total: 0, error: 0, warning: 0, notice: 0 });

  return {
    issues,
    summary,
    hasBlockingIssues: summary.error > 0 || summary.warning > 0,
    tableCount: tableById.size,
    guestCount: guestById.size,
  };
}

function buildAssignmentIndex(tables) {
  const byGuestId = new Map();

  for (const table of tables) {
    const seats = Array.isArray(table.guestIds) ? table.guestIds : [];
    seats.forEach((guestId, seatIndex) => {
      if (!guestId) return;
      const assignments = byGuestId.get(guestId) ?? [];
      assignments.push({ tableId: table.id, tableLabel: table.label, seatIndex });
      byGuestId.set(guestId, assignments);
    });
  }

  return byGuestId;
}

function addIssue(issues, issue) {
  issues.push({
    severity: CONFLICT_SEVERITY.notice,
    guestIds: [],
    tableIds: [],
    ...issue,
  });
}

function addUnassignedGuestIssue(issues, guests, assignments, unassignedGuestIds = []) {
  const explicitUnassigned = new Set(Array.isArray(unassignedGuestIds) ? unassignedGuestIds : []);
  const unassigned = guests.filter(guest => explicitUnassigned.has(guest.id) || !assignments.has(guest.id));
  if (unassigned.length === 0) return;

  addIssue(issues, {
    id: 'unassigned-guests',
    type: 'unassigned-guests',
    severity: CONFLICT_SEVERITY.warning,
    title: '仍有賓客未安排座位',
    detail: `${unassigned.length} 位賓客仍在未分配狀態。`,
    guestIds: unassigned.map(guest => guest.id),
  });
}

function addDuplicateAssignmentIssues(issues, assignments, guestById) {
  const duplicated = [...assignments.entries()]
    .filter(([, guestAssignments]) => guestAssignments.length > 1)
    .map(([guestId, guestAssignments]) => ({ guestId, guestAssignments }));

  if (duplicated.length === 0) return;

  addIssue(issues, {
    id: 'duplicate-assignments',
    type: 'duplicate-assignments',
    severity: CONFLICT_SEVERITY.error,
    title: '同一位賓客被重複安排',
    detail: duplicated.map(item => `${guestById.get(item.guestId)?.name ?? item.guestId} 出現在 ${item.guestAssignments.length} 個座位`).join('；'),
    guestIds: duplicated.map(item => item.guestId),
    tableIds: [...new Set(duplicated.flatMap(item => item.guestAssignments.map(assignment => assignment.tableId)))],
  });
}

function addTableCapacityIssues(issues, tables) {
  const overCapacityTables = tables.filter(table => {
    const seats = Array.isArray(table.guestIds) ? table.guestIds : [];
    const occupied = seats.filter(Boolean).length;
    const capacity = normalizeTableCapacity(table.seats);
    return occupied > capacity;
  });

  for (const table of overCapacityTables) {
    const occupied = (table.guestIds ?? []).filter(Boolean).length;
    const capacity = normalizeTableCapacity(table.seats);
    addIssue(issues, {
      id: `table-over-capacity:${table.id}`,
      type: 'table-over-capacity',
      severity: CONFLICT_SEVERITY.error,
      title: `${table.label} 超過容量`,
      detail: `${table.label} 目前 ${occupied} 位，最多 ${capacity} 位。`,
      tableIds: [table.id],
    });
  }
}

function addEmptyTableIssue(issues, tables) {
  const emptyTables = tables.filter(table => (table.guestIds ?? []).filter(Boolean).length === 0);
  if (emptyTables.length === 0) return;

  addIssue(issues, {
    id: 'empty-tables',
    type: 'empty-tables',
    severity: CONFLICT_SEVERITY.notice,
    title: '仍有空桌',
    detail: `${emptyTables.length} 桌尚未安排任何賓客。`,
    tableIds: emptyTables.map(table => table.id),
  });
}

function addHeadTableIssue(issues, tables) {
  const headTable = tables.find(table => /主桌|^1桌$|^Table 1$/i.test(String(table.label ?? '').trim()));
  if (!headTable) return;
  const occupied = (headTable.guestIds ?? []).filter(Boolean).length;
  if (occupied > 0) return;

  addIssue(issues, {
    id: `head-table-empty:${headTable.id}`,
    type: 'head-table-empty',
    severity: CONFLICT_SEVERITY.warning,
    title: '主桌尚未安排賓客',
    detail: `${headTable.label} 目前沒有任何賓客。`,
    tableIds: [headTable.id],
  });
}

function addGroupRuleIssues(issues, state, guestById) {
  const groups = Array.isArray(state.guestGroups) ? state.guestGroups : [];
  const groupById = new Map(groups.map(group => [group.id, group]));

  for (const stats of buildGuestGroupStatsList(state)) {
    const group = groupById.get(stats.groupId);
    if (!group) continue;
    const validGuestIds = (group.guestIds ?? []).filter(guestId => guestById.has(guestId));
    if (validGuestIds.length === 0) continue;

    if (stats.violatesAvoidSameTable) {
      const avoidCollisions = Array.isArray(stats.avoidSameTableCollisions)
        ? stats.avoidSameTableCollisions
        : [];
      const avoidedGuestNames = avoidCollisions
        .map(item => guestById.get(item.guestId)?.name)
        .filter(Boolean);
      const collisionGuestIds = avoidCollisions
        .map(item => item.guestId)
        .filter(guestId => guestById.has(guestId));

      addIssue(issues, {
        id: `group-avoid-same-table:${group.id}`,
        type: 'avoid-same-table-group',
        severity: CONFLICT_SEVERITY.warning,
        title: `群組「${group.name}」與避免同桌賓客同桌`,
        detail: avoidedGuestNames.length > 0
          ? `已與 ${avoidedGuestNames.join('、')} 安排在同桌。`
          : '此群組已與避免同桌賓客安排在同桌。',
        guestIds: [...new Set([...validGuestIds, ...collisionGuestIds])],
        tableIds: Array.isArray(stats.avoidSameTableTableIds) ? stats.avoidSameTableTableIds : [],
      });
    }

    const violatesSameTable = validGuestIds.length > 1
      && (group.preference === 'same-table' || group.allowSplit === false)
      && stats.isSplit;
    const violatesMinSplit = validGuestIds.length > 1 && stats.violatesMinSplit;

    if (violatesSameTable || violatesMinSplit) {
      addIssue(issues, {
        id: `group-rule:${group.id}`,
        type: violatesSameTable ? 'same-table-group' : 'group-rule',
        severity: CONFLICT_SEVERITY.warning,
        title: `群組「${group.name}」違反排座規則`,
        detail: violatesSameTable
          ? '此群組設定為同桌或不可拆桌，但成員已分散到不同桌。'
          : `此群組拆桌後有桌次低於每桌至少 ${group.minPerSplitTable ?? 1} 位的設定。`,
        guestIds: validGuestIds,
        tableIds: stats.assignedTableIds,
      });
    }

    if (stats.assigned > 0 && stats.unassigned > 0) {
      addIssue(issues, {
        id: `group-partial:${group.id}`,
        type: 'group-partial',
        severity: CONFLICT_SEVERITY.warning,
        title: `群組「${group.name}」尚未完整安排`,
        detail: `已安排 ${stats.assigned} 位，仍有 ${stats.unassigned} 位未分配。`,
        guestIds: validGuestIds,
        tableIds: stats.assignedTableIds,
      });
    }
  }
}

function addLockedAssignmentIssues(issues, lockedAssignments = {}, guestById, assignments) {
  const lockedGuestIds = Object.entries(lockedAssignments ?? {})
    .filter(([, locked]) => Boolean(locked))
    .map(([guestId]) => guestId)
    .filter(guestId => guestById.has(guestId));
  const unseatedLockedGuests = lockedGuestIds.filter(guestId => !assignments.has(guestId));
  if (unseatedLockedGuests.length === 0) return;

  addIssue(issues, {
    id: 'locked-unseated-guests',
    type: 'locked-unseated-guests',
    severity: CONFLICT_SEVERITY.warning,
    title: '鎖定賓客未安排座位',
    detail: `${unseatedLockedGuests.length} 位已鎖定賓客目前未入座。`,
    guestIds: unseatedLockedGuests,
  });
}

function addDietNoticeIssue(issues, guests) {
  const dietGuests = guests.filter(guest => {
    const diet = String(guest.diet ?? '').trim();
    return diet && diet !== '葷食';
  });
  if (dietGuests.length === 0) return;

  addIssue(issues, {
    id: 'diet-notes',
    type: 'diet-notes',
    severity: CONFLICT_SEVERITY.notice,
    title: '特殊餐食需交付場地',
    detail: `${dietGuests.length} 位賓客有特殊餐食或備註。`,
    guestIds: dietGuests.map(guest => guest.id),
  });
}