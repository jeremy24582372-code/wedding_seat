import assert from 'node:assert/strict';
import { act, createElement, StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyGuestImport } from '../src/utils/importGuests.js';
import { parsePastedGuestRows } from '../src/utils/pastedGuestRows.js';
import { normalizeSheetGuestRows } from '../src/utils/googleSheetsRows.js';
import { normalizeSeatingState } from '../src/utils/seatingIntegrity.js';
import { createUndoSnapshot, useUndoRedo } from '../src/hooks/useUndoRedo.js';
import * as importFlow from '../src/hooks/useGuestImportFlow.js';

const cases = [];
const test = (name, run) => cases.push({ name, run });

// ── helpers ─────────────────────────────────────────────────────

const makeTable = (id, label, seats, guestIds = []) => ({
  id,
  label,
  type: 'round',
  rotation: 0,
  seats,
  guestIds: Array.from({ length: seats }, (_, index) => guestIds[index] ?? null),
});

const makeGuest = (id, patch = {}) => ({
  id,
  name: id,
  category: '新郎親友',
  diet: '',
  source: 'import',
  tableId: null,
  partyId: null,
  partyRole: 'primary',
  ...patch,
});

function makeState({ guests = [], tables = [], partyRows = [], lockedAssignments = {} } = {}) {
  const tableIdByGuestId = new Map(
    tables.flatMap(table => table.guestIds.filter(Boolean).map(id => [id, table.id]))
  );
  const seated = guests.map(guest => ({ ...guest, tableId: tableIdByGuestId.get(guest.id) ?? null }));
  return {
    guests: seated,
    tables,
    unassignedGuestIds: seated.filter(guest => !guest.tableId).map(guest => guest.id),
    tablePositions: {},
    partyRows,
    guestGroups: [],
    lockedAssignments,
    seatingRules: {},
    venueElements: [],
    canvasLayerOrder: [],
    lastSaved: null,
  };
}

const emptyState = (...tables) => makeState({ tables });

const importRows = (state, rows) => applyGuestImport(state, normalizeSheetGuestRows(rows)).nextState;
const reimport = (state, rows) => applyGuestImport(state, normalizeSheetGuestRows(rows));
const pasteRows = text => parsePastedGuestRows(text).rows;

const byName = (state, name) => state.guests.find(guest => guest.name === name);
const tableByLabel = (state, label) => state.tables.find(table => table.label === label);
const seatOf = (state, guestId) => {
  for (const table of state.tables) {
    const index = table.guestIds.indexOf(guestId);
    if (index !== -1) return `${table.label}#${index}`;
  }
  return null;
};
const seatOfName = (state, name) => seatOf(state, byName(state, name)?.id);
const partyGuests = (state, sourceName) => {
  const row = state.partyRows.find(item => item.sourceName === sourceName);
  return row.guestIds.map(id => state.guests.find(guest => guest.id === id));
};
const lock = (state, ...names) => ({
  ...state,
  lockedAssignments: {
    ...state.lockedAssignments,
    ...Object.fromEntries(names.map(name => [byName(state, name).id, true])),
  },
});
const rename = (state, from, to) => ({
  ...state,
  guests: state.guests.map(guest => (guest.name === from ? { ...guest, name: to, nameEdited: true } : guest)),
});

function assertSeatingInvariants(state, context = '') {
  const occupied = new Map();
  state.tables.forEach(table => {
    assert.equal(table.guestIds.length, table.seats, `${context}${table.label} seat array must equal table.seats`);
    table.guestIds.filter(Boolean).forEach(id => {
      assert.equal(occupied.has(id), false, `${context}guest ${id} is seated twice`);
      occupied.set(id, table.id);
    });
  });
  const guestIds = new Set(state.guests.map(guest => guest.id));
  assert.equal(guestIds.size, state.guests.length, `${context}guest ids must be unique`);
  occupied.forEach((_, id) => assert.equal(guestIds.has(id), true, `${context}seat holds unknown guest ${id}`));
  state.guests.forEach(guest => {
    assert.equal(guest.tableId ?? null, occupied.get(guest.id) ?? null, `${context}tableId mismatch for ${guest.name}`);
  });
  assert.deepEqual(
    [...state.unassignedGuestIds].sort(),
    state.guests.filter(guest => !occupied.has(guest.id)).map(guest => guest.id).sort(),
    `${context}unassigned list must match unseated guests`
  );
}

