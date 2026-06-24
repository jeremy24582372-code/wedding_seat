import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildFloorDesignSvgExport } from '../src/utils/floorDesignImageExport.js';
import {
  FLOOR_DESIGN_PROMPT_REQUIRED_PHRASES,
  buildFloorDesignPromptExport,
} from '../src/utils/floorDesignPromptBuilder.js';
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

function table(id, label, guestIds = []) {
  return {
    id,
    label,
    seats: 10,
    guestIds,
  };
}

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
  assert.equal(layoutModel.contentFrame.y, 78, 'Design content frame must start below the compact header area');
  assert.equal(
    layoutModel.contentFrame.y + layoutModel.contentFrame.height,
    266,
    'Design content frame must extend closer to the compact legend'
  );
  assert.equal(layoutModel.positionTransform.scaleX, layoutModel.positionTransform.scaleY);
  assert.ok(
    layoutModel.tables.every(table => table.printPosition.radius === layoutModel.tables[0].printPosition.radius),
    'SVG export must keep a fixed table size across all source-position tables'
  );

  assert.match(svg, /class="wfp-design-svg"/);
  assert.match(svg, /viewBox="0 0 210 297"/);
  assert.ok(
    svg.includes(`data-layout-signature="${layoutModel.layoutSignature}"`),
    'SVG export must embed the source-position layout signature'
  );
  assert.match(svg, /Jeremy &amp; Yuri/);
  assert.match(svg, /&#9829;/);
  assertNoUnknownSvgNamedEntities(svg);
  assert.doesNotMatch(svg, /aria-label="舞台"/, 'SVG export must not render a stage accessibility label');
  assert.doesNotMatch(svg, />舞台</, 'SVG export must not render visible stage text');
  assert.doesNotMatch(svg, /主桌\s*\/\s*舞台/, 'SVG export must not include legacy stage copy');
  assert.match(svg, /\.wfp-design-couple\s*\{[\s\S]*?font-size: 15\.6px;/, 'Couple heading must stay compact');
  assert.match(svg, /\.wfp-design-title\s*\{[\s\S]*?font-size: 7\.52px;/, 'Chinese title must stay compact');
  assert.match(svg, /\.wfp-design-meta\s*\{[\s\S]*?font-size: 4\.6px;/, 'Export metadata must stay compact');
  assert.doesNotMatch(svg, /WEDDING SEATING CHART/, 'Removed English subtitle must not return');
  assert.doesNotMatch(svg, /wfp-design-stage/, 'SVG export must not include stage CSS selectors');
  assert.match(svg, /font-size: 3\.2px;/, 'Regular table labels must stay compact');
  assert.match(svg, /\.wfp-design-legend-title\s*\{[\s\S]*?font-size: 5px;/, 'Legend title must stay compact');
  assert.match(svg, /\.wfp-design-legend-text\s*\{[\s\S]*?font-size: 3\.8px;/, 'Legend item text must stay compact');
  assert.equal(
    countMatches(svg, /class="wfp-design-corner-photo\b/g),
    4,
    'SVG export must render the four reference corner PNGs'
  );
  [
    ['top-left', 'top_left.png'],
    ['top-right', 'top_right.png'],
    ['bottom-left', 'bottom_left.png'],
    ['bottom-right', 'bottom_right.png'],
  ].forEach(([position, fileName]) => {
    assert.match(
      svg,
      new RegExp(`data-corner-photo="${position}"[\\s\\S]*?href="/floor-design-corners/${fileName}"`),
      `${position} corner must use the reference PNG from public/floor-design-corners`
    );
  });
  assert.doesNotMatch(svg, /class="wfp-design-floral\b/, 'Hand-drawn SVG floral corners must not return');
  assert.match(svg, /class="wfp-design-legend-list" data-layout="single-row" transform="translate\(25 283\)"/, 'Legend list must stay below the expanded content frame in one row');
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
    countMatches(svg, /class="wfp-design-table wfp-design-table--main"/g),
    1,
    'Only the explicit main table should use main table styling'
  );
  assert.match(
    svg,
    /class="wfp-design-table wfp-design-table--regular"[\s\S]*?data-table-id="t1"[\s\S]*?data-table-label="1桌"/,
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
    countMatches(artifact.svg, /class="wfp-design-table wfp-design-table--main"/g),
    0,
    '1桌 must not use main table styling when there is no explicit 主桌'
  );
  assert.match(
    artifact.svg,
    /class="wfp-design-table wfp-design-table--regular"[\s\S]*?data-table-id="t1"[\s\S]*?data-table-label="1桌"/,
    '1桌 must keep the same SVG table style as other regular tables'
  );
}

function checkCornerPhotoBaseUrlOverride() {
  const artifact = buildFloorDesignSvgExport(exportState, {
    cornerPhotoBaseUrl: '/wedding_seat/floor-design-corners/',
  });

  assert.match(
    artifact.svg,
    /href="\/wedding_seat\/floor-design-corners\/top_left\.png"/,
    'SVG export must honor an explicit corner photo base URL'
  );
  assert.match(
    artifact.svg,
    /href="\/wedding_seat\/floor-design-corners\/bottom_right\.png"/,
    'SVG export must honor an explicit corner photo base URL for every corner'
  );
  assert.doesNotMatch(
    artifact.svg,
    /href="\/floor-design-corners\/top_left\.png"/,
    'Explicit corner photo base URL must not fall back to the root public path'
  );
}

function checkPromptContract(svgArtifact) {
  const promptArtifact = buildFloorDesignPromptExport(exportState, {
    date: new Date(2026, 5, 10),
  });
  const prompt = promptArtifact.prompt;

  assert.equal(promptArtifact.fileName, '婚禮桌次AI生成提示詞_2026-06-10.txt');
  assert.equal(
    promptArtifact.layoutSignature,
    svgArtifact.layoutSignature,
    'Prompt and SVG export must be built from the same layout model signature'
  );
  FLOOR_DESIGN_PROMPT_REQUIRED_PHRASES.forEach(phrase => {
    assert.ok(prompt.includes(phrase), `Prompt must include required phrase: ${phrase}`);
  });
  assert.match(prompt, /10桌/);
  assert.match(prompt, /主桌/);
  assert.match(prompt, /2桌/);
  assert.match(prompt, /自訂貴賓<&">/);
  assert.match(prompt, /Unassigned guests must remain in the exported guest list only/);
  assert.doesNotMatch(prompt, /完整座位標註見第/);
  assert.doesNotMatch(prompt, /stage ribbon|主桌\s*\/\s*舞台|舞台/, 'AI prompt export must not ask for a stage or stage ribbon');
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
  const promptArtifact = buildFloorDesignPromptExport(exportState, {
    date: new Date(2026, 5, 10),
    coupleNames,
  });
  const pdfHtml = buildWeddingFloorPrintHTML(exportState, {
    date: new Date(2026, 5, 10),
    coupleNames,
    floorDesignLayoutModel: svgArtifact.layoutModel,
  });

  assert.match(svgArtifact.svg, /Alex &amp; Mina/);
  assert.match(svgArtifact.svg, /aria-label="Alex and Mina 婚禮桌次位置圖"/);
  assert.doesNotMatch(svgArtifact.svg, /Jeremy &amp; Yuri/);
  assert.match(pdfHtml, /Alex &amp; Mina/);
  assert.match(pdfHtml, /<title>Alex &amp; Mina 婚禮桌次位置圖 - 2026-06-10<\/title>/);
  assert.doesNotMatch(pdfHtml, /Jeremy &amp; Yuri/);
  assert.match(promptArtifact.prompt, /Create an A4 portrait wedding seating chart for Alex & Mina\./);
  assert.match(promptArtifact.prompt, /Couple name "Alex & Mina"/);
  assert.doesNotMatch(promptArtifact.prompt, /Jeremy & Yuri/);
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
  const promptArtifact = buildFloorDesignPromptExport(warningState, warningOptions);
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
  assert.equal(
    promptArtifact.layoutSignature,
    svgArtifact.layoutSignature,
    'Prompt and SVG must preserve the same warning geometry signature'
  );
  assert.deepEqual(
    promptArtifact.layoutModel.warnings,
    svgArtifact.layoutModel.warnings,
    'Prompt and SVG artifacts must preserve the same warning result'
  );
  assert.ok(
    pdfHtml.includes(`data-layout-signature="${svgArtifact.layoutSignature}"`),
    'PDF must preserve the same warning geometry signature as SVG, PNG source SVG, and prompt'
  );

  const useExportSource = readFileSync(
    new URL('../src/hooks/useExport.js', import.meta.url),
    'utf8'
  );
  assert.match(
    useExportSource,
    /renderFloorDesignPngBlob\(artifact\.svg\)/,
    'PNG must rasterize the same SVG artifact rather than rebuilding different geometry'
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

  const promptCallback = useExportSource.match(
    /const exportFloorDesignPrompt = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/
  )?.[0] ?? '';
  assert.ok(promptCallback, 'exportFloorDesignPrompt callback must be found before checking copy behavior');
  assert.match(
    promptCallback,
    /buildFloorDesignPromptExport\(state,[\s\S]*?copyTextToClipboard\(artifact\.prompt\)/,
    'AI prompt action must build the full prompt text and copy it directly'
  );
  assert.doesNotMatch(
    promptCallback,
    /confirmFloorDesignWarnings|requestConfirm|warn/i,
    'AI prompt action is pure text output and must not show visual export warning confirmation'
  );
}

const svgArtifact = checkSvgExportContract();
checkOneTableSvgUsesRegularStyleWithoutMain();
checkCornerPhotoBaseUrlOverride();
checkPromptContract(svgArtifact);
checkCustomCoupleNamesPropagate();
checkDynamicExportSpacingContract();
checkWarningGeometryParityAndExportGuard();

console.log('Floor design image and prompt export checks passed');
