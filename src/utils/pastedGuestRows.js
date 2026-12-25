import { normalizeSheetGuestRows } from './googleSheetsRows.js';

export const PASTE_IMPORT_COLUMNS = [
  {
    key: 'name',
    label: '姓名',
    required: true,
    description: '賓客或家庭代表姓名；重複匯入時會用姓名更新同一筆來源，空白欄位保留原資料。',
  },
  {
    key: 'category',
    label: '關係分類',
    required: true,
    description: '例如新郎親友、新娘親友、共同朋友、同事；也可以填自訂分類。',
  },
  {
    key: 'tableLabel',
    label: '桌次(可留空白)',
    required: false,
    description: '可填 1、1桌、第1桌；空白會先保留在未分配。',
  },
  {
    key: 'headcount',
    label: '人數',
    required: false,
    description: '同行總人數；新賓客空白以 1 位處理，既有賓客空白則維持原人數。',
  },
  {
    key: 'diet',
    label: '飲食',
    required: false,
    description: '素食、過敏等需求，僅套用到該列主賓（同行者不自動套用，既有同行者保留各自的飲食）；空白或沒有這一欄時保留原資料。',
  },
];

const DEFAULT_COLUMN_KEYS = PASTE_IMPORT_COLUMNS.map(column => column.key);

const HEADER_ALIASES = {
  name: ['姓名', '名字', '賓客', '賓客姓名', 'name', 'guest', 'guestname'],
  category: ['關係分類', '分類', '關係', '親友分類', 'category', 'relationship'],
  tableLabel: ['桌次', '桌次(可留空白)', '桌次可留空白', '桌號', '指定桌次', 'table', 'tablelabel'],
  headcount: ['人數', '位數', '出席人數', '同行人數', 'headcount', 'count', 'attendees'],
  diet: ['飲食', '飲食需求', '飲食習慣', '餐食需求', '葷素', 'diet', 'meal'],
};

const KEY_TO_ROW_FIELD = {
  name: 'name',
  category: 'category',
  tableLabel: 'tableLabel',
  headcount: 'headcount',
  diet: 'diet',
};

export function createBlankDraftGuestRow() {
  return {
    name: '',
    category: '',
    tableLabel: '',
    headcount: '',
    diet: '',
  };
}

function toDraftGuestRow(row) {
  return {
    name: String(row?.name ?? '').trim(),
    category: String(row?.category ?? '').trim(),
    tableLabel: String(row?.tableLabel ?? '').trim(),
    headcount: String(row?.headcount ?? '').trim(),
    diet: String(row?.diet ?? '').trim(),
  };
}

function normalizeHeaderToken(value) {
  return String(value ?? '')
    .trim()
    .replace(/[\s_()（）:：-]+/g, '')
    .toLowerCase();
}

function getHeaderKey(value) {
  const token = normalizeHeaderToken(value);
  if (!token) return null;

  return Object.entries(HEADER_ALIASES)
    .find(([, aliases]) => aliases.some(alias => normalizeHeaderToken(alias) === token))?.[0] ?? null;
}

// A cell that starts with a quote and ends with one right before a delimiter or a
// line break is quoted, and may hold both. Any other quote is ordinary text.
function readQuotedCell(text, start, delimiter) {
  let value = '';
  for (let index = start + 1; index < text.length; index += 1) {
    if (text[index] !== '"') {
      value += text[index];
    } else if (text[index + 1] === '"') {
      value += '"';
      index += 1;
    } else {
      let end = index + 1;
      while (text[end] === ' ') end += 1;
      const closesCell = end >= text.length || text[end] === delimiter || text[end] === '\n';
      return closesCell ? { value, end } : null;
    }
  }
  return null;
}

function splitRows(text, delimiter) {
  const rows = [[]];
  let index = 0;

  while (index <= text.length) {
    let start = index;
    while (text[start] === ' ') start += 1;
    const quoted = text[start] === '"' ? readQuotedCell(text, start, delimiter) : null;
    let end = quoted?.end ?? index;
    while (end < text.length && text[end] !== delimiter && text[end] !== '\n') end += 1;

    const value = quoted ? quoted.value : text.slice(index, end);
    rows[rows.length - 1].push(value.replace(/\s*\n\s*/g, ' ').trim());
    if (text[end] === '\n') rows.push([]);
    index = end + 1;
  }

  return rows;
}

function detectDelimiter(text) {
  const value = String(text ?? '');
  if (value.includes('\t')) return '\t';
  return ',';
}

function parseRows(text) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  return splitRows(normalized, detectDelimiter(normalized))
    .filter(cells => cells.some(Boolean));
}

function detectHeader(cells) {
  const headerKeys = cells.map(getHeaderKey);
  const recognizedCount = headerKeys.filter(Boolean).length;
  return {
    hasHeader: Boolean(headerKeys.includes('name') || recognizedCount >= 2),
    headerKeys,
  };
}

function mapCellsToRow(cells, header) {
  const row = {};

  if (header.hasHeader) {
    header.headerKeys.forEach((key, index) => {
      if (!key) return;
      row[KEY_TO_ROW_FIELD[key]] = cells[index] ?? '';
    });
    return row;
  }

  DEFAULT_COLUMN_KEYS.forEach((key, index) => {
    row[KEY_TO_ROW_FIELD[key]] = cells[index] ?? '';
  });
  return row;
}

export function parsePastedGuestRows(text) {
  const rawRows = parseRows(text);
  if (rawRows.length === 0) {
    return {
      draftRows: [],
      rows: [],
      hasHeader: false,
      sourceRowCount: 0,
      skippedBlankRows: 0,
    };
  }

  const header = detectHeader(rawRows[0]);
  const dataRows = header.hasHeader ? rawRows.slice(1) : rawRows;
  const mappedRows = dataRows.map(cells => mapCellsToRow(cells, header));
  const draftRows = mappedRows.map(toDraftGuestRow);
  const rows = normalizePastedGuestDraftRows(draftRows);

  return {
    draftRows,
    rows,
    hasHeader: header.hasHeader,
    sourceRowCount: draftRows.length,
    skippedBlankRows: draftRows.length - rows.length,
  };
}

export function normalizePastedGuestDraftRows(draftRows) {
  return normalizeSheetGuestRows(
    (draftRows ?? []).map(row => ({
      name: row?.name,
      category: row?.category,
      tableLabel: row?.tableLabel,
      headcount: row?.headcount,
      diet: row?.diet,
    }))
  );
}
