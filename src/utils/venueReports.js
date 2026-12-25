/**
 * The two lists a venue needs: who sits where (招待版) and how many seats and special
 * meals each table takes (餐廳版). Both are read from the tables' seat lists, so the
 * totals always add up to the guest list.
 */
export const UNASSIGNED_TABLE_LABEL = '未分配';

// What people write when a guest needs nothing special.
const ORDINARY_DIETS = new Set(['', '無', '無特殊需求', '沒有', '一般', '葷', '葷食', '-', '—', 'na', 'n/a']);

const nameCollator = new Intl.Collator('zh-Hant', { numeric: true });

export function isWeddingEvent(eventType) {
  return !eventType || eventType === 'wedding';
}

export function getSpecialDiet(guest) {
  const diet = String(guest?.diet ?? '').trim();
  return ORDINARY_DIETS.has(diet.toLowerCase()) ? '' : diet;
}

/** Event name, date and venue as printed; absent values are empty strings. */
export function getReportHeading(event) {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(event?.eventDate ?? '') ?? [];
  return {
    name: String(event?.name ?? '').trim(),
    date: year ? `${year}年${Number(month)}月${Number(day)}日` : '',
    venue: String(event?.venueName ?? '').trim(),
  };
}

function groupByTable(state) {
  const guestById = new Map((state?.guests ?? []).map(guest => [guest.id, guest]));
  const seated = new Set();
  const tables = (state?.tables ?? []).map(table => {
    const guests = (table.guestIds ?? [])
      .filter(id => guestById.has(id) && !seated.has(id))
      .map(id => {
        seated.add(id);
        return guestById.get(id);
      });
    return { id: table.id, label: table.label, guests };
  });

  return { tables, unassigned: (state?.guests ?? []).filter(guest => !seated.has(guest.id)) };
}

/** Every guest sorted by name, for looking someone up at the door. */
export function buildSeatingDirectory(state) {
  const { tables, unassigned } = groupByTable(state);
  const rows = [
    ...tables.flatMap(table => table.guests.map(guest => ({ guest, tableLabel: table.label, assigned: true }))),
    ...unassigned.map(guest => ({ guest, tableLabel: UNASSIGNED_TABLE_LABEL, assigned: false })),
  ]
    .map(({ guest, tableLabel, assigned }) => ({ id: guest.id, name: guest.name, tableLabel, assigned }))
    .sort((a, b) => nameCollator.compare(a.name, b.name) || nameCollator.compare(a.tableLabel, b.tableLabel));

  return { rows, total: rows.length, unassignedCount: unassigned.length };
}

function summarizeDiets(guests) {
  const byDiet = new Map();
  guests.forEach(guest => {
    const diet = getSpecialDiet(guest);
    if (!diet) return;
    byDiet.set(diet, [...(byDiet.get(diet) ?? []), guest.name]);
  });
  const diets = Array.from(byDiet, ([label, names]) => ({ label, count: names.length, names }))
    .sort((a, b) => b.count - a.count || nameCollator.compare(a.label, b.label));

  return {
    headcount: guests.length,
    specialCount: diets.reduce((sum, diet) => sum + diet.count, 0),
    diets,
  };
}

/** Headcount and special meals per table, for the kitchen. */
export function buildCateringSummary(state) {
  const { tables, unassigned } = groupByTable(state);
  const all = summarizeDiets(state?.guests ?? []);

  return {
    tables: tables.map(table => ({ id: table.id, label: table.label, ...summarizeDiets(table.guests) })),
    unassigned: summarizeDiets(unassigned),
    totals: {
      guests: all.headcount,
      seated: all.headcount - unassigned.length,
      unassigned: unassigned.length,
      tables: tables.filter(table => table.guests.length > 0).length,
      special: all.specialCount,
      diets: all.diets,
    },
  };
}

export function formatDietCounts(diets) {
  return diets.map(diet => `${diet.label} ${diet.count}`).join('、');
}

/** Extra worksheets for the Excel export, as arrays of rows. */
export function buildVenueSheets(state, event) {
  const heading = getReportHeading(event);
  const headingRows = [
    ['活動', heading.name],
    ...(heading.date ? [['日期', heading.date]] : []),
    ...(heading.venue ? [['場地', heading.venue]] : []),
    [],
  ];
  const directory = buildSeatingDirectory(state);
  const catering = buildCateringSummary(state);
  const tableRow = (label, group) => [label, group.headcount, group.specialCount, formatDietCounts(group.diets)];
  const { totals } = catering;

  return [
    {
      name: '招待版',
      rows: [
        ...headingRows,
        ['姓名', '桌次'],
        ...directory.rows.map(row => [row.name, row.tableLabel]),
        [],
        ['總人數', directory.total],
        ['未分配', directory.unassignedCount],
      ],
    },
    {
      name: '餐廳版',
      rows: [
        ...headingRows,
        ['桌次', '人數', '特殊飲食人數', '飲食明細'],
        ...catering.tables.map(table => tableRow(table.label, table)),
        ...(totals.unassigned > 0 ? [tableRow(UNASSIGNED_TABLE_LABEL, catering.unassigned)] : []),
        ['合計', totals.guests, totals.special, formatDietCounts(totals.diets)],
        [],
        ['飲食', '人數', '姓名（桌次）'],
        ...totals.diets.map(diet => [
          diet.label,
          diet.count,
          directory.rows
            .filter(row => getSpecialDiet(state.guests.find(guest => guest.id === row.id)) === diet.label)
            .map(row => `${row.name}（${row.tableLabel}）`)
            .join('、'),
        ]),
      ],
    },
  ];
}
