import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { applyGuestImport } from '../src/utils/importGuests.js';
import { buildImportPreview } from '../src/utils/importPreview.js';
import {
  decodeDelimitedBytes,
  describeSheetUrlProblem,
  looksLikeWebPage,
  readWorkbookSheets,
  SHARE_URL_GUIDANCE,
  toFetchErrorMessage,
} from '../src/utils/importSources.js';
import { normalizeSheetGuestRows } from '../src/utils/googleSheetsRows.js';
import { parsePastedGuestRows } from '../src/utils/pastedGuestRows.js';
import { sameSeatingContent } from '../src/utils/backupState.js';
import { buildCsvExportRows } from '../src/utils/csvExportBuilder.js';

const cases = [];
const test = (name, run) => cases.push({ name, run });

const emptySeats = count => Array.from({ length: count }, () => null);
const makeTable = (id, label, seats = 10, ids = []) => ({
  id, label, type: 'round', rotation: 0, seats,
  guestIds: emptySeats(seats).map((_, index) => ids[index] ?? null),
});
const emptyState = (...tables) => ({
  guests: [], tables, unassignedGuestIds: [], partyRows: [], guestGroups: [], lockedAssignments: {},
});
const load = (state, rows) => applyGuestImport(state, normalizeSheetGuestRows(rows), {}).nextState;
const names = items => items.map(item => item.name).sort();
const rows = text => normalizeSheetGuestRows(parsePastedGuestRows(text).draftRows);
const freeze = value => {
  if (value && typeof value === 'object') Object.values(value).forEach(freeze);
  return Object.freeze(value);
};

test('the preview reports added, updated, removed and moved guests and writes nothing', () => {
  const state = load(emptyState(makeTable('t1', '1桌'), makeTable('t2', '2桌')), [
    { name: '王大同', category: '同事', tableLabel: '1桌', headcount: 3 },
    { name: '李小美', category: '新娘親友', tableLabel: '1桌', headcount: 1 },
  ]);
  const snapshot = JSON.stringify(state);
  freeze(state);
  const incoming = normalizeSheetGuestRows([
    { name: '王大同', category: '共同朋友', tableLabel: '2桌', headcount: 2 },
    { name: '李小美', diet: '素食' },
    { name: '張新人', tableLabel: '5桌' },
  ]);
  const preview = buildImportPreview(state, incoming);

  assert.deepEqual(names(preview.added), ['張新人']);
  assert.deepEqual(names(preview.removed), ['王大同 同行2']);
  assert.deepEqual(names(preview.moved), ['王大同', '王大同 同行1']);
  assert.deepEqual(preview.moved.map(item => `${item.from}>${item.to}`), ['1桌>2桌', '1桌>2桌']);
  assert.deepEqual(names(preview.updated), ['李小美', '王大同', '王大同 同行1']);
  assert.deepEqual(preview.updated.find(item => item.name === '李小美').changes, [{ field: '飲食', from: '', to: '素食' }]);
  assert.deepEqual(preview.createdTables, ['5桌']);
  assert.equal(JSON.stringify(state), snapshot, 'previewing changes nothing');

  // What the preview shows is what applying the same rows does.
  const applied = applyGuestImport(state, incoming, { sourceType: 'google-sheets' }).nextState;
  const describe = next => next.guests
    .map(guest => `${guest.name}/${guest.category}/${guest.diet}/${next.tables.find(t => t.guestIds.includes(guest.id))?.label ?? '-'}`)
    .sort();
  assert.deepEqual(describe(preview.nextState), describe(applied));
});

test('a preview computed again after an edit reflects the new state', () => {
  const state = emptyState(makeTable('t1', '1桌', 2));
  const incoming = normalizeSheetGuestRows([{ name: '甲', tableLabel: '1桌' }]);
  assert.equal(buildImportPreview(state, incoming).added[0].tableLabel, '1桌');

  const filled = load(state, [{ name: '乙', tableLabel: '1桌', headcount: 2 }]);
  assert.equal(sameSeatingContent(state, filled), false);
  const preview = buildImportPreview(filled, incoming);
  assert.equal(preview.added[0].tableLabel, '未分配');
  assert.equal(preview.warnings.some(item => item.id === 'fullTablePartiesNotMoved'), true);
});

