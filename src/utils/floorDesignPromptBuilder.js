import { formatExportDate } from './exportShared.js';
import { buildFloorDesignLayoutModel } from './floorDesignLayoutModel.js';
import { normalizeCategory, getCategoryVisual, CATEGORIES } from './constants.js';

export const FLOOR_DESIGN_PROMPT_REQUIRED_PHRASES = [
  'preserve exact table layout and relative positions from the attached reference image',
  'keep all names close to their corresponding seat dots',
  'do not invent, remove, or rename guests',
  'A4 portrait wedding seating chart',
  'watercolor blush rose floral corners',
  'elegant gold typography and ribbon',
];

export function buildFloorDesignPromptFileName(date = new Date()) {
  return `婚禮桌次AI生成提示詞_${formatExportDate(date)}.txt`;
}

export function buildFloorDesignPrompt(state, layoutModel, options = {}) {
  const coupleName = options.coupleName ?? 'Jeremy & Yuri';
  const weddingDate = options.weddingDate ?? '2026-06-05';
  const totalTables = layoutModel.tables.length;
  const occupiedTables = layoutModel.tables.filter(t => t.occupancy > 0);
  const emptyTables = layoutModel.tables.filter(t => t.occupancy === 0);
  const totalGuests = layoutModel.tables.reduce((sum, t) => sum + t.occupancy, 0);
  const gridDescription = buildGridDescription(layoutModel);
  const tableSummary = buildTableSummary(layoutModel);
  const categoryLegend = buildCategoryLegend(state);

  return [
    // --- 1. Goal ---
    `Create an A4 portrait wedding seating chart for ${coupleName}.`,
    '',

    // --- 2. Layout reference ---
    'Use the attached seating chart image as the layout reference.',
    ...FLOOR_DESIGN_PROMPT_REQUIRED_PHRASES.map(phrase => `- ${phrase}`),
    'Preserve the exact relative table positions and overall proportions from the reference.',
    'Do not rearrange tables into a new grid or move individual tables.',
    '',

    // --- 3. Visual style ---
    '## Visual Style',
    '',
    'Overall aesthetic: elegant watercolor wedding stationery.',
    '- Background: warm ivory / cream paper texture.',
    '- Corners: soft watercolor blush-pink rose bouquets with green foliage at all four corners. Petals semi-transparent, hand-painted feel.',
    '- Typography: gold (#b8964e) elegant script for couple name; clean serif or sans-serif for Chinese text.',
    '',

    // --- 4. Header area ---
    '## Header (top ~25% of page)',
    '',
    `- Couple name "${coupleName}" in large gold decorative script, centered, with a small heart or flourish.`,
    '- Below: "婚禮桌次位置圖" in medium gold Chinese text.',
    '- Below: "WEDDING SEATING CHART" in small gold English caps.',
    `- Info line: "列印日期：${weddingDate}｜共${totalTables}桌｜實際人數：${totalGuests}位"`,
    '- Gold ribbon banner reading "主桌 / 舞台" with decorative ribbon tails, placed above the main table.',
    '',

    // --- 5. Table rendering ---
    '## Table Rendering',
    '',
    `- Each table is a round circle with ${layoutModel.tables[0]?.capacity ?? 10} seat dots evenly distributed around its circumference.`,
    '- Seat dots are small circles (filled with category color when occupied, empty outline when unoccupied).',
    '- Table number and occupancy (e.g. "2桌 3/10") shown in the center of each circle.',
    '- The main table (1桌) is slightly larger with a decorative floral medallion in its center.',
    '',

    // --- 6. Name labels ---
    '## Guest Name Labels',
    '',
    '- Each occupied seat has a small rounded-rectangle label with the guest name placed right next to its seat dot.',
    '- Labels should be positioned radially outward from the table center, close to the dot with comfortable spacing.',
    '- Label border color matches the guest category color.',
    '- Text must be legible (minimum ~6pt equivalent), no overlapping between adjacent labels.',
    '- Do not move names into side lists. Do not create long connector lines.',
    '- Do not invent, remove, or rename any guest.',
    '- Unassigned guests must remain in the exported guest list only.',
    '',

    // --- 7. Category legend ---
    '## Category Color Legend (bottom of chart)',
    '',
    categoryLegend,
    '',

    // --- 8. Layout grid ---
    '## Table Layout',
    '',
    gridDescription,
    '',
    tableSummary,
    '',

    // --- 9. Empty tables ---
    ...(emptyTables.length > 0 ? [
      `Empty tables (show circle with seat dots but no name labels): ${emptyTables.map(t => t.label || t.id).join(', ')}.`,
      '',
    ] : []),

    // --- 10. Chinese reinforcement ---
    '---',
    '中文補充：',
    '1. 請完全依照附件圖片的桌位相對位置重畫，不可自行重新排列。',
    '2. 每位賓客姓名必須貼近對應的座位點，標籤不可互相重疊。',
    '3. 不可新增、刪除或更改任何賓客姓名。',
    '4. 空桌仍需畫出圓桌與座位點，但不需姓名標籤。',
    '5. 整體風格須為水彩花卉婚禮文具風，配色溫暖優雅。',
  ].join('\n');
}

