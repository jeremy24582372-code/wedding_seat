import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAX_VENUE_LABEL_FONT_SIZE } from '../src/utils/constants.js';
import { buildFloorDesignSvgExport } from '../src/utils/floorDesignImageExport.js';
import { buildWeddingFloorPrintHTML } from '../src/utils/floorPrintHTMLBuilder.js';

const SVG_ALLOWED_NAMED_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

function guest(id, name, category, tableId = null) {
  return {
    id,
    name,
    category,
    diet: '',
    source: 'manual',
    tableId,
    partyId: null,
    partyRole: 'primary',
  };
}

function table(id, label, guestIds = [], type = 'round', overrides = {}) {
  return {
    id,
    label,
    seats: 10,
    guestIds,
    type,
    ...overrides,
  };
}

const EDITED_CUSTOM_SHAPE = {
  version: 1,
  surface: {
    points: [
      { x: 130, y: 34 },
      { x: 232, y: 112 },
      { x: 190, y: 232 },
      { x: 70, y: 210 },
      { x: 30, y: 96 },
    ],
  },
  seatPath: {
    points: [
      { x: 130, y: 34 },
      { x: 232, y: 112 },
      { x: 190, y: 232 },
      { x: 70, y: 210 },
      { x: 30, y: 96 },
    ],
  },
  seatOffset: 36,
};
const EDITED_VENUE_CUSTOM_SHAPE = {
  version: 1,
  points: [
    { x: 8, y: 10 },
    { x: 66, y: 8 },
    { x: 96, y: 45 },
    { x: 70, y: 92 },
    { x: 16, y: 82 },
  ],
};


const exportState = {
  guests: [
    guest('g-main-1', '主桌貴賓', '新郎親友', 'main'),
    guest('g-main-2', '新人家人', '新娘親友', 'main'),
    guest('g-1-1', '一桌賓客', '新郎親友', 't1'),
    guest('g-2-1', '共同好友', '共同朋友', 't10'),
    guest('g-2-2', '林同事', '同事', 't10'),
    guest('g-3-1', '自訂貴賓<&">', '長輩貴賓', 't2'),
    guest('g-unassigned', '未分配測試', '其他', null),
  ],
  tables: [
    table('t10', '10桌', ['g-2-1', 'g-2-2']),
    table('main', '主桌', ['g-main-1', 'g-main-2']),
    table('t1', '1桌', ['g-1-1']),
    table('t2', '2桌', ['g-3-1']),
  ],
  tablePositions: {
    t10: { x: 1420, y: 360 },
    main: { x: 280, y: 1200 },
    t1: { x: 760, y: 1100 },
    t2: { x: 1040, y: 1960 },
  },
  unassignedGuestIds: ['g-unassigned'],
  partyRows: [
    {
      id: 'p-main',
      sourceName: '主桌貴賓',
      category: '新郎親友',
      tableLabel: '主桌',
      headcount: 1,
      guestIds: ['g-main-1'],
      source: 'manual',
    },
  ],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
  lastSaved: '2026-06-10T08:00:00.000Z',
};

function countMatches(source, pattern) {
  return source.match(pattern)?.length ?? 0;
}

function sorted(values) {
  return [...values].sort((a, b) => String(a).localeCompare(String(b)));
}

function assertNoUnknownSvgNamedEntities(svg) {
  const names = [...svg.matchAll(/&([A-Za-z][A-Za-z0-9.-]*);/g)].map(match => match[1]);
  const unknownNames = names.filter(name => !SVG_ALLOWED_NAMED_ENTITIES.has(name));

  assert.deepEqual(
    unknownNames,
    [],
    `Standalone SVG must not contain undefined XML named entities: ${unknownNames.join(', ')}`
  );
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertAlmostEqual(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) <= 0.001,
    `${message}: expected ${expected}, got ${actual}`
  );
}