test('duplicate names and conflicts are listed', () => {
  const base = load(emptyState(makeTable('t1', '1桌')), [{ name: '黃家', tableLabel: '1桌', headcount: 2 }]);
  const lockedId = base.guests.find(guest => guest.name === '黃家').id;
  const state = {
    ...base,
    lockedAssignments: { [lockedId]: true },
    guests: [
      ...base.guests,
      { id: 'm1', name: '陳明', category: '其他', diet: '', tableId: null, partyId: null },
      { id: 'm2', name: '陳明', category: '其他', diet: '', tableId: null, partyId: null },
    ],
  };
  const preview = buildImportPreview(state, normalizeSheetGuestRows([
    { name: '黃家', tableLabel: '2桌' },
    { name: '黃家 同行1' },
    { name: '陳明' },
    { name: '趙四', headcount: 40 },
    { name: '趙四' },
  ]));
  const ids = preview.warnings.map(item => item.id);
  ['duplicates', 'ambiguousNames', 'companionNameConflicts', 'lockedPartiesNotMoved', 'headcount']
    .forEach(id => assert.equal(ids.includes(id), true, id));
});

test('a source without a diet column keeps existing diets', () => {
  const state = load(emptyState(), [{ name: '王小明', diet: '素食' }]);
  for (const text of ['姓名\t人數\n王小明\t1', '王小明,同事,,1', '姓名,飲食\n王小明,']) {
    const preview = buildImportPreview(state, rows(text));
    assert.equal(preview.nextState.guests[0].diet, '素食', JSON.stringify(text));
  }
});

test('the 飲食 column is read with and without a header', () => {
  assert.equal(rows('姓名,飲食\n王小明,不吃牛')[0].diet, '不吃牛');
  assert.equal(rows('姓名\t飲食需求\n王小明\t素食')[0].diet, '素食');
  assert.equal(rows('王小明\t同事\t1桌\t1\t海鮮過敏')[0].diet, '海鮮過敏');
});

test('quoted cells may hold newlines, delimiters and quotes', () => {
  const csv = '姓名,關係分類,桌次,人數,飲食\r\n"王小明","同事",1桌,2,"不吃牛\r\n海鮮過敏, 花生"\r\n"李""阿美""",其他,,1,\r\n';
  const parsed = rows(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].diet, '不吃牛 海鮮過敏, 花生');
  assert.equal(parsed[0].headcount, 2);
  assert.equal(parsed[1].name, '李"阿美"');

  const tsv = '姓名\t飲食\n王小明\t"素食\n不吃蔥"\n李大華\t葷';
  assert.deepEqual(rows(tsv).map(row => [row.name, row.diet]), [['王小明', '素食 不吃蔥'], ['李大華', '葷']]);
});

test('a quote that does not wrap a whole cell stays ordinary text', () => {
  const parsed = rows('姓名\t人數\n"阿明" 王\t1\n陳"小"華\t2\n"沒有結尾\t1\n林一\t1');
  assert.deepEqual(parsed.map(row => row.name), ['"阿明" 王', '陳"小"華', '"沒有結尾', '林一']);
});

test('Big5, UTF-8 with a BOM and UTF-16 files decode', () => {
  const big5 = new Map();
  const decoder = new TextDecoder('big5');
  for (let lead = 0x81; lead <= 0xfe; lead += 1) {
    for (let trail = 0x40; trail <= 0xfe; trail += 1) {
      const char = decoder.decode(new Uint8Array([lead, trail]));
      if (char.length === 1 && char !== '\ufffd' && !big5.has(char)) big5.set(char, [lead, trail]);
    }
  }
  const text = '姓名,飲食\n王小明,素食\n';
  const bytes = new Uint8Array([...text].flatMap(char => (char.charCodeAt(0) < 128 ? [char.charCodeAt(0)] : big5.get(char))));
  assert.equal(decodeDelimitedBytes(bytes.buffer), text);
  assert.equal(rows(decodeDelimitedBytes(bytes.buffer))[0].name, '王小明');
  assert.equal(decodeDelimitedBytes(new TextEncoder().encode(`\ufeff${text}`).buffer), text);
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...text].flatMap(char => [char.charCodeAt(0) & 255, char.charCodeAt(0) >> 8])]);
  assert.equal(decodeDelimitedBytes(utf16.buffer), text);
});

test('every sheet of a workbook can be chosen', () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['封面']]), '說明');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['姓名', '飲食'], ['王小明', '素食\n不吃牛']]), '名單');
  const sheets = readWorkbookSheets(XLSX, XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
  assert.deepEqual(sheets.map(sheet => sheet.name), ['說明', '名單']);
  assert.equal(parsePastedGuestRows(sheets[0].text).hasHeader, false);
  assert.equal(rows(sheets[1].text)[0].diet, '素食 不吃牛');
});