function filledState(capacity) {
  const ids = Array.from({ length: capacity }, (_, index) => `g${index + 1}`);
  return makeState({
    guests: ids.map(id => makeGuest(id)),
    tables: [makeTable('t1', '1桌', capacity, ids)],
  });
}

// ── 1. table capacity survives import ───────────────────────────

for (const capacity of [8, 12, 16]) {
  test(`${capacity}-seat full table keeps every seat through an unrelated import and reload`, () => {
    const before = filledState(capacity);
    const { nextState } = reimport(before, [{ name: '新來的', category: '同事' }]);

    assert.deepEqual(nextState.tables[0].guestIds, before.tables[0].guestIds);
    assertSeatingInvariants(nextState);
    const reloaded = normalizeSeatingState(JSON.parse(JSON.stringify(nextState)));
    assert.deepEqual(reloaded.tables[0].guestIds, before.tables[0].guestIds);
  });

  test(`${capacity}-seat table never accepts more guests than it holds`, () => {
    const { nextState, result } = reimport(emptyState(makeTable('t1', '1桌', capacity)), [
      { name: '大家庭', category: '同事', tableLabel: '1桌', headcount: 16 },
      { name: '再一位', category: '同事', tableLabel: '1桌', headcount: 1 },
    ]);

    assert.equal(nextState.tables[0].guestIds.length, capacity);
    assert.equal(nextState.tables[0].guestIds.filter(Boolean).length, capacity);
    assert.equal(result.assigned, capacity);
    assert.equal(result.unassignedDueToFullTables, 17 - capacity);
    assertSeatingInvariants(nextState);
    const reloaded = normalizeSeatingState(JSON.parse(JSON.stringify(nextState)));
    assert.equal(reloaded.unassignedGuestIds.length, 17 - capacity);
  });
}

// ── 2. values the source did not supply are kept ────────────────

function preservedFieldState() {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10)), [
    { name: '王小明', category: '新郎親友', diet: '素食', tableLabel: '1桌', headcount: 2 },
  ]);
  state = {
    ...state,
    guests: state.guests.map(guest => (
      guest.partyRole === 'companion' ? { ...guest, category: '大學同學', diet: '不吃牛' } : guest
    )),
  };
  return state;
}

for (const [label, rows] of [
  ['pasted text without category/table/headcount columns', () => pasteRows('姓名\n王小明')],
  ['pasted text with blank cells', () => pasteRows('姓名\t關係分類\t桌次\t人數\n王小明\t\t\t')],
  ['sheet rows without those columns', () => normalizeSheetGuestRows([{ 姓名: '王小明' }])],
  ['sheet rows with blank cells', () => normalizeSheetGuestRows([
    { name: '王小明', category: '  ', diet: '', tableLabel: '', headcount: '' },
  ])],
  ['raw rows handed straight to applyGuestImport', () => [{ name: '王小明' }]],
]) {
  test(`unsupplied fields keep existing values: ${label}`, () => {
    const before = preservedFieldState();
    const { nextState } = applyGuestImport(before, rows());

    assert.deepEqual(
      partyGuests(nextState, '王小明').map(guest => [guest.name, guest.category, guest.diet]),
      [['王小明', '新郎親友', '素食'], ['王小明 同行1', '大學同學', '不吃牛']]
    );
    assert.equal(nextState.partyRows[0].category, '新郎親友');
    assert.equal(nextState.partyRows[0].tableLabel, '1桌');
    assert.equal(nextState.partyRows[0].headcount, 2);
    assert.deepEqual(nextState.tables[0].guestIds, before.tables[0].guestIds);
    assertSeatingInvariants(nextState);
  });
}

