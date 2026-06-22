import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyGuestImport } from '../src/utils/importGuests.js';
import {
  normalizePastedGuestDraftRows,
  parsePastedGuestRows,
} from '../src/utils/pastedGuestRows.js';

const useGoogleSheetsPath = fileURLToPath(new URL('../src/hooks/useGoogleSheets.js', import.meta.url));

function seatArray(...ids) {
  return Array.from({ length: 10 }, (_, index) => ids[index] ?? null);
}

function makeBaseState() {
  return {
    guests: [],
    tables: [{ id: 't1', label: '1桌', seats: 10, guestIds: seatArray() }],
    unassignedGuestIds: [],
    tablePositions: {},
    partyRows: [],
    guestGroups: [],
    lockedAssignments: {},
    seatingRules: {},
    lastSaved: null,
  };
}

function simulateCurrentCompanionDeletion(state, guestId) {
  return {
    ...state,
    guests: state.guests.filter(guest => guest.id !== guestId),
    tables: state.tables.map(table => ({
      ...table,
      guestIds: table.guestIds.map(id => (id === guestId ? null : id)),
    })),
    unassignedGuestIds: state.unassignedGuestIds.filter(id => id !== guestId),
    partyRows: state.partyRows
      .map(row => {
        const guestIds = row.guestIds.filter(id => id !== guestId);
        return { ...row, guestIds, headcount: guestIds.length };
      })
      .filter(row => row.guestIds.length > 0),
  };
}

{
  const parsed = parsePastedGuestRows([
    '姓名\t關係分類\t桌次\t人數',
    '手動貼上甲\t新郎親友\t1桌\t2',
    '手動貼上乙\t新娘親友\t\t1',
  ].join('\n'));

  assert.equal(parsed.hasHeader, true, '含標題列的貼上資料應使用標題對應欄位');
  assert.equal(parsed.sourceRowCount, 2);
  assert.equal(parsed.draftRows.length, 2);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, '手動貼上甲');
  assert.equal(parsed.rows[0].category, '新郎親友');
  assert.equal(parsed.rows[0].tableLabel, '1桌');
  assert.equal(parsed.rows[0].headcount, 2);
  assert.equal(parsed.rows[1].tableLabel, '');
}

{
  const pastedRows = [
    '姓名\t關係分類\t桌次\t人數',
    ...Array.from({ length: 240 }, (_, index) => {
      const seat = index + 1;
      return `大量賓客${seat}\t${index % 2 === 0 ? '新郎親友' : '新娘親友'}\t${(index % 20) + 1}桌\t1`;
    }),
  ].join('\n');
  const parsed = parsePastedGuestRows(pastedRows);

  assert.equal(parsed.draftRows.length, 240, '幾百筆貼上資料應保留完整 draft grid rows');
  assert.equal(parsed.rows.length, 240, '幾百筆貼上資料應全部可轉為匯入列');
  const editedRows = parsed.draftRows.map((row, index) => (
    index === 10 ? { ...row, headcount: '3', tableLabel: '第5桌' } : row
  ));
  const normalizedEditedRows = normalizePastedGuestDraftRows(editedRows);
  assert.equal(normalizedEditedRows[10].headcount, 3, '格線編輯後的人數應能重新正規化');
  assert.equal(normalizedEditedRows[10].tableLabel, '第5桌', '格線編輯後的桌次應保留給既有匯入規則處理');
}

{
  const parsed = parsePastedGuestRows('無標題甲\t共同朋友\t第3桌\t4');

  assert.equal(parsed.hasHeader, false, '無標題貼上資料應依預設欄位順序解析');
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].name, '無標題甲');
  assert.equal(parsed.rows[0].category, '共同朋友');
  assert.equal(parsed.rows[0].tableLabel, '第3桌');
  assert.equal(parsed.rows[0].headcount, 4);
}

{
  const parsed = parsePastedGuestRows([
    '姓名,關係分類,桌次,人數',
    '"CSV,甲",同事,2,3',
    ',新郎親友,1,1',
  ].join('\n'));

  assert.equal(parsed.rows.length, 1, '空白姓名列不應匯入');
  assert.equal(parsed.skippedBlankRows, 1);
  assert.equal(parsed.rows[0].name, 'CSV,甲');
  assert.equal(parsed.rows[0].category, '同事');
  assert.equal(parsed.rows[0].tableLabel, '2');
  assert.equal(parsed.rows[0].headcount, 3);
}

