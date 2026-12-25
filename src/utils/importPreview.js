import { applyGuestImport } from './importGuests.js';
import { PARTY_ROLE_COMPANION } from './partyRows.js';

const UNASSIGNED_LABEL = '未分配';
const COMPARED_FIELDS = [
  { key: 'name', label: '姓名' },
  { key: 'category', label: '關係分類' },
  { key: 'diet', label: '飲食' },
];
const HEADCOUNT_ISSUE_TEXT = {
  invalid: '不是有效數字',
  'below-min': '小於 1',
  'non-integer': '不是整數',
  truncated: '超過每桌上限',
};

function mapGuestTables(state) {
  const labels = new Map();
  (state.tables ?? []).forEach(table => {
    (table.guestIds ?? []).forEach(id => {
      if (id) labels.set(id, { tableId: table.id, label: table.label });
    });
  });
  return labels;
}

function fieldText(guest, key) {
  const value = key === 'diet' ? guest.diet ?? guest.note : guest[key];
  return String(value ?? '').trim();
}

function findAmbiguousNames(state, incoming) {
  const counts = new Map();
  (state.guests ?? []).forEach(guest => {
    counts.set(guest.name, (counts.get(guest.name) ?? 0) + 1);
  });
  const names = new Set((incoming ?? []).map(guest => guest.name?.trim()).filter(Boolean));
  return [...names].filter(name => counts.get(name) > 1).map(name => `${name}（${counts.get(name)} 位）`);
}

function buildWarnings(state, incoming, result) {
  const warnings = [];
  const add = (id, label, items) => {
    if (items.length > 0) warnings.push({ id, label, items });
  };

  add('duplicates', '來源有同名列，只採用第一列',
    result.duplicates.map(item => `${item.name}（多 ${item.extraRows} 列）`));
  add('ambiguousNames', '現有名單有多位同名，只會更新其中一位（飲食維持原樣）', findAmbiguousNames(state, incoming));
  add('companionNameConflicts', '與現有同行者同名，這一列不會匯入',
    result.companionNameConflicts.map(item => item.name));
  add('protectedCompanionsKept', '已改名或鎖定的同行者會保留',
    result.protectedCompanionsKept.map(item => item.name));
  add('lockedPartiesNotMoved', '有鎖定賓客，整組不換桌',
    result.lockedPartiesNotMoved.map(item => `${item.sourceName}（指定 ${item.tableLabel}）`));
  add('fullTablePartiesNotMoved', '指定桌次座位不足，無法完整安排',
    result.fullTablePartiesNotMoved.map(item => (
      item.unassignedNames.length > 0
        ? `${item.sourceName}（指定 ${item.tableLabel}，${item.unassignedNames.length} 位留在未分配）`
        : `${item.sourceName}（指定 ${item.tableLabel}，維持原座位）`
    )));
  add('headcount', '人數欄需確認，新賓客以安全值處理',
    (incoming ?? [])
      .filter(guest => HEADCOUNT_ISSUE_TEXT[guest._sourceHeadcountStatus])
      .map(guest => `${guest.name}（${guest._sourceHeadcountRaw} ${HEADCOUNT_ISSUE_TEXT[guest._sourceHeadcountStatus]}）`));

  return warnings;
}

/**
 * What importing `incoming` into `state` would do. It runs the import itself and
 * compares the two states, so the preview cannot disagree with the result.
 * Nothing is written: `applyGuestImport` does not touch its input.
 */
export function buildImportPreview(state, incoming, options = {}) {
  const { nextState, result } = applyGuestImport(state, incoming, {
    sourceType: options.sourceType ?? 'google-sheets',
  });

  const before = new Map((state.guests ?? []).map(guest => [guest.id, guest]));
  const beforeTables = mapGuestTables(state);
  const afterTables = mapGuestTables(nextState);
  const added = [];
  const updated = [];
  const moved = [];

  nextState.guests.forEach(guest => {
    const previous = before.get(guest.id);
    const to = afterTables.get(guest.id);
    if (!previous) {
      added.push({
        id: guest.id,
        name: guest.name,
        tableLabel: to?.label ?? UNASSIGNED_LABEL,
        diet: fieldText(guest, 'diet'),
      });
      return;
    }

    const changes = COMPARED_FIELDS
      .filter(field => fieldText(previous, field.key) !== fieldText(guest, field.key))
      .map(field => ({
        field: field.label,
        from: fieldText(previous, field.key),
        to: fieldText(guest, field.key),
      }));
    if (changes.length > 0) updated.push({ id: guest.id, name: guest.name, changes });

    const from = beforeTables.get(guest.id);
    if (from?.tableId !== to?.tableId) {
      moved.push({
        id: guest.id,
        name: guest.name,
        from: from?.label ?? UNASSIGNED_LABEL,
        to: to?.label ?? UNASSIGNED_LABEL,
      });
    }
  });

  const remaining = new Set(nextState.guests.map(guest => guest.id));
  const removed = (state.guests ?? [])
    .filter(guest => !remaining.has(guest.id))
    .map(guest => ({
      id: guest.id,
      name: guest.name,
      tableLabel: beforeTables.get(guest.id)?.label ?? UNASSIGNED_LABEL,
    }));

  const previousTableIds = new Set((state.tables ?? []).map(table => table.id));
  const createdTables = nextState.tables
    .filter(table => !previousTableIds.has(table.id))
    .map(table => table.label);

  // Rows with a diet that also create new companions: only the primary guest takes that diet.
  const suppliedDietByName = new Map();
  (incoming ?? []).forEach(row => {
    const name = row?.name?.trim();
    if (!name || suppliedDietByName.has(name)) return;
    suppliedDietByName.set(name, String(row?.diet ?? '').trim());
  });
  const primaryOnly = new Map();
  nextState.guests.forEach(guest => {
    if (before.has(guest.id) || guest.partyRole !== PARTY_ROLE_COMPANION) return;
    const partyRow = nextState.partyRows.find(row => row.id === guest.partyId);
    const sourceName = partyRow?.sourceName ?? '';
    const diet = suppliedDietByName.get(sourceName) ?? '';
    if (!diet) return;
    const primary = nextState.guests.find(
      item => item.partyId === guest.partyId && item.partyRole !== PARTY_ROLE_COMPANION
    );
    if (!primary || fieldText(primary, 'diet') !== diet) return;
    const entry = primaryOnly.get(guest.partyId) ?? {
      partyId: guest.partyId,
      sourceName,
      diet,
      count: 0,
    };
    entry.count += 1;
    primaryOnly.set(guest.partyId, entry);
  });

  return {
    added,
    updated,
    removed,
    moved,
    createdTables,
    dietPrimaryOnly: Array.from(primaryOnly.values()),
    warnings: buildWarnings(state, incoming, result),
    result,
    nextState,
  };
}