test('supplied values still update, including an explicit 其他', () => {
  const { nextState } = reimport(preservedFieldState(), [
    { name: '王小明', category: '其他', diet: '蛋奶素' },
  ]);
  // The category goes to the whole party; a companion already listed keeps their diet.
  assert.deepEqual(
    partyGuests(nextState, '王小明').map(guest => [guest.name, guest.category, guest.diet]),
    [['王小明', '其他', '蛋奶素'], ['王小明 同行1', '其他', '不吃牛']]
  );
  assert.equal(nextState.partyRows[0].category, '其他');
});

test('a manual guest matched by name keeps category and diet', () => {
  const before = makeState({
    guests: [makeGuest('m1', { name: '陳阿姨', category: '新娘親友', diet: '素食', source: 'manual' })],
    tables: [makeTable('t1', '1桌', 10, ['m1'])],
  });
  const { nextState } = applyGuestImport(before, pasteRows('陳阿姨'));
  assert.deepEqual(
    [byName(nextState, '陳阿姨').category, byName(nextState, '陳阿姨').diet, seatOfName(nextState, '陳阿姨')],
    ['新娘親友', '素食', '1桌#0']
  );
});

test('new guests keep the current defaults', () => {
  const { nextState } = applyGuestImport(emptyState(), pasteRows('新朋友'));
  assert.equal(byName(nextState, '新朋友').category, '其他');
  assert.equal(byName(nextState, '新朋友').diet, '');
  assert.equal(nextState.partyRows[0].headcount, 1);
});

// ── headcount ───────────────────────────────────────────────────

for (const headcount of ['', 'abc', '0', '-2', '2.5']) {
  test(`headcount ${JSON.stringify(headcount)} keeps the existing party size`, () => {
    const before = importRows(emptyState(makeTable('t1', '1桌', 10)), [
      { name: '李家', category: '同事', tableLabel: '1桌', headcount: 4 },
    ]);
    const { nextState, result } = reimport(before, [{ name: '李家', headcount }]);
    assert.equal(partyGuests(nextState, '李家').length, 4);
    assert.deepEqual(nextState.tables[0].guestIds, before.tables[0].guestIds);
    assert.deepEqual(result.removedCompanions, []);
  });
}

// ── 3. protected companions ─────────────────────────────────────

test('lowering headcount removes only unprotected companions and reports both kinds', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 12)), [
    { name: '林家', category: '同事', tableLabel: '1桌', headcount: 5 },
  ]);
  state = lock(rename(state, '林家 同行2', '林媽媽'), '林家 同行4');
  const renamedSeat = seatOfName(state, '林媽媽');
  const lockedId = byName(state, '林家 同行4').id;
  const lockedSeat = seatOf(state, lockedId);

  const { nextState, result } = reimport(state, [{ name: '林家', tableLabel: '1桌', headcount: 1 }]);

  assert.deepEqual(partyGuests(nextState, '林家').map(guest => guest.name), ['林家', '林媽媽', '林家 同行4']);
  assert.equal(seatOfName(nextState, '林媽媽'), renamedSeat);
  assert.equal(seatOf(nextState, lockedId), lockedSeat);
  assert.equal(nextState.lockedAssignments[lockedId], true);
  assert.deepEqual(result.removedCompanions.map(item => item.name), ['林家 同行1', '林家 同行3']);
  assert.deepEqual(
    result.protectedCompanionsKept.map(item => [item.name, item.reason]),
    [['林媽媽', 'renamed'], ['林家 同行4', 'locked']]
  );
  assert.equal(nextState.partyRows[0].headcount, 3);
  assertSeatingInvariants(nextState);
});