{
  const imported = applyGuestImport(makeBaseState(), [
    { name: 'P0E來源', category: '新郎親友', tableLabel: '1桌', headcount: 3 },
  ]).nextState;

  const companionToDelete = imported.guests.find(guest => guest.partyRole === 'companion');
  const afterDeletion = simulateCurrentCompanionDeletion(imported, companionToDelete.id);
  const reimported = applyGuestImport(afterDeletion, [
    { name: 'P0E來源', category: '新郎親友', tableLabel: '1桌', headcount: 3 },
  ]);

  const partyGuests = reimported.nextState.guests.filter(guest => guest.partyId === imported.partyRows[0].id);
  const companions = partyGuests.filter(guest => guest.partyRole === 'companion');

  assert.equal(partyGuests.length, 3, '重新匯入原始 3 人來源列應補回被刪除的 companion');
  assert.equal(companions.length, 2, '重新匯入後 companion 數量應回到 headcount - 1');
  assert.equal(reimported.nextState.partyRows[0].headcount, 3, 'partyRow headcount 應回到來源列人數');
  assert.equal(
    reimported.nextState.tables[0].guestIds.filter(Boolean).length,
    3,
    '重新匯入後指定桌次應重新安排 3 個 seat-unit'
  );
}

{
  const stateWithObjectPartyRows = {
    ...makeBaseState(),
    guests: [{
      id: 'g1',
      name: '既有來源',
      category: '新郎親友',
      diet: '',
      source: 'import',
      tableId: null,
      partyId: 'p1',
      partyRole: 'primary',
    }],
    partyRows: {
      0: {
        id: 'p1',
        sourceName: '既有來源',
        category: '新郎親友',
        tableLabel: '',
        headcount: 1,
        guestIds: ['g1'],
        source: 'import',
      },
    },
  };

  const reimported = applyGuestImport(stateWithObjectPartyRows, [
    { name: '既有來源', category: '新娘親友', headcount: 2 },
  ]);

  assert.equal(reimported.result.updated, 1);
  assert.equal(reimported.result.added, 1);
  assert.equal(reimported.nextState.guests.length, 2);
  assert.equal(reimported.nextState.partyRows[0].headcount, 2);
}

function assertSynchronousImportGuardContract() {
  const source = readFileSync(useGoogleSheetsPath, 'utf8');
  assert.match(
    source,
    /useRef\s*\(\s*false\s*\)/,
    'useGoogleSheets must use a ref-backed in-flight guard for same-render double-clicks'
  );
  assert.match(
    source,
    /if\s*\(\s*requestInFlightRef\.current\s*\)\s*return\s+null\s*;/,
    'fetchGuests must reject a second same-render import while a request is in flight'
  );
  assert.match(
    source,
    /requestInFlightRef\.current\s*=\s*true\s*;/,
    'fetchGuests must set the in-flight guard before starting fetch'
  );
  assert.match(
    source,
    /requestInFlightRef\.current\s*=\s*false\s*;/,
    'fetchGuests must clear the in-flight guard in the completion path'
  );
  assert.doesNotMatch(
    source,
    /if\s*\(\s*loading\s*\)\s*return\s+null\s*;/,
    'fetchGuests must not rely on React loading state snapshot as its concurrency guard'
  );
  assert.doesNotMatch(
    source,
    /\},\s*\[\s*loading\s*\]\s*\)\s*;/,
    'fetchGuests must not recreate from loading state changes for concurrency control'
  );
}

async function countRequestsWithRefGuardShape() {
  let requestCount = 0;
  const requestInFlightRef = { current: false };
  let latestLoading = false;

  const setLoading = value => {
    latestLoading = value;
  };

  const fetchImpl = async () => {
    requestCount += 1;
    await Promise.resolve();
    return { ok: true, json: async () => [] };
  };

  const fetchGuests = async () => {
    if (requestInFlightRef.current) return null;
    requestInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await fetchImpl();
      await res.json();
      return [];
    } finally {
      requestInFlightRef.current = false;
      setLoading(false);
    }
  };

  const [firstResult, secondResult] = await Promise.all([fetchGuests(), fetchGuests()]);
  assert.deepEqual(firstResult, [], '第一個匯入 request 應正常完成');
  assert.equal(secondResult, null, '第二個同 render 匯入 request 應被 in-flight guard 擋下');
  assert.equal(latestLoading, false, '測試 harness 應跑完整個 loading finally 流程');
  assert.equal(
    requestCount,
    1,
    `快速連按匯入應只觸發 1 次 fetch；目前觸發了 ${requestCount} 次`
  );
}

assertSynchronousImportGuardContract();
await countRequestsWithRefGuardShape();

console.log('Phase 0 import/party smoke passed.');