function extractVenueBlock(source, id) {
  const blocks = source.match(/<g class="wfp-design-venue-element[\s\S]*?<\/g>/g) ?? [];
  const block = blocks.find(item => item.includes(`data-venue-id="${id}"`));
  assert.ok(block, `Expected venue block for ${id}`);
  return block;
}

function parseViewBox(svg) {
  const match = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  assert.ok(match, 'SVG must expose a numeric viewBox');

  return {
    width: Number(match[1]),
    height: Number(match[2]),
  };
}

function assertAspectRatio(actualWidth, actualHeight, expectedWidth, expectedHeight, label) {
  assert.ok(
    Math.abs(actualWidth / actualHeight - expectedWidth / expectedHeight) <= 0.00002,
    `${label} aspect ratio must match canvas`
  );
}

function formatSvgNumber(value) {
  return Number(value ?? 0).toFixed(3).replace(/\.?0+$/u, '');
}

function parsePathNumbers(svg, className, guestId) {
  const number = '(-?\\d+(?:\\.\\d+)?)';
  const pattern = new RegExp(
    `<path class="${className}\\b[^"]*"\\s+data-guest-id="${escapeRegExp(guestId)}"\\s+d="M\\s+${number}\\s+${number}\\s+L\\s+${number}\\s+${number}(?:\\s+L\\s+${number}\\s+${number}\\s+Z)?"/>`
  );
  const match = svg.match(pattern);

  assert.ok(match, `${className} path must render for ${guestId}`);

  return match.slice(1).filter(Boolean).map(Number);
}

function nearlyEqual(actual, expected, tolerance = 0.004) {
  return Math.abs(actual - expected) <= tolerance;
}

function between(value, min, max, tolerance = 0.004) {
  return value >= min - tolerance && value <= max + tolerance;
}

function assertConnectorStartsOnRoundedLabel(label) {
  const radius = Number(label.cornerRadius ?? 0);
  const box = label.labelBox;
  const point = {
    x: label.connector.fromX,
    y: label.connector.fromY,
  };
  const minX = box.x;
  const minY = box.y;
  const maxX = box.x + box.width;
  const maxY = box.y + box.height;
  const leftArcX = minX + radius;
  const rightArcX = maxX - radius;
  const topArcY = minY + radius;
  const bottomArcY = maxY - radius;
  const onStraightEdge =
    (nearlyEqual(point.y, minY) && between(point.x, leftArcX, rightArcX)) ||
    (nearlyEqual(point.y, maxY) && between(point.x, leftArcX, rightArcX)) ||
    (nearlyEqual(point.x, minX) && between(point.y, topArcY, bottomArcY)) ||
    (nearlyEqual(point.x, maxX) && between(point.y, topArcY, bottomArcY));
  const cornerCenters = [
    { x: leftArcX, y: topArcY, xMin: minX, xMax: leftArcX, yMin: minY, yMax: topArcY },
    { x: rightArcX, y: topArcY, xMin: rightArcX, xMax: maxX, yMin: minY, yMax: topArcY },
    { x: rightArcX, y: bottomArcY, xMin: rightArcX, xMax: maxX, yMin: bottomArcY, yMax: maxY },
    { x: leftArcX, y: bottomArcY, xMin: minX, xMax: leftArcX, yMin: bottomArcY, yMax: maxY },
  ];
  const onCornerArc = cornerCenters.some(center =>
    between(point.x, center.xMin, center.xMax) &&
    between(point.y, center.yMin, center.yMax) &&
    nearlyEqual(Math.hypot(point.x - center.x, point.y - center.y), radius)
  );
  const startsAtInvisibleBoxCorner =
    (nearlyEqual(point.x, minX) || nearlyEqual(point.x, maxX)) &&
    (nearlyEqual(point.y, minY) || nearlyEqual(point.y, maxY));

  assert.ok(radius > 0, `${label.guestName} label must expose a positive rounded border radius`);
  assert.ok(
    onStraightEdge || onCornerArc,
    `${label.guestName} connector must start on the visible rounded label border`
  );
  assert.equal(
    startsAtInvisibleBoxCorner,
    false,
    `${label.guestName} connector must not start from an invisible label bbox corner`
  );
}

function checkSvgExportContract() {
  const artifact = buildFloorDesignSvgExport(exportState, {
    date: new Date(2026, 5, 10),
  });
  const { svg, layoutModel } = artifact;
  const occupiedGuestIds = layoutModel.tables
    .flatMap(tableLayout => tableLayout.seats)
    .filter(seat => !seat.isEmpty)
    .map(seat => seat.guestId);
  const labelGuestIds = layoutModel.tables
    .flatMap(tableLayout => tableLayout.seatLabels)
    .map(label => label.guestId);
  const expectedConnectorCount = layoutModel.tables.reduce(
    (sum, tableLayout) => sum + tableLayout.seatLabels.filter(label => label.connector.length > 0.01).length,
    0
  );

  assert.equal(artifact.fileNames.png, '婚禮桌次設計圖_2026-06-10.png');
  assert.equal(artifact.fileNames.svg, '婚禮桌次設計圖_2026-06-10.svg');
  assert.equal(artifact.layoutSignature, layoutModel.layoutSignature);
  assert.deepEqual(
    layoutModel.tables.map(tableLayout => tableLayout.id),
    ['t10', 'main', 't1', 't2'],
    'SVG export must preserve source table order and must not sort into a fixed grid'
  );
  assert.ok(
    layoutModel.tables.every(tableLayout => tableLayout.positionSource === 'stored'),
    'Stored tablePositions must be the SVG export source of truth'
  );
  assert.equal(layoutModel.contentFrame.y, 68, 'Default portrait design content frame must retain the compact header rhythm');
  assert.ok(
    layoutModel.contentFrame.y + layoutModel.contentFrame.height <= layoutModel.page.height,
    'Design content frame must stay inside the dynamic export page'
  );
  assert.equal(layoutModel.positionTransform.scaleX, layoutModel.positionTransform.scaleY);
  assert.ok(
    layoutModel.tables.every(table => table.printPosition.radius === layoutModel.tables[0].printPosition.radius),
    'SVG export must keep a fixed table size across all source-position tables'
  );

  assert.match(svg, /class="wfp-design-svg"/);
  const viewBox = parseViewBox(svg);
  assertAlmostEqual(viewBox.width, layoutModel.page.width, 'SVG viewBox width must come from the layout page');
  assertAlmostEqual(viewBox.height, layoutModel.page.height, 'SVG viewBox height must come from the layout page');
  assertAspectRatio(viewBox.width, viewBox.height, layoutModel.sourceCanvas.width, layoutModel.sourceCanvas.height, 'SVG viewBox');
  assert.doesNotMatch(svg, /viewBox="0 0 210 297"/);
  assert.ok(
    svg.includes(`data-layout-signature="${layoutModel.layoutSignature}"`),
    'SVG export must embed the source-position layout signature'
  );
  assert.match(svg, /class="wfp-design-couple-name wfp-design-couple-name--groom"[\s\S]*?>Jeremy<\/text>/);
  assert.match(svg, /class="wfp-design-couple-name wfp-design-couple-name--bride"[\s\S]*?>Yuri<\/text>/);
  assert.doesNotMatch(svg, /&#9829;/, 'The heart is supplied by the reference background artwork');
  assertNoUnknownSvgNamedEntities(svg);
  assert.doesNotMatch(svg, /aria-label="舞台"/, 'SVG export must not render a stage accessibility label');
  assert.doesNotMatch(svg, />舞台</, 'SVG export must not render visible stage text');
  assert.doesNotMatch(svg, /主桌\s*\/\s*舞台/, 'SVG export must not include legacy stage copy');
  assert.match(svg, /\.wfp-design-couple\s*\{[\s\S]*?font-size: calc\(15\.6px \* var\(--wfp-page-scale, 1\)\);/, 'Couple heading must stay compact');
  assert.match(svg, /\.wfp-design-title\s*\{[\s\S]*?font-size: calc\(7\.52px \* var\(--wfp-page-scale, 1\)\);/, 'Chinese title must stay compact');
  assert.match(svg, /\.wfp-design-meta\s*\{[\s\S]*?font-size: calc\(4\.6px \* var\(--wfp-page-scale, 1\)\);/, 'Export metadata must stay compact');
  assert.doesNotMatch(svg, /WEDDING SEATING CHART/, 'Removed English subtitle must not return');
  assert.doesNotMatch(svg, /wfp-design-stage/, 'SVG export must not include stage CSS selectors');
  assert.match(svg, /font-size: 3\.2px;/, 'Regular table labels must stay compact');
  assert.match(svg, /\.wfp-design-legend-title\s*\{[\s\S]*?font-size: calc\(5px \* var\(--wfp-page-scale, 1\)\);/, 'Legend title must stay compact');
  assert.match(svg, /\.wfp-design-legend-text\s*\{[\s\S]*?font-size: calc\(3\.8px \* var\(--wfp-page-scale, 1\)\);/, 'Legend item text must stay compact');
  assert.equal(
    countMatches(svg, /class="wfp-design-background-image\b/g),
    1,
    'SVG export must render one full-page reference background image'
  );
  assert.match(
    svg,
    /data-background-image="OUTPUT\.png"[\s\S]*?href="\/floor-design-background\/OUTPUT\.png"/,
    'SVG export must use the canonical full-page background asset'
  );
  assert.doesNotMatch(svg, /class="wfp-design-corner-photo\b/, 'Legacy corner-photo composition must not return');
  assert.doesNotMatch(svg, /class="wfp-design-floral\b/, 'Hand-drawn SVG floral corners must not return');
  assert.match(svg, /class="wfp-design-legend-list" data-layout="single-row" transform="translate\([\d.]+ [\d.]+\)"/, 'Legend list must stay below the dynamic content frame in one row');
  assert.equal(
    countMatches(svg, /class="wfp-design-legend-item(?: wfp-design-legend-item--unused)?" transform="translate\([^"]+ 0\)"/g),
    artifact.legendItems.length,
    'Every SVG legend item must stay on the same row'
  );
  assert.doesNotMatch(svg, /--wfp-label-font-size:[^;"']+pt/, 'Seat labels must not emit pt units inside the SVG viewBox');
  assert.match(svg, /--wfp-label-font-size:2\.\d+px/, 'Seat labels must render at compact SVG user-unit size');
  assert.match(svg, /font-size="2\.\d+"/, 'Seat label text must include a compact presentation fallback');
  assert.match(svg, /座位圖例/);
  assert.equal(
    countMatches(svg, /class="wfp-design-table wfp-design-table--main\b[^"]*"/g),
    1,
    'Only the explicit main table should use main table styling'
  );
  assert.match(
    svg,
    /class="wfp-design-table wfp-design-table--regular\b[^"]*"[\s\S]*?data-table-id="t1"[\s\S]*?data-table-label="1桌"/,
    '1桌 must use regular styling when an explicit 主桌 exists'
  );
  assert.match(svg, /長輩貴賓/);
  assert.match(svg, /自訂貴賓/);
  assert.match(svg, /&lt;&amp;&quot;&gt;/);
  assert.doesNotMatch(svg, /自訂貴賓<&">/);
  assert.doesNotMatch(svg, /viewBox="0 0 1850 2400"/);
  assert.doesNotMatch(svg, /wfp-detail-reference/);
  assert.doesNotMatch(svg, /完整座位標註見第/);
  assert.doesNotMatch(svg, /wfp-page--detail/);

  assert.equal(
    countMatches(svg, /class="wfp-seat-label\b/g),
    occupiedGuestIds.length,
    'SVG export must render one name label per occupied guest'
  );
  assert.equal(
    countMatches(svg, /class="wfp-seat-connector\b/g),
    expectedConnectorCount,
    'SVG export must render only nearby micro-leaders'
  );
  assert.equal(
    countMatches(svg, /class="wfp-seat-dot\b/g),
    layoutModel.tables.length * 10,
    'SVG export must render all empty and occupied seat dots'
  );
  assert.equal(
    countMatches(svg, /class="wfp-seat-dot__outer"/g),
    occupiedGuestIds.length,
    'Occupied seat dots must render a ring instead of a single filled disk'
  );
  assert.equal(
    countMatches(svg, /class="wfp-seat-dot__inner"/g),
    occupiedGuestIds.length,
    'Occupied seat dots must render a smaller inner dot'
  );
  assert.equal(
    countMatches(svg, /class="wfp-seat-dot wfp-seat-dot--empty"/g),
    layoutModel.tables.length * 10 - occupiedGuestIds.length,
    'Empty seat dots must remain visually distinct from occupied ring dots'
  );
  assert.deepEqual(
    sorted(labelGuestIds),
    sorted(occupiedGuestIds),
    'SVG canonical labels must match occupied guest IDs'
  );
  layoutModel.tables.flatMap(tableLayout => tableLayout.seatLabels).forEach(label => {
    assert.ok(label.distance.withinLimit, `${label.guestName} label must stay near its seat dot`);
    assert.ok(label.connector.length <= label.distance.connectorMax, `${label.guestName} connector must not become long`);

    if (label.connector.length > 0.01) {
      const connectorPoints = parsePathNumbers(svg, 'wfp-seat-connector', label.guestId);
      const arrowPoints = parsePathNumbers(svg, 'wfp-seat-arrow', label.guestId);

      assertAlmostEqual(connectorPoints[0], label.connector.fromX, `${label.guestName} connector must start at label edge X`);
      assertAlmostEqual(connectorPoints[1], label.connector.fromY, `${label.guestName} connector must start at label edge Y`);
      assertAlmostEqual(arrowPoints[2], label.connector.toX, `${label.guestName} arrow tip must end at seat edge X`);
      assertAlmostEqual(arrowPoints[3], label.connector.toY, `${label.guestName} arrow tip must end at seat edge Y`);
      assertConnectorStartsOnRoundedLabel(label);
    }
  });

  return artifact;
}

function checkCanvasSizeSyncedArtifacts() {
  const fixtures = [
    { width: 1850, height: 2400 },
    { width: 2560, height: 1440 },
    { width: 2400, height: 2400 },
  ];

  fixtures.forEach(({ width, height }) => {
    const artifact = buildFloorDesignSvgExport(exportState, {
      date: new Date(2026, 5, 10),
      floorDesign: {
        canvasWidth: width,
        canvasHeight: height,
      },
    });
    const viewBox = parseViewBox(artifact.svg);
    const { layoutModel } = artifact;
    const pdfHtml = buildWeddingFloorPrintHTML(exportState, {
      date: new Date(2026, 5, 10),
      floorDesign: {
        canvasWidth: width,
        canvasHeight: height,
      },
      floorDesignLayoutModel: layoutModel,
    });
    const label = `${width}x${height}`;

    assert.equal(layoutModel.sourceCanvas.width, width, `${label} source canvas width must sync`);
    assert.equal(layoutModel.sourceCanvas.height, height, `${label} source canvas height must sync`);
    assert.equal(artifact.rasterSize.width, width, `${label} PNG raster width must equal canvas width`);
    assert.equal(artifact.rasterSize.height, height, `${label} PNG raster height must equal canvas height`);
    assertAlmostEqual(viewBox.width, layoutModel.page.width, `${label} SVG viewBox width must match layout page`);
    assertAlmostEqual(viewBox.height, layoutModel.page.height, `${label} SVG viewBox height must match layout page`);
    assertAspectRatio(viewBox.width, viewBox.height, width, height, `${label} SVG viewBox`);
    assert.match(artifact.layoutSignature, new RegExp(`canvas:${width}x${height}`));
    assert.match(artifact.layoutSignature, /page:[\d.]+x[\d.]+:(portrait|landscape)/);
    assert.ok(
      pdfHtml.includes(`data-layout-signature="${artifact.layoutSignature}"`),
      `${label} PDF HTML must embed the same design SVG signature as SVG/PNG artifact`
    );
    assert.match(
      pdfHtml,
      new RegExp(`@page wfp-floor-design-page \\{ size: ${layoutModel.page.width}mm ${layoutModel.page.height}mm; margin: 0; \\}`),
      `${label} PDF design page must use the dynamic layout page size`
    );
  });
}
function checkOneTableSvgUsesRegularStyleWithoutMain() {
  const artifact = buildFloorDesignSvgExport({
    guests: [
      guest('solo-guest', '一桌賓客', '新娘親友', 't1'),
    ],
    tables: [
      table('t1', '1桌', ['solo-guest']),
    ],
    tablePositions: {
      t1: { x: 720, y: 860 },
    },
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
  });

  assert.equal(
    countMatches(artifact.svg, /class="wfp-design-table wfp-design-table--main\b[^"]*"/g),
    0,
    '1桌 must not use main table styling when there is no explicit 主桌'
  );
  assert.match(
    artifact.svg,
    /class="wfp-design-table wfp-design-table--regular\b[^"]*"[\s\S]*?data-table-id="t1"[\s\S]*?data-table-label="1桌"/,
    '1桌 must keep the same SVG table style as other regular tables'
  );
}

function checkBackgroundImageBaseUrlOverride() {
  const artifact = buildFloorDesignSvgExport(exportState, {
    backgroundImageBaseUrl: '/wedding_seat/floor-design-background/',
  });

  assert.match(
    artifact.svg,
    /href="\/wedding_seat\/floor-design-background\/OUTPUT\.png"/,
    'SVG export must honor an explicit background image base URL'
  );
  assert.doesNotMatch(
    artifact.svg,
    /href="\/floor-design-background\/OUTPUT\.png"/,
    'Explicit background image base URL must not fall back to the root public path'
  );
}

function checkPromptExportRemoved() {
  const promptBuilderPath = new URL('../src/utils/floorDesignPromptBuilder.js', import.meta.url);
  assert.equal(
    existsSync(promptBuilderPath),
    false,
    'Removed AI prompt builder must not remain in src/utils'
  );

  const publicExportSources = [
    '../src/App.jsx',
    '../src/components/Toolbar.jsx',
    '../src/components/DashboardHome.jsx',
    '../src/hooks/useExport.js',
  ].map(sourcePath => readFileSync(new URL(sourcePath, import.meta.url), 'utf8')).join('\n');

  assert.doesNotMatch(
    publicExportSources,
    /exportFloorDesignPrompt|onExportFloorDesignPrompt|btn-export-floor-design-prompt|AI 生圖提示詞|buildFloorDesignPromptExport|copyTextToClipboard|floorDesignPromptBuilder/,
    'Public export sources must not retain the removed AI prompt export feature'
  );
}


function checkCustomCoupleNamesPropagate() {
  const coupleNames = {
    groomName: 'Alex',
    brideName: 'Mina',
  };
  const svgArtifact = buildFloorDesignSvgExport(exportState, {
    date: new Date(2026, 5, 10),
    coupleNames,
  });
  const pdfHtml = buildWeddingFloorPrintHTML(exportState, {
    date: new Date(2026, 5, 10),
    coupleNames,
    floorDesignLayoutModel: svgArtifact.layoutModel,
  });

  assert.match(svgArtifact.svg, /wfp-design-couple-name--groom"[\s\S]*?>Alex<\/text>/);
  assert.match(svgArtifact.svg, /wfp-design-couple-name--bride"[\s\S]*?>Mina<\/text>/);
  assert.match(svgArtifact.svg, /aria-label="Alex and Mina 婚禮桌次位置圖"/);
  assert.doesNotMatch(svgArtifact.svg, />Jeremy<\/text>|>Yuri<\/text>/);
  assert.match(pdfHtml, /wfp-design-couple-name--groom"[\s\S]*?>Alex<\/text>/);
  assert.match(pdfHtml, /wfp-design-couple-name--bride"[\s\S]*?>Mina<\/text>/);
  assert.match(pdfHtml, /<title>Alex &amp; Mina 婚禮桌次位置圖 - 2026-06-10<\/title>/);
  assert.doesNotMatch(pdfHtml, />Jeremy<\/text>|>Yuri<\/text>/);
}


function checkDynamicExportSpacingContract() {
  const spacingGuests = Array.from({ length: 16 }, (_, index) =>
    guest(
      `spacing-${index + 1}`,
      `桌距賓客${index + 1}`,
      index % 2 === 0 ? '新郎親友' : '新娘親友',
      index < 8 ? 'a' : 'b'
    )
  );
  const spacingState = {
    guests: spacingGuests,
    tables: [
      table('a', '2桌', spacingGuests.slice(0, 8).map(item => item.id)),
      table('b', '3桌', spacingGuests.slice(8).map(item => item.id)),
    ],
    tablePositions: {
      a: { x: 700, y: 900 },
      b: { x: 900, y: 900 },
    },
    venueElements: [
      { id: 'entry', type: 'rectangle', label: '入口', x: 440, y: 780, width: 120, height: 64 },
    ],
  };
  const tight = buildFloorDesignSvgExport(spacingState, {
    floorDesign: {
      layoutMode: 'aligned-grid',
      minHorizontalTableGapMm: 0,
      minVerticalTableGapMm: 0,
    },
  });
  const spacious = buildFloorDesignSvgExport(spacingState, {
    floorDesign: {
      layoutMode: 'aligned-grid',
      minHorizontalTableGapMm: 16,
      minVerticalTableGapMm: 0,
    },
  });

  assert.deepEqual(
    spacious.layoutModel.tables.map(item => item.sourcePosition),
    tight.layoutModel.tables.map(item => item.sourcePosition),
    'Changing export spacing must not mutate interactive canvas source positions'
  );
  assert.deepEqual(
    spacious.layoutModel.tables.map(item => item.id),
    tight.layoutModel.tables.map(item => item.id),
    'Changing export spacing must preserve interactive canvas table order'
  );
  assert.deepEqual(
    spacious.layoutModel.venueElements.map(item => item.printBox),
    tight.layoutModel.venueElements.map(item => item.printBox),
    'Changing export spacing must not move fixed venue objects in the SVG/PNG source layout'
  );
  assert.match(spacious.svg, /data-venue-id="entry"/, 'SVG source used by PNG export must include venue objects');
  assert.ok(
    spacious.layoutModel.spacingMetrics.minimumHorizontalTableGapMm >= 16,
    'SVG export must satisfy the selected horizontal table gap when A4 has enough room'
  );
  assert.equal(
    spacious.layoutModel.positionTransform.scalePxToMm,
    tight.layoutModel.positionTransform.scalePxToMm,
    'Dynamic export spacing must not change the canvas-to-print size scale'
  );
  assert.deepEqual(
    spacious.layoutModel.tables.map(item => item.printPosition.radius),
    tight.layoutModel.tables.map(item => item.printPosition.radius),
    'Dynamic export spacing must not resize tables'
  );
  assert.notDeepEqual(
    spacious.layoutModel.tables.map(item => item.printPosition),
    tight.layoutModel.tables.map(item => item.printPosition),
    'Dynamic export spacing must visibly move table centers'
  );
  assert.notEqual(
    spacious.layoutSignature,
    tight.layoutSignature,
    'Dynamic spacing must produce a distinct export layout signature'
  );
}

function checkVenueElementsAndTableTypesInVisualSvgExport() {
  const shapeState = {
    guests: [],
    tables: [
      table('long', '長桌', [], 'long', { rotation: 90 }),
      table('square', '方桌', [], 'square'),
      table('oval', '橢圓桌', [], 'oval', { rotation: 45 }),
      table('custom', '自訂桌', [], 'custom', { rotation: 30, customShape: EDITED_CUSTOM_SHAPE }),
    ],
    tablePositions: {
      long: { x: 420, y: 540 },
      square: { x: 760, y: 540 },
      oval: { x: 420, y: 940 },
      custom: { x: 760, y: 940 },
    },
    venueElements: [
      { id: 'entry', type: 'rectangle', label: '入口', x: 360, y: 360, width: 240, height: 110, labelFontSize: MAX_VENUE_LABEL_FONT_SIZE, rotation: 35 },
      { id: 'stage-label', type: 'rectangle', label: '舞台', x: 180, y: 90, width: 1500, height: 72, labelFontSize: 24 },
      { id: 'pillar-a', type: 'pillar', label: '圓柱', x: 1120, y: 820, width: 96, height: 96, labelFontSize: 10 },
      { id: 'empty-label', type: 'rectangle', label: '', x: 1180, y: 980, width: 180, height: 72, labelFontSize: 14 },
      { id: 'custom-shape', type: 'custom-shape', label: '自訂形', x: 840, y: 720, width: 180, height: 96, labelFontSize: 18, rotation: 15, customShape: EDITED_VENUE_CUSTOM_SHAPE },
    ],
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
  };
  const artifact = buildFloorDesignSvgExport(shapeState, {
    floorDesign: {
      layoutMode: 'aligned-grid',
      minHorizontalTableGapMm: 14,
      minVerticalTableGapMm: 10,
    },
  });
  const { svg, layoutModel } = artifact;

  assert.equal(layoutModel.venueElements.length, 5);
  assert.match(svg, /class="wfp-design-venue-element wfp-design-venue-element--rectangle"/);
  assert.match(svg, /class="wfp-design-venue-element wfp-design-venue-element--pillar"/);
  assert.match(svg, /class="wfp-design-venue-element wfp-design-venue-element--custom-shape"/);
  assert.match(svg, /data-venue-id="entry"/);
  assert.match(svg, /data-venue-id="stage-label"[\s\S]*?data-source-width="1500"[\s\S]*?>舞台<\/text>/);
  assert.match(svg, /data-venue-id="empty-label"/);
  const emptyVenueBlock = extractVenueBlock(svg, 'empty-label');
  const customShapeVenueBlock = extractVenueBlock(svg, 'custom-shape');
  const entryVenueBlock = extractVenueBlock(svg, 'entry');
  assert.doesNotMatch(emptyVenueBlock, /<text class="wfp-design-venue-label"/);
  assert.match(customShapeVenueBlock, /data-venue-type="custom-shape"/);
  assert.match(customShapeVenueBlock, /<polygon class="wfp-design-venue-shape"/);
  assert.match(customShapeVenueBlock, /transform="rotate\(15 /);
  assert.match(customShapeVenueBlock, />自訂形<\/text>/);
  assert.match(svg, /data-source-x="360"/);
  assert.match(svg, /data-source-width="240"/);
  assert.match(svg, /data-source-height="110"/);
  assert.match(svg, new RegExp(`data-label-font-size="${MAX_VENUE_LABEL_FONT_SIZE}"`));
  assert.match(entryVenueBlock, /transform="rotate\(35 /);
  assert.match(entryVenueBlock, /data-print-label-font-size="7\.2"/);
  assert.match(entryVenueBlock, /--wfp-venue-label-font-size:7\.2px/);
  assert.match(svg, />入口<\/text>/);
  assert.equal(layoutModel.venueElements.find(element => element.id === 'entry').sourceBox.width, 240);
  assert.equal(layoutModel.venueElements.find(element => element.id === 'entry').sourceBox.height, 110);
  assert.equal(layoutModel.venueElements.find(element => element.id === 'entry').labelFontSize, MAX_VENUE_LABEL_FONT_SIZE);
  assert.equal(layoutModel.venueElements.find(element => element.id === 'stage-label').sourceBox.width, 1500);
  assert.equal(layoutModel.venueElements.find(element => element.id === 'empty-label').label, '');
  assert.equal(layoutModel.venueElements.find(element => element.id === 'custom-shape').type, 'custom-shape');
  assert.equal(layoutModel.venueElements.find(element => element.id === 'custom-shape').sourceBox.width, 180);
  assert.deepEqual(
    layoutModel.venueElements.find(element => element.id === 'custom-shape').customShape.points,
    EDITED_VENUE_CUSTOM_SHAPE.points,
    'Custom-shape venue edited points must be preserved for SVG/PNG export'
  );
  assert.match(svg, /data-table-id="long"[\s\S]*?data-table-type="long"[\s\S]*?data-table-rotation="90"[\s\S]*?<rect class="wfp-design-table-center"[^>]*transform="rotate\(90 /);
  assert.match(svg, /data-table-id="square"[\s\S]*?data-table-type="square"[\s\S]*?<rect class="wfp-design-table-center"/);
  assert.match(svg, /data-table-id="oval"[\s\S]*?data-table-type="oval"[\s\S]*?data-table-rotation="45"[\s\S]*?<ellipse class="wfp-design-table-center"[^>]*transform="rotate\(45 /);
  assert.match(svg, /data-table-id="custom"[\s\S]*?data-table-type="custom"[\s\S]*?data-table-rotation="30"[\s\S]*?data-table-custom-shape="v1\|surface:130,34;232,112;190,232;70,210;30,96[\s\S]*?<polygon class="wfp-design-table-center"/);
  assert.equal(countMatches(svg, /data-table-type="long"/g), 1);
  assert.equal(countMatches(svg, /data-table-type="square"/g), 1);
  assert.equal(countMatches(svg, /data-table-type="oval"/g), 1);
  assert.equal(countMatches(svg, /data-table-type="custom"/g), 1);
}

function checkManualPreviewAdjustmentsUseHeaderBoundary() {
  const state = {
    guests: [guest('g-manual', '上移賓客', '新郎親友', 't1')],
    tables: [table('t1', '2桌', ['g-manual'])],
    tablePositions: {
      t1: { x: 760, y: 920 },
    },
    venueElements: [
      { id: 'entrance-sign', type: 'rectangle', label: '入口', x: 420, y: 420, width: 180, height: 72, labelFontSize: 24 },
    ],
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
  };
  const baseArtifact = buildFloorDesignSvgExport(state, { date: new Date(2026, 5, 15) });
  const target = {
    x: baseArtifact.layoutModel.manualAdjustmentFrame.x + 2,
    y: baseArtifact.layoutModel.manualAdjustmentFrame.y,
  };
  const options = {
    date: new Date(2026, 5, 15),
    floorDesign: {
      labelOverrides: {
        'g-manual': target,
      },
      venueElementOverrides: {
        'entrance-sign': target,
      },
    },
  };
  const artifact = buildFloorDesignSvgExport(state, options);
  const pdfHtml = buildWeddingFloorPrintHTML(state, options);
  const label = artifact.layoutModel.tables[0].seatLabels.find(item => item.guestId === 'g-manual');
  const venue = artifact.layoutModel.venueElements.find(item => item.id === 'entrance-sign');
  const targetY = formatSvgNumber(target.y);

  assertAlmostEqual(label.labelBox.y, target.y, 'SVG artifact label override must keep the header-adjacent top edge');
  assertAlmostEqual(venue.printBox.y, target.y, 'SVG artifact venue override must keep the header-adjacent top edge');
  assert.ok(label.labelBox.y < artifact.layoutModel.contentFrame.y, 'Label override must be above the content frame');
  assert.ok(venue.printBox.y < artifact.layoutModel.contentFrame.y, 'Venue override must be above the content frame');
  assert.match(artifact.layoutSignature, /manualFrame:[\d.,]+/);
  assert.match(
    artifact.svg,
    new RegExp(`data-guest-id="g-manual"[\\s\\S]*?<rect class="wfp-design-label-box"[\\s\\S]*?y="${escapeRegExp(targetY)}"`),
    'SVG must render the manual label at the header-adjacent Y coordinate'
  );
  assert.match(
    artifact.svg,
    new RegExp(`data-venue-id="entrance-sign"[\\s\\S]*?<rect class="wfp-design-venue-shape"[\\s\\S]*?y="${escapeRegExp(targetY)}"`),
    'SVG must render the manual venue object at the header-adjacent Y coordinate'
  );
  assert.ok(
    pdfHtml.includes(`data-layout-signature="${artifact.layoutSignature}"`),
    'PDF HTML must embed the same manual-adjusted design SVG signature as the SVG artifact'
  );
  assert.equal(artifact.rasterSize.width, artifact.layoutModel.sourceCanvas.width);
  assert.equal(artifact.rasterSize.height, artifact.layoutModel.sourceCanvas.height);
}


function checkTableOverridesPropagateAcrossModesAndFormats() {
  const state = {
    guests: [],
    tables: [
      table('t1', '1桌'),
      table('t2', '2桌'),
    ],
    tablePositions: {
      t1: { x: 360, y: 420 },
      t2: { x: 980, y: 1120 },
    },
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
  };
  const stateSnapshot = JSON.stringify(state);
  const date = new Date(2026, 6, 20);

  for (const layoutMode of ['source-position', 'aligned-grid']) {
    const baseFloorDesign = {
      layoutMode,
      minHorizontalTableGapMm: 12,
      minVerticalTableGapMm: 8,
    };
    const baseArtifact = buildFloorDesignSvgExport(state, {
      date,
      floorDesign: baseFloorDesign,
    });
    const baseTable = baseArtifact.layoutModel.tables.find(item => item.id === 't1');
    const radius = baseTable.printPosition.seatOrbitRadius ?? baseTable.printPosition.radius;
    const diameter = radius * 2;
    const target = {
      x: Math.min(
        baseArtifact.layoutModel.contentFrame.x + baseArtifact.layoutModel.contentFrame.width - diameter - 1,
        baseTable.printPosition.centerX - radius + 5
      ),
      y: Math.min(
        baseArtifact.layoutModel.contentFrame.y + baseArtifact.layoutModel.contentFrame.height - diameter - 1,
        baseTable.printPosition.centerY - radius + 6
      ),
    };
    const options = {
      date,
      floorDesign: {
        ...baseFloorDesign,
        tableOverrides: {
          t1: target,
        },
      },
    };
    const adjustedArtifact = buildFloorDesignSvgExport(state, options);
    const pdfHtml = buildWeddingFloorPrintHTML(state, options);
    const adjustedTable = adjustedArtifact.layoutModel.tables.find(item => item.id === 't1');
    const adjustedRadius = adjustedTable.printPosition.seatOrbitRadius ?? adjustedTable.printPosition.radius;

    assertAlmostEqual(adjustedTable.printPosition.centerX - adjustedRadius, target.x, layoutMode + ' SVG table X override');
    assertAlmostEqual(adjustedTable.printPosition.centerY - adjustedRadius, target.y, layoutMode + ' SVG table Y override');
    assert.match(adjustedArtifact.layoutSignature, /tableOverrides:t1:/);
    assert.ok(
      adjustedArtifact.svg.includes('data-layout-signature="' + adjustedArtifact.layoutSignature + '"'),
      layoutMode + ' SVG must embed the adjusted layout signature'
    );
    assert.ok(
      pdfHtml.includes('data-layout-signature="' + adjustedArtifact.layoutSignature + '"'),
      layoutMode + ' PDF must embed the same adjusted layout signature used by SVG and PNG'
    );
    assert.deepEqual(adjustedArtifact.rasterSize, baseArtifact.rasterSize);
  }

  const modalSource = readFileSync(
    new URL('../src/components/FloorDesignExportModal.jsx', import.meta.url),
    'utf8'
  );
  assert.match(
    modalSource,
    /createFloorDesignDownloadBlob\(preview\.artifact, mode\)/,
    'PNG and SVG must download the adjusted preview artifact through the self-contained path'
  );
  assert.doesNotMatch(
    modalSource,
    /renderFloorDesignPngBlob|createFloorDesignSvgBlob/,
    'The modal must not bypass asset embedding'
  );
  assert.match(
    modalSource,
    /floorDesignLayoutModel: preview\.artifact\.layoutModel/,
    'PDF must receive the adjusted preview layout model'
  );
  assert.equal(JSON.stringify(state), stateSnapshot, 'Visual table overrides must not mutate AppState');
}

function checkWarningGeometryParityAndExportGuard() {
  const warningGuests = Array.from({ length: 12 }, (_, index) =>
    guest(`warning-${index}`, `警示賓客${index + 1}`, '其他', `warning-table-${index}`)
  );
  const warningTables = warningGuests.map((item, index) =>
    table(`warning-table-${index}`, `${index + 2}桌`, [item.id])
  );
  const warningState = {
    guests: warningGuests,
    tables: warningTables,
    tablePositions: Object.fromEntries(
      warningTables.map((item, index) => [
        item.id,
        { x: 80 + (index % 6) * 310, y: 180 + Math.floor(index / 6) * 430 },
      ])
    ),
    unassignedGuestIds: [],
    partyRows: [],
    guestGroups: [],
    seatingRules: {},
    lockedAssignments: {},
  };
  const warningOptions = {
    date: new Date(2026, 5, 15),
    floorDesign: {
      minTableGapMm: 20,
    },
  };
  const svgArtifact = buildFloorDesignSvgExport(warningState, warningOptions);
  const pdfHtml = buildWeddingFloorPrintHTML(warningState, warningOptions);

  assert.ok(
    svgArtifact.layoutModel.warnings.length > 0,
    'Warning fixture must produce a layout warning before testing export propagation'
  );
  assert.ok(
    svgArtifact.layoutModel.spacingMetrics.minimumHorizontalTableGapMm <
      svgArtifact.layoutModel.minHorizontalTableGapMm,
    'Warning fixture must include measurable unsatisfied spacing evidence'
  );
  assert.ok(
    pdfHtml.includes(`data-layout-signature="${svgArtifact.layoutSignature}"`),
    'PDF must preserve the same warning geometry signature as SVG and PNG source layout'
  );

  const useExportSource = readFileSync(
    new URL('../src/hooks/useExport.js', import.meta.url),
    'utf8'
  );
  for (const format of ['png', 'svg']) {
    assert.ok(
      useExportSource.includes(`createFloorDesignDownloadBlob(artifact, '${format}')`),
      `useExport ${format} must download the artifact through the self-contained path`
    );
  }
  assert.doesNotMatch(
    useExportSource,
    /renderFloorDesignPngBlob|createFloorDesignSvgBlob/,
    'useExport must not bypass asset embedding'
  );

  const visualExportNames = [
    'exportFloorPDF',
    'exportFloorDesignSVG',
    'exportFloorDesignPNG',
  ];
  const exportCallbacks = Object.fromEntries(visualExportNames.map(name => {
    const callback = useExportSource.match(
      new RegExp(`const ${name} = useCallback\\([\\s\\S]*?\\n  \\}, \\[[^\\]]*\\]\\);`)
    )?.[0] ?? '';

    assert.ok(callback, `${name} callback must be found before checking its warning guard`);
    return [name, callback];
  }));
  const missingWarningGuards = visualExportNames.filter(name => !/warn/i.test(exportCallbacks[name]));

  assert.deepEqual(
    missingWarningGuards,
    [],
    'Every official visual floor export entry must inspect or propagate layout warnings before printing/downloading'
  );
}

checkSvgExportContract();
checkCanvasSizeSyncedArtifacts();
checkOneTableSvgUsesRegularStyleWithoutMain();
checkBackgroundImageBaseUrlOverride();
checkPromptExportRemoved();
checkCustomCoupleNamesPropagate();
checkDynamicExportSpacingContract();
checkVenueElementsAndTableTypesInVisualSvgExport();
checkManualPreviewAdjustmentsUseHeaderBoundary();
checkTableOverridesPropagateAcrossModesAndFormats();
checkWarningGeometryParityAndExportGuard();

console.log('Floor design image export checks passed');