test('companions never end up sharing an auto name next to a locked one', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10)), [
    { name: '何家', headcount: 3, tableLabel: '1桌' },
  ]);
  state = lock(state, '何家 同行2');
  const { nextState } = reimport(state, [{ name: '何家', headcount: 2 }]);
  const grown = reimport(nextState, [{ name: '何家', headcount: 4 }]).nextState;
  for (const next of [nextState, grown]) {
    const names = partyGuests(next, '何家').map(guest => guest.name);
    assert.equal(new Set(names).size, names.length, `duplicate names: ${names}`);
    assert.equal(names.includes('何家 同行2'), true, 'locked companion keeps its name');
  }
});

test('a row named after a renamed companion does not take over that party', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10)), [
    { name: '周先生', category: '同事', tableLabel: '1桌', headcount: 3 },
  ]);
  state = rename(state, '周先生 同行1', '周太太');
  const { nextState, result } = reimport(state, [{ name: '周太太', headcount: 1 }]);

  assert.deepEqual(nextState.guests, state.guests);
  assert.deepEqual(nextState.partyRows, state.partyRows);
  assert.equal(result.added, 0);
  assert.deepEqual(result.companionNameConflicts.map(item => item.name), ['周太太']);
});

// ── 4. locks ────────────────────────────────────────────────────

test('a locked member pins the whole party when the source asks for another table', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10), makeTable('t2', '2桌', 10)), [
    { name: '吳家', category: '同事', tableLabel: '1桌', headcount: 3 },
  ]);
  state = lock(state, '吳家 同行1');

  for (const tableLabel of ['2桌', '9桌']) {
    const { nextState, result } = reimport(state, [{ name: '吳家', tableLabel, headcount: 4 }]);
    assert.deepEqual(nextState.tables.map(table => table.guestIds).slice(0, 2), state.tables.map(table => table.guestIds));
    assert.deepEqual(nextState.lockedAssignments, state.lockedAssignments);
    assert.equal(tableByLabel(nextState, '9桌'), undefined, 'a pinned party must not create tables');
    assert.equal(seatOfName(nextState, '吳家 同行3'), null);
    assert.deepEqual(
      result.lockedPartiesNotMoved.map(item => [item.sourceName, item.tableLabel]),
      [['吳家', tableLabel]]
    );
    assertSeatingInvariants(nextState);
  }
});

test('a locked party already at the requested table can still seat new companions there', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10)), [
    { name: '鄭家', tableLabel: '1桌', headcount: 2 },
  ]);
  state = lock(state, '鄭家');
  const { nextState, result } = reimport(state, [{ name: '鄭家', tableLabel: '1桌', headcount: 3 }]);
  assert.equal(seatOfName(nextState, '鄭家 同行2'), '1桌#2');
  assert.equal(seatOfName(nextState, '鄭家'), '1桌#0');
  assert.deepEqual(result.lockedPartiesNotMoved, []);
});

// ── exact seats and full tables ─────────────────────────────────

test('guests already at the requested table keep their exact seats', () => {
  const before = makeState({
    guests: [
      makeGuest('a', { name: '甲', partyId: 'p' }),
      makeGuest('b', { name: '甲 同行1', partyId: 'p', partyRole: 'companion' }),
    ],
    tables: [makeTable('t1', '1桌', 10, [null, null, null, 'b', null, null, 'a'])],
    partyRows: [{ id: 'p', sourceName: '甲', category: '同事', tableLabel: '1桌', headcount: 2, guestIds: ['a', 'b'], source: 'import' }],
  });
  const { nextState, result } = reimport(before, [{ name: '甲', tableLabel: '第1桌', headcount: 3 }]);
  assert.equal(seatOf(nextState, 'a'), '1桌#6');
  assert.equal(seatOf(nextState, 'b'), '1桌#3');
  assert.equal(seatOfName(nextState, '甲 同行2'), '1桌#0');
  assert.equal(result.assigned, 3);
});

