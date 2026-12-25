import assert from 'node:assert/strict';
import { MAX_VENUE_LABEL_FONT_SIZE } from '../src/utils/constants.js';
import { buildFloorDesignLayoutModel } from '../src/utils/floorDesignLayoutModel.js';
import { buildWeddingFloorPrintHTML } from '../src/utils/floorPrintHTMLBuilder.js';

function guest(id, name, category, tableId = null) {
  return {
    id,
    name,
    category,
    diet: '',
    source: 'import',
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


const sampleState = {
  guests: [
    guest('g1', '王小明', '新郎親友', 'main'),
    guest('g2', '陳美麗特別長姓名', '新娘親友', 'main'),
    guest('g1a', '一桌賓客', '新郎親友', 't1'),
    guest('g3', '共同好友', '共同朋友', 't2'),
    guest('g4', '林同事', '同事', 't2'),
    guest('g5', '自訂貴賓<&">', '長輩貴賓', 't3'),
    guest('g6', '黃雅婷', '新娘親友', 't3'),
    guest('g7', '鄭工程師', '同事', 't3'),
    guest('g8', '謝嘉宇', '新郎親友', 't3'),
    guest('g9', '未分配測試', '其他', null),
  ],
  tables: [
    table('main', '主桌', ['g1', 'g2']),
    table('t1', '1桌', ['g1a']),
    table('t2', '2桌', ['g3', 'g4']),
    table('t3', '3桌', ['g5', 'g6', 'g7', 'g8']),
    table('t10', '10桌', []),
  ],
  tablePositions: {},
  unassignedGuestIds: ['g9'],
  partyRows: [
    { id: 'p1', sourceName: '王小明', category: '新郎親友', tableLabel: '主桌', headcount: 1, guestIds: ['g1'] },
  ],
  guestGroups: [],
  seatingRules: {},
  lockedAssignments: {},
};

function countMatches(source, pattern) {
  return source.match(pattern)?.length ?? 0;
}

function extractVenueBlock(source, id) {
  const blocks = source.match(/<g class="wfp-design-venue-element[\s\S]*?<\/g>/g) ?? [];
  const block = blocks.find(item => item.includes(`data-venue-id="${id}"`));
  assert.ok(block, `Expected venue block for ${id}`);
  return block;
}
const floorDesignModel = buildFloorDesignLayoutModel(sampleState);
const html = buildWeddingFloorPrintHTML(sampleState, {
  date: new Date(2026, 5, 8),
});
const customCoupleHtml = buildWeddingFloorPrintHTML(sampleState, {
  date: new Date(2026, 5, 8),
  coupleNames: {
    groomName: 'Alex',
    brideName: 'Mina',
  },
});
const expectedRenderedAnnotationCount = floorDesignModel.tables.reduce(
  (sum, tableLayout) => sum + tableLayout.seatLabels.length,
  0
);
const expectedRenderedConnectorCount = floorDesignModel.tables.reduce(
  (sum, tableLayout) => (
    sum + tableLayout.seatLabels.filter(label => label.connector.length > 0.01).length
  ),
  0
);
const expectedSeatDotCount = floorDesignModel.tables.reduce(
  (sum, tableLayout) => sum + tableLayout.seatDots.length,
  0
);

assert.match(html, /新郎 &amp; 新娘/);
assert.match(customCoupleHtml, /Alex &amp; Mina/);
assert.match(customCoupleHtml, /<title>Alex &amp; Mina 婚禮桌次位置圖 - 2026-06-08<\/title>/);
assert.doesNotMatch(customCoupleHtml, /Jeremy &amp; Yuri|新郎 &amp; 新娘/);
assert.match(html, /class="wfp-design-background-image"/);
assert.match(html, /data-background-image="OUTPUT\.png"[\s\S]*?href="\/floor-design-background\/OUTPUT\.png"/);
assert.match(html, /wfp-design-couple-name--groom"[^>]*><tspan[^>]*> 新郎<\/tspan><\/text>/);
assert.match(html, /wfp-design-couple-name--bride"[^>]*><tspan[^>]*> 新娘<\/tspan><\/text>/);
assert.match(customCoupleHtml, /wfp-design-couple-name--groom"[\s\S]*?>Alex<\/text>/);
assert.match(customCoupleHtml, /wfp-design-couple-name--bride"[\s\S]*?>Mina<\/text>/);
assert.doesNotMatch(html, /婚 禮 桌 次 位 置 圖/, 'Background artwork replaces the legacy text title');
assert.doesNotMatch(html, /WEDDING SEATING CHART/, 'Removed English subtitle must not return');
assert.doesNotMatch(html, /aria-label="舞台"/, 'Rendered PDF first page must not expose a stage accessibility label');
assert.doesNotMatch(html, />舞台</, 'Rendered PDF first page must not include visible stage text');
assert.doesNotMatch(html, /主桌\s*\/\s*舞台/, 'Rendered PDF first page must not include legacy stage copy');
assert.match(html, /class="wfp-design-svg"/);
assert.match(html, /\.wfp-design-couple\s*\{[\s\S]*?font-size: calc\(15\.6px \* var\(--wfp-page-scale, 1\)\);/, 'Couple heading must stay compact');
assert.match(html, /\.wfp-design-title\s*\{[\s\S]*?font-size: calc\(7\.52px \* var\(--wfp-page-scale, 1\)\);/, 'Chinese title must stay compact');
assert.match(html, /\.wfp-design-meta\s*\{[\s\S]*?font-size: calc\(4\.6px \* var\(--wfp-page-scale, 1\)\);/, 'Export metadata must stay compact');
assert.doesNotMatch(html, /wfp-design-stage/, 'Rendered PDF first page must not include stage CSS selectors');
assert.match(html, /font-size: 3\.2px;/, 'Regular table labels must stay compact');
assert.match(html, /\.wfp-design-legend-title\s*\{[\s\S]*?font-size: calc\(5px \* var\(--wfp-page-scale, 1\)\);/, 'Legend title must stay compact');
assert.match(html, /\.wfp-design-legend-text\s*\{[\s\S]*?font-size: calc\(3\.8px \* var\(--wfp-page-scale, 1\)\);/, 'Legend item text must stay compact');
assert.equal(
  countMatches(html, /class="wfp-design-background-image\b/g),
  1,
  'Rendered PDF first page must use one full-page reference background image'
);
assert.doesNotMatch(html, /class="wfp-design-corner-photo\b/, 'Legacy corner-photo composition must not return');
assert.doesNotMatch(html, /class="wfp-design-floral\b/, 'Hand-drawn SVG floral corners must not return');
assert.match(html, /class="wfp-design-legend-list" data-layout="single-row" transform="translate\([\d.]+ [\d.]+\)"/, 'Legend list must stay below the expanded content frame in one row');
assert.equal(
  countMatches(html, /class="wfp-design-legend-item(?: wfp-design-legend-item--unused)?" transform="translate\([^"]+ 0\)"/g),
  6,
  'Every rendered legend item must stay on the same row'
);
assert.doesNotMatch(html, /--wfp-label-font-size:[^;"']+pt/, 'Seat labels must not emit pt units inside the SVG viewBox');
assert.match(html, /--wfp-label-font-size:2\.\d+px/, 'Seat labels must render at compact SVG user-unit size');
assert.match(html, /font-size="2\.\d+"/, 'Seat label text must include a compact presentation fallback');
assert.doesNotMatch(html, /class="wfp-design-stage"/, 'Rendered PDF first page must not include a stage group');
assert.match(html, /class="wfp-design-table wfp-design-table--main\b[^"]*"/);
assert.equal(
  countMatches(html, /class="wfp-design-table wfp-design-table--main\b[^"]*"/g),
  1,
  'Only the explicit main table should use main table styling'
);
assert.match(
  html,
  /class="wfp-design-table wfp-design-table--regular\b[^"]*"[\s\S]*?data-table-id="t1"[\s\S]*?data-table-label="1桌"/,
  '1桌 must use regular styling when an explicit 主桌 exists'
);
assert.match(html, /class="wfp-design-main-medallion"/);
assert.ok(
  html.includes(`data-layout-signature="${floorDesignModel.layoutSignature}"`),
  'Rendered SVG must expose the source-position layout signature'
);
assert.match(html, /座位圖例/);
assert.match(html, /完整桌次名單/);
assert.match(html, /未分配賓客/);
assert.match(html, /長輩貴賓/);
assert.match(html, /自訂貴賓&lt;&amp;&quot;&gt;/);
assert.match(html, />陳美麗特別長姓名</);
assert.match(html, />自訂貴賓&lt;&amp;&quot;&gt;</);
assert.match(html, /@page \{ size: A4 portrait; margin: 0; \}/);
assert.match(
  html,
  new RegExp(`@page wfp-floor-design-page \\{ size: ${floorDesignModel.page.width}mm ${floorDesignModel.page.height}mm; margin: 0; \\}`),
  'Design page must use the dynamic floor-design page size while other pages remain A4'
);
assert.doesNotMatch(html, /viewBox="0 0 1850 2400"/);
assert.doesNotMatch(html, /class="wfp-regular-grid"/);
assert.doesNotMatch(html, /class="wfp-regular-names"/);
assert.doesNotMatch(html, /class="wfp-regular-name"/);
assert.doesNotMatch(html, /wfp-page--detail/);
assert.doesNotMatch(html, /wfp-detail-reference/);
assert.doesNotMatch(html, /完整座位標註見第/);
assert.doesNotMatch(html, /\.\.\./);
assert.equal(countMatches(html, /class="wfp-seat-label\b/g), expectedRenderedAnnotationCount, 'Rendered seat-label count must equal source-position seat labels');
assert.equal(countMatches(html, /class="wfp-seat-connector\b/g), expectedRenderedConnectorCount, 'Rendered connector count must equal nearby micro-leader count');
assert.equal(countMatches(html, /class="wfp-seat-dot\b/g), expectedSeatDotCount, 'Rendered seat-dot count must equal rendered table instance seats');
assert.equal(countMatches(html, /class="wfp-page wfp-page--detail"/g), 0, 'Renderer must not output detail pages');
assert.equal(countMatches(html, /data-guest-id="g9"/g), 0, 'Unassigned guests must not render seat labels or connectors');

const pdfGeometryState = {
  guests: [],
  tables: [
    table('long', '長桌', [], 'long', { rotation: 90 }),
    table('oval', '橢圓桌', [], 'oval', { rotation: 45 }),
    table('custom', '自訂桌', [], 'custom', { rotation: 30, customShape: EDITED_CUSTOM_SHAPE }),
  ],
  tablePositions: {
    long: { x: 420, y: 560 },
    oval: { x: 780, y: 560 },
    custom: { x: 600, y: 960 },
  },
  venueElements: [
    { id: 'entry', type: 'rectangle', label: '入口', x: 360, y: 360, width: 240, height: 110, labelFontSize: MAX_VENUE_LABEL_FONT_SIZE, rotation: 35 },
    { id: 'stage-label', type: 'rectangle', label: '舞台', x: 340, y: 90, width: 980, height: 72, labelFontSize: 24 },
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
const pdfGeometryOptions = {
  floorDesign: {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 16,
    minVerticalTableGapMm: 10,
  },
};
const pdfGeometryHtml = buildWeddingFloorPrintHTML(pdfGeometryState, pdfGeometryOptions);
const pdfGeometryModel = buildFloorDesignLayoutModel(pdfGeometryState, pdfGeometryOptions.floorDesign);

assert.match(pdfGeometryHtml, /class="wfp-design-venue-element wfp-design-venue-element--rectangle"/);
assert.match(pdfGeometryHtml, /class="wfp-design-venue-element wfp-design-venue-element--pillar"/);
assert.match(pdfGeometryHtml, /class="wfp-design-venue-element wfp-design-venue-element--custom-shape"/);
assert.match(pdfGeometryHtml, /data-venue-id="entry"/);
assert.match(pdfGeometryHtml, /data-venue-id="stage-label"[\s\S]*?>舞台<\/text>/);
assert.match(pdfGeometryHtml, /data-venue-id="empty-label"/);
const emptyVenueBlock = extractVenueBlock(pdfGeometryHtml, 'empty-label');
const customShapeVenueBlock = extractVenueBlock(pdfGeometryHtml, 'custom-shape');
const entryVenueBlock = extractVenueBlock(pdfGeometryHtml, 'entry');
assert.doesNotMatch(emptyVenueBlock, /<text class="wfp-design-venue-label"/);
assert.match(customShapeVenueBlock, /data-venue-type="custom-shape"/);
assert.match(customShapeVenueBlock, /<polygon class="wfp-design-venue-shape"/);
assert.match(customShapeVenueBlock, /transform="rotate\(15 /);
assert.match(customShapeVenueBlock, />自訂形<\/text>/);
assert.deepEqual(
  pdfGeometryModel.venueElements.find(element => element.id === 'custom-shape').customShape.points,
  EDITED_VENUE_CUSTOM_SHAPE.points,
  'Custom-shape venue edited points must be preserved for PDF rendering'
);
assert.match(pdfGeometryHtml, /data-source-width="240"/);
assert.match(pdfGeometryHtml, /data-source-height="110"/);
assert.match(pdfGeometryHtml, new RegExp(`data-label-font-size="${MAX_VENUE_LABEL_FONT_SIZE}"`));
assert.match(entryVenueBlock, /transform="rotate\(35 /);
assert.match(entryVenueBlock, /data-print-label-font-size="7\.2"/);
assert.match(entryVenueBlock, /--wfp-venue-label-font-size:7\.2px/);
assert.match(pdfGeometryHtml, /data-table-id="long"[\s\S]*?data-table-type="long"[\s\S]*?data-table-rotation="90"[\s\S]*?<rect class="wfp-design-table-center"[^>]*transform="rotate\(90 /);
assert.match(pdfGeometryHtml, /data-table-id="oval"[\s\S]*?data-table-type="oval"[\s\S]*?data-table-rotation="45"[\s\S]*?<ellipse class="wfp-design-table-center"[^>]*transform="rotate\(45 /);
assert.match(pdfGeometryHtml, /data-table-id="custom"[\s\S]*?data-table-type="custom"[\s\S]*?data-table-rotation="30"[\s\S]*?data-table-custom-shape="v1\|surface:130,34;232,112;190,232;70,210;30,96[\s\S]*?<polygon class="wfp-design-table-center"/);

console.log('Wedding floor print renderer checks passed');