test('ordinary share links and web pages get guidance in Chinese', () => {
  const id = 'https://docs.google.com/spreadsheets/d/abc123';
  for (const url of [`${id}/edit?usp=sharing`, `${id}/edit#gid=0`, id, `${id}/view`, `${id}/pubhtml`]) {
    assert.equal(describeSheetUrlProblem(url), SHARE_URL_GUIDANCE, url);
  }
  for (const url of [
    'https://docs.google.com/spreadsheets/d/e/abc/pub?output=csv',
    `${id}/export?format=csv`,
    `${id}/gviz/tq?tqx=out:csv`,
    'https://script.google.com/macros/s/abc/exec',
    'not a url',
  ]) {
    assert.equal(describeSheetUrlProblem(url), '', url);
  }
  assert.equal(looksLikeWebPage('\n<!DOCTYPE html><html>'), true);
  assert.equal(looksLikeWebPage('姓名,人數'), false);
  assert.match(toFetchErrorMessage(new TypeError('Failed to fetch')), /^無法讀取此網址/);
});

const dietOf = state => state.guests.map(guest => [guest.name, guest.diet]).sort();
const setDiet = (state, name, diet) => ({
  ...state,
  guests: state.guests.map(guest => (guest.name === name ? { ...guest, diet } : guest)),
});

test('companions already listed keep their own diet and new companions start blank', () => {
  let state = load(emptyState(), [{ name: '王一', headcount: 3, diet: '素食' }]);
  assert.deepEqual(Object.fromEntries(dietOf(state)), {
    王一: '素食',
    '王一 同行1': '',
    '王一 同行2': '',
  });
  state = setDiet(setDiet(state, '王一 同行1', '海鮮過敏'), '王一 同行2', '全素');
  const next = load(state, [{ name: '王一', headcount: 4, diet: '蛋奶素' }]);
  assert.deepEqual(Object.fromEntries(dietOf(next)), {
    王一: '蛋奶素',
    '王一 同行1': '海鮮過敏',
    '王一 同行2': '全素',
    '王一 同行3': '',
  });
});

test('the preview says when a row diet applies only to the primary guest', () => {
  const state = load(emptyState(), [{ name: '王一', headcount: 2, diet: '素食' }]);
  const preview = buildImportPreview(state, normalizeSheetGuestRows([
    { name: '王一', headcount: 3, diet: '素食' },
    { name: '陳二', headcount: 4, diet: '不吃牛' },
    { name: '林三', headcount: 2 },
  ]));
  assert.deepEqual(preview.dietPrimaryOnly.map(item => [item.sourceName, item.diet, item.count]), [
    ['王一', '素食', 1],
    ['陳二', '不吃牛', 3],
  ]);
  assert.deepEqual(Object.fromEntries(dietOf(preview.nextState)), {
    王一: '素食',
    '王一 同行1': '',
    '王一 同行2': '',
    陳二: '不吃牛',
    '陳二 同行1': '',
    '陳二 同行2': '',
    '陳二 同行3': '',
    林三: '',
    '林三 同行1': '',
  });
});

test('an Excel export imported back into the same activity changes no diet', () => {
  let state = load(emptyState(makeTable('t1', '1桌')), [
    { name: '王一', headcount: 3, diet: '素食', tableLabel: '1桌' },
    { name: '陳二', headcount: 2 },
    { name: '林三', diet: '不吃牛, 不吃"羊"' },
  ]);
  state = setDiet(state, '王一 同行1', '');
  state = setDiet(state, '王一 同行2', '全素');
  state = setDiet(state, '陳二 同行1', '花生過敏');
  // A renamed companion, and two guests of one name with different diets.
  state.guests = state.guests.map(guest => (
    guest.name === '陳二 同行1' ? { ...guest, name: '陳太太', nameEdited: true } : guest
  ));
  const manual = (id, diet) => ({ id, name: '張同名', category: '其他', diet, tableId: null, partyId: null });
  state.guests = [...state.guests, manual('m1', ''), manual('m2', '素食')];

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(buildCsvExportRows(state)), '賓客座位表');
  const [sheet] = readWorkbookSheets(XLSX, XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
  const next = applyGuestImport(state, rows(sheet.text), { sourceType: 'paste' }).nextState;

  const dietById = list => Object.fromEntries(list.map(guest => [guest.id, guest.diet]));
  assert.deepEqual(dietById(next.guests), dietById(state.guests));
});

test('guests sharing a name keep their diet, and the preview says so', () => {
  const manual = (id, diet) => ({ id, name: '張同名', category: '其他', diet, tableId: null, partyId: null });
  const state = { ...emptyState(), guests: [manual('m1', ''), manual('m2', '素食')] };
  const preview = buildImportPreview(state, normalizeSheetGuestRows([{ name: '張同名', diet: '全素' }]));
  assert.deepEqual(preview.nextState.guests.map(guest => guest.diet), ['', '素食']);
  assert.match(preview.warnings.find(warning => warning.id === 'ambiguousNames').label, /飲食維持原樣/);
});

let failed = 0;
for (const { name, run } of cases) {
  try {
    await run();
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL ${name}\n`, error);
  }
}
if (failed > 0) process.exit(1);
console.log(`Import preview check passed (${cases.length} cases).`);