test('a full requested table leaves seated guests where they are and reports it', () => {
  let state = importRows(emptyState(makeTable('t1', '1桌', 10), makeTable('t2', '2桌', 2)), [
    { name: '蔡家', tableLabel: '1桌', headcount: 3 },
    { name: '滿桌客', tableLabel: '2桌', headcount: 2 },
  ]);
  const { nextState, result } = reimport(state, [{ name: '蔡家', tableLabel: '2桌', headcount: 4 }]);

  assert.deepEqual(nextState.tables.map(table => table.guestIds), state.tables.map(table => table.guestIds));
  assert.equal(seatOfName(nextState, '蔡家 同行3'), null);
  assert.equal(result.unassignedDueToFullTables, 1);
  assert.deepEqual(
    result.fullTablePartiesNotMoved.map(item => [item.sourceName, item.tableLabel, item.keptSeatNames, item.unassignedNames]),
    [['蔡家', '2桌', ['蔡家', '蔡家 同行1', '蔡家 同行2'], ['蔡家 同行3']]]
  );
  assertSeatingInvariants(nextState);
});

test('partial room does not split a seated party across tables', () => {
  const state = importRows(emptyState(makeTable('t1', '1桌', 10), makeTable('t2', '2桌', 2)), [
    { name: '蔡家', tableLabel: '1桌', headcount: 3 },
  ]);
  const { nextState } = reimport(state, [{ name: '蔡家', tableLabel: '2桌', headcount: 3 }]);
  assert.deepEqual(nextState.tables.map(table => table.guestIds), state.tables.map(table => table.guestIds));
});

test('a new party larger than the table is seated as far as it fits and reported', () => {
  const { nextState, result } = reimport(emptyState(makeTable('t1', '1桌', 2)), [
    { name: '新家庭', tableLabel: '1桌', headcount: 3 },
  ]);
  assert.equal(result.assigned, 2);
  assert.equal(result.unassignedDueToFullTables, 1);
  assert.deepEqual(result.fullTablePartiesNotMoved.map(item => item.unassignedNames), [['新家庭 同行2']]);
  assertSeatingInvariants(nextState);
});

test('two full tables can swap parties in one import', () => {
  const state = importRows(emptyState(makeTable('t1', '1桌', 2), makeTable('t2', '2桌', 2)), [
    { name: '左', tableLabel: '1桌', headcount: 2 },
    { name: '右', tableLabel: '2桌', headcount: 2 },
  ]);
  const { nextState, result } = reimport(state, [
    { name: '左', tableLabel: '2桌', headcount: 2 },
    { name: '右', tableLabel: '1桌', headcount: 2 },
  ]);
  assert.equal(seatOfName(nextState, '左'), '2桌#0');
  assert.equal(seatOfName(nextState, '右'), '1桌#0');
  assert.deepEqual(result.fullTablePartiesNotMoved, []);
  assertSeatingInvariants(nextState);
});

test('a move that cannot happen does not let another party take its seats', () => {
  const state = importRows(emptyState(makeTable('t1', '1桌', 2), makeTable('t2', '2桌', 2)), [
    { name: '固定', tableLabel: '2桌', headcount: 2 },
    { name: '原住', tableLabel: '1桌', headcount: 2 },
  ]);
  const { nextState, result } = reimport(state, [
    { name: '原住', tableLabel: '2桌', headcount: 2 },
    { name: '新客', tableLabel: '1桌', headcount: 2 },
  ]);
  assert.deepEqual(nextState.tables.map(table => table.guestIds), state.tables.map(table => table.guestIds));
  assert.deepEqual(result.fullTablePartiesNotMoved.map(item => item.sourceName), ['原住', '新客']);
  assertSeatingInvariants(nextState);
});

// ── 5. duplicate rows ───────────────────────────────────────────

test('same-name rows are imported once and named in the result', () => {
  const { nextState, result } = reimport(emptyState(), [
    { name: '王小明' }, { name: '王小明' }, { name: '王小明' }, { name: '李四' }, { name: '李四' },
  ]);
  assert.equal(nextState.guests.length, 2);
  assert.equal(result.skipped, 3);
  assert.equal(result.sourceDuplicateRows, 3);
  assert.deepEqual(result.duplicates, [{ name: '王小明', extraRows: 2 }, { name: '李四', extraRows: 1 }]);
});