export function buildFloorDesignPromptExport(state, options = {}) {
  const date = options.date ?? new Date();
  const layoutModel = options.layoutModel ?? buildFloorDesignLayoutModel(
    state,
    options.floorDesign ?? {}
  );

  return {
    prompt: buildFloorDesignPrompt(state, layoutModel, options),
    layoutModel,
    layoutSignature: layoutModel.layoutSignature,
    fileName: buildFloorDesignPromptFileName(date),
  };
}

function buildGridDescription(layoutModel) {
  if (!layoutModel.tables.length) {
    return 'No tables present.';
  }

  // Determine approximate grid shape from relative positions
  const tables = layoutModel.tables;
  const mainTable = tables.find(t => {
    const label = String(t.label ?? '').trim();
    return label === '1桌' || label === '主桌' || label.includes('主桌');
  });

  const regularTables = tables.filter(t => t !== mainTable);

  // Count unique rows and columns from print positions
  const yPositions = [...new Set(regularTables.map(t =>
    Math.round(t.printPosition?.centerY ?? t.sourcePosition?.centerY ?? 0)
  ))].sort((a, b) => a - b);
  const xPositions = [...new Set(regularTables.map(t =>
    Math.round(t.printPosition?.centerX ?? t.sourcePosition?.centerX ?? 0)
  ))].sort((a, b) => a - b);

  // Group by rows (with tolerance)
  const rows = groupByProximity(regularTables.map(t =>
    t.printPosition?.centerY ?? t.sourcePosition?.centerY ?? 0
  ), 5);
  const cols = groupByProximity(regularTables.map(t =>
    t.printPosition?.centerX ?? t.sourcePosition?.centerX ?? 0
  ), 5);

  const lines = [];
  if (mainTable) {
    lines.push(`- Main table (${mainTable.label || '1桌'}) is centered at the top, below the stage ribbon.`);
  }
  lines.push(`- ${regularTables.length} regular tables arranged in approximately ${rows} rows × ${cols} columns.`);
  lines.push('- See the attached image for exact positions.');

  return lines.join('\n');
}

function groupByProximity(values, tolerance) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  let groups = 1;
  let lastValue = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - lastValue > tolerance) {
      groups++;
      lastValue = sorted[i];
    }
  }
  return groups;
}

function buildTableSummary(layoutModel) {
  if (!layoutModel.tables.length) {
    return '- No tables currently assigned.';
  }

  const occupiedTables = layoutModel.tables.filter(t => t.occupancy > 0);

  if (!occupiedTables.length) {
    return '- All tables are currently empty.';
  }

  return occupiedTables.map(table => {
    const posXPct = percent(table.printPosition?.centerX ?? table.sourcePosition?.centerX ?? 0, layoutModel.page?.width ?? 210);
    const posYPct = percent(table.printPosition?.centerY ?? table.sourcePosition?.centerY ?? 0, layoutModel.page?.height ?? 297);
    const seats = table.seats
      .filter(seat => !seat.isEmpty)
      .map(seat => {
        const catLabel = seat.categoryVisual?.label
          ? ` [${seat.categoryVisual.label}]`
          : '';
        return `${seat.seatNumber}. ${seat.guestName}${catLabel}`;
      })
      .join('; ');

    return [
      `- ${table.label || table.id} (≈${posXPct}% x, ${posYPct}% y), ${table.occupancy}/${table.capacity} seats:`,
      `  ${seats}`,
    ].join('\n');
  }).join('\n');
}

function buildCategoryLegend(state) {
  const guests = Array.isArray(state?.guests) ? state.guests : [];
  const usedCategories = new Set(
    guests.map(g => normalizeCategory(g.category))
  );

  const legendItems = CATEGORIES
    .filter(cat => usedCategories.has(cat.id))
    .map(cat => {
      const visual = getCategoryVisual(cat.id);
      return `● ${cat.label} (${visual.printColor})`;
    });

  if (!legendItems.length) {
    return 'No category legend needed (no guests assigned).';
  }

  return `Display a color legend at the bottom with small colored dots:\n${legendItems.join('  |  ')}`;
}

function percent(value, total) {
  if (!total) return 0;
  return Number(((value / total) * 100).toFixed(1));
}