test('result keeps every numeric field', () => {
  const { result } = reimport(emptyState(), [{ name: '甲', tableLabel: '1桌' }]);
  for (const key of ['added', 'updated', 'skipped', 'sourceDuplicateRows', 'assigned', 'createdTables', 'unassignedDueToFullTables']) {
    assert.equal(typeof result[key], 'number', key);
  }
});

// ── summary shown to the user ───────────────────────────────────

test('the import summary names people and caps long lists', () => {
  assert.equal(typeof importFlow.buildImportNotices, 'function');
  const names = Array.from({ length: 9 }, (_, index) => `賓客${index + 1}`);
  const notices = importFlow.buildImportNotices({
    duplicates: names.map(name => ({ name, extraRows: 1 })),
    removedCompanions: [{ name: '甲 同行1' }],
    protectedCompanionsKept: [{ name: '甲媽媽', reason: 'renamed' }],
    lockedPartiesNotMoved: [{ sourceName: '乙家', tableLabel: '3桌' }],
    fullTablePartiesNotMoved: [{ sourceName: '丙家', tableLabel: '4桌' }],
    companionNameConflicts: [{ name: '丁太太' }],
  });
  const text = notices.map(notice => `${notice.label}：${notice.detail}`).join('\n');

  assert.equal(notices.length, 6);
  assert.match(text, /賓客1、賓客2、賓客3、賓客4、賓客5 等 9 位/);
  assert.equal(text.includes('賓客6'), false);
  for (const expected of ['甲 同行1', '甲媽媽', '乙家（3桌）', '丙家（4桌）', '丁太太']) {
    assert.equal(text.includes(expected), true, expected);
  }
  assert.deepEqual(importFlow.buildImportNotices(null), []);
  assert.deepEqual(importFlow.buildImportNotices({}), []);
});

// ── undo and stored shape ───────────────────────────────────────

test('import does not mutate the previous state and keeps the stored shape', () => {
  const before = lock(preservedFieldState(), '王小明');
  const frozen = JSON.stringify(before);
  const snapshot = createUndoSnapshot(before);
  const { nextState } = reimport(before, [{ name: '王小明', tableLabel: '2桌', headcount: 1 }, { name: '新人' }]);

  assert.equal(JSON.stringify(before), frozen);
  assert.equal(JSON.stringify(snapshot.appState.tables), JSON.stringify(before.tables));
  assert.deepEqual(Object.keys(nextState).sort(), Object.keys(before).sort());
  const oldGuestKeys = new Set(before.guests.flatMap(Object.keys));
  nextState.guests.flatMap(Object.keys).forEach(key => assert.equal(oldGuestKeys.has(key) || key === 'nameEdited', true, key));
  nextState.partyRows.forEach(row => {
    assert.deepEqual(
      Object.keys(row).sort(),
      ['category', 'guestIds', 'headcount', 'id', 'source', 'sourceName', 'sourceType', 'tableLabel']
    );
  });
});

// ── the summary follows undo and redo ───────────────────────────

// Mounts the real undo and import hooks, wired the way App.jsx wires them. The
// hooks render nothing, so a stub container is all React needs.
async function mountImportSession(initialState) {
  const noop = () => {};
  const listeners = { addEventListener: noop, removeEventListener: noop };
  const ownerDocument = { nodeType: 9, ...listeners };
  const container = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', textContent: '', ownerDocument, ...listeners };
  globalThis.window ??= globalThis;
  globalThis.HTMLIFrameElement ??= class {};
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  const session = {};
  function Harness() {
    const [state, setState] = useState(initialState);
    const stateRef = useRef(state);
    const history = useUndoRedo();
    const { capture } = history;
    useEffect(() => { capture(state); }, [state, capture]);

    const replaceState = next => { stateRef.current = next; setState(next); };
    const flow = importFlow.useGuestImportFlow({
      toast: { info: noop, success: noop, warn: noop, error: message => assert.fail(message) },
      onImported: history.recordImportSummary,
      importGuests: (rows, options) => {
        const { nextState, result } = applyGuestImport(stateRef.current, rows, options);
        replaceState(nextState);
        return result;
      },
    });
    const restore = snapshot => {
      if (snapshot) replaceState(normalizeSeatingState({ ...stateRef.current, ...snapshot.appState }));
    };

    Object.assign(session, {
      state,
      summary: history.importSummary === undefined ? flow.lastImportSummary : history.importSummary,
      import: rows => flow.handleImportRows(normalizeSheetGuestRows(rows)),
      undo: () => restore(history.undo()),
      redo: () => restore(history.redo()),
      edit: name => replaceState({
        ...stateRef.current,
        guests: [...stateRef.current.guests, makeGuest(name, { source: 'manual' })],
        unassignedGuestIds: [...stateRef.current.unassignedGuestIds, name],
      }),
      replaceActivity: replaceState,
      clearHistory: history.clearHistory,
    });
    return null;
  }

  const root = createRoot(container);
  await act(async () => root.render(createElement(StrictMode, null, createElement(Harness))));

  const run = async (action, ...args) => act(async () => { session[action](...args); });
  const notices = () => importFlow.buildImportNotices(session.summary).map(notice => notice.id);
  return { session, run, notices, unmount: () => act(async () => root.unmount()) };
}

const REMOVAL_NOTICE = ['removedCompanions'];

async function sessionWithRemovedCompanions() {
  const harness = await mountImportSession(emptyState(makeTable('t1', '1桌', 10)));
  await harness.run('import', [{ name: '黃家', tableLabel: '1桌', headcount: 3 }]);
  assert.deepEqual(harness.notices(), []);
  await harness.run('import', [{ name: '黃家', headcount: 1 }]);
  assert.deepEqual(harness.notices(), REMOVAL_NOTICE);
  return harness;
}

test('undoing the import removes its notice and redoing brings it back', async () => {
  const { session, run, notices, unmount } = await sessionWithRemovedCompanions();

  await run('undo');
  assert.equal(session.state.guests.length, 3, 'undo restores the companions');
  assert.deepEqual(notices(), [], 'notice must go with the undone import');

  await run('redo');
  assert.equal(session.state.guests.length, 1);
  assert.deepEqual(notices(), REMOVAL_NOTICE);
  await unmount();
});

test('an undone edit can still be redone when no import is involved', async () => {
  const { session, run, unmount } = await mountImportSession(emptyState(makeTable('t1', '1桌', 10)));
  await run('edit', '手動甲');
  await run('edit', '手動乙');
  await run('undo');
  assert.equal(session.state.guests.length, 1);
  await run('redo');
  assert.equal(session.state.guests.length, 2, 'restoring must not discard the redo stack');
  await unmount();
});

test('later edits, and undoing them, keep the notice', async () => {
  const { run, notices, unmount } = await sessionWithRemovedCompanions();

  await run('edit', '手動甲');
  await run('edit', '手動乙');
  assert.deepEqual(notices(), REMOVAL_NOTICE);
  await run('undo');
  assert.deepEqual(notices(), REMOVAL_NOTICE);
  await run('undo');
  await run('undo');
  assert.deepEqual(notices(), [], 'third undo reverts the import itself');
  await run('edit', '手動丙');
  assert.deepEqual(notices(), [], 'a new branch without the import has no notice');
  await unmount();
});

test('the notice outlives more edits than undo history holds', async () => {
  const { run, notices, unmount } = await sessionWithRemovedCompanions();
  for (let index = 0; index < 40; index += 1) await run('edit', `手動${index}`);
  assert.deepEqual(notices(), REMOVAL_NOTICE);
  await unmount();
});

for (const [label, replacement] of [
  ['clearing the activity', () => emptyState(makeTable('t1', '1桌', 10))],
  ['restoring a backup over it', session => JSON.parse(JSON.stringify(session.state))],
  ['switching activity', () => emptyState(makeTable('x1', '1桌', 8))],
]) {
  test(`the notice disappears after ${label}`, async () => {
    const { session, run, notices, unmount } = await sessionWithRemovedCompanions();
    // Every App.jsx path that replaces the activity clears the undo history.
    await run('replaceActivity', replacement(session));
    await run('clearHistory');
    assert.deepEqual(notices(), []);
    await run('edit', '手動甲');
    assert.deepEqual(notices(), []);
    await unmount();
  });
}

test('an import that changes nothing still shows its notice', async () => {
  const { run, notices, unmount } = await mountImportSession(emptyState(makeTable('t1', '1桌', 10)));
  await run('import', [{ name: '甲', category: '同事' }]);
  await run('import', [{ name: '甲', category: '同事' }, { name: '甲' }]);
  assert.deepEqual(notices(), ['duplicates']);
  await unmount();
});

// ── property-style checks ───────────────────────────────────────

function createRandom(seed) {
  let value = seed;
  return max => {
    value = (value * 48271) % 2147483647;
    return value % max;
  };
}

test('random re-imports keep seating invariants', () => {
  const capacities = [2, 8, 10, 12, 16];
  for (let seed = 1; seed <= 400; seed += 1) {
    const random = createRandom(seed);
    const tables = Array.from({ length: 2 + random(4) }, (_, index) =>
      makeTable(`t${index + 1}`, `${index + 1}桌`, capacities[random(capacities.length)]));
    const makeRows = () => Array.from({ length: 1 + random(8) }, () => ({
      name: `家${random(10)}`,
      headcount: random(4) === 0 ? '' : String(1 + random(6)),
      tableLabel: random(3) === 0 ? '' : `${1 + random(tables.length + 1)}桌`,
    }));

    let state = importRows(emptyState(...tables), makeRows());
    for (let round = 0; round < 4; round += 1) {
      state = {
        ...state,
        guests: state.guests.map(guest => (random(8) === 0
          ? { ...guest, name: `改名${guest.id}`, nameEdited: true }
          : guest)),
        lockedAssignments: {
          ...state.lockedAssignments,
          ...Object.fromEntries(state.guests.filter(() => random(8) === 0).map(guest => [guest.id, true])),
        },
      };
      const rows = makeRows();
      const { nextState, result } = reimport(state, rows);
      const context = `seed ${seed} round ${round}: `;
      assertSeatingInvariants(nextState, context);

      const removed = new Set(result.removedCompanions.map(item => item.guestId));
      const importedNames = new Set(rows.map(row => row.name));
      const batchParties = new Set(
        state.partyRows.filter(row => importedNames.has(row.sourceName)).map(row => row.id)
      );
      state.guests.forEach(guest => {
        const stillThere = nextState.guests.some(item => item.id === guest.id);
        assert.equal(stillThere, !removed.has(guest.id), `${context}${guest.name} disappeared unreported`);
        if (!stillThere) {
          assert.equal(guest.nameEdited === true || Boolean(state.lockedAssignments[guest.id]), false,
            `${context}removed a protected companion`);
          return;
        }
        const seat = seatOf(state, guest.id);
        if (seat) assert.notEqual(seatOf(nextState, guest.id), null, `${context}${guest.name} lost their seat`);
        if (state.lockedAssignments[guest.id]) {
          assert.equal(seatOf(nextState, guest.id), seat, `${context}locked ${guest.name} moved`);
          assert.equal(nextState.lockedAssignments[guest.id], true, `${context}lock dropped`);
        }
        if (!batchParties.has(guest.partyId)) {
          assert.equal(seatOf(nextState, guest.id), seat, `${context}unrelated ${guest.name} moved`);
        }
      });
      state = nextState;
    }
  }
});

// ── runner ──────────────────────────────────────────────────────

const failures = [];
for (const { name, run } of cases) {
  try {
    await run();
  } catch (error) {
    failures.push(`- ${name}: ${String(error.message).split('\n')[0]}`);
  }
}

if (failures.length > 0) {
  console.error(`Import preserves seating: ${failures.length}/${cases.length} failed\n${failures.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Import preserves seating smoke passed (${cases.length} cases).`);
}
