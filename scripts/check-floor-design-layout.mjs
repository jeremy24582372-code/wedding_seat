import assert from 'node:assert/strict';
import {
  MAX_VENUE_LABEL_FONT_SIZE,
  defaultTablePosition,
} from '../src/utils/constants.js';
import { buildFloorDesignLayoutModel } from '../src/utils/floorDesignLayoutModel.js';
import { buildFloorDesignTableOverrideStorageKey } from '../src/utils/floorDesignTableOverrides.js';

const DISTANCE_RATIO_TOLERANCE = 0.01;

function makeGuest(id, name, category, tableId = null) {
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

function makeTable(id, label, guestIds = [], type = 'round', overrides = {}) {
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


function distance(a, b, prefix) {
  return Math.hypot(
    a[`${prefix}Position`].centerX - b[`${prefix}Position`].centerX,
    a[`${prefix}Position`].centerY - b[`${prefix}Position`].centerY
  );
}

function assertAlmostEqual(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) <= 0.001,
    message + ': expected ' + expected + ', got ' + actual
  );
}

function assertAllPairScaleFactorsMatch(model, label) {
  const ratios = [];

  for (let i = 0; i < model.tables.length; i += 1) {
    for (let j = i + 1; j < model.tables.length; j += 1) {
      const sourceDistance = distance(model.tables[i], model.tables[j], 'source');
      const printDistance = distance(model.tables[i], model.tables[j], 'print');
      if (sourceDistance > 0) {
        ratios.push(printDistance / sourceDistance);
      }
    }
  }

  assert.ok(ratios.length > 0, `${label} must have table pairs to compare`);
  const expected = ratios[0];
  ratios.forEach((ratio, index) => {
    const relativeError = Math.abs(ratio - expected) / expected;
    assert.ok(
      relativeError <= DISTANCE_RATIO_TOLERANCE,
      `${label} pair ${index} changed relative table distance ratio by ${relativeError}`
    );
  });
}

function assertTableSeatOrbitsInsideContentFrame(model) {
  const frame = model.contentFrame;

  model.tables.forEach(table => {
    const radius = table.printPosition.seatOrbitRadius ?? table.printPosition.radius;
    const rect = {
      x: table.printPosition.centerX - radius,
      y: table.printPosition.centerY - radius,
      width: radius * 2,
      height: radius * 2,
    };

    assert.ok(rect.x >= frame.x - 0.001, `${table.id} visible table left must stay inside content frame`);
    assert.ok(rect.y >= frame.y - 0.001, `${table.id} visible table top must stay inside content frame`);
    assert.ok(rect.x + rect.width <= frame.x + frame.width + 0.001, `${table.id} visible table right must stay inside content frame`);
    assert.ok(rect.y + rect.height <= frame.y + frame.height + 0.001, `${table.id} visible table bottom must stay inside content frame`);
  });
}

function assertAllPairVectorsUseUniformTransform(model, label) {
  const scale = model.positionTransform.scalePxToMm;
  const toleranceMm = 0.002;

  for (let i = 0; i < model.tables.length; i += 1) {
    for (let j = i + 1; j < model.tables.length; j += 1) {
      const first = model.tables[i];
      const second = model.tables[j];
      const sourceDx = second.sourcePosition.centerX - first.sourcePosition.centerX;
      const sourceDy = second.sourcePosition.centerY - first.sourcePosition.centerY;
      const printDx = second.printPosition.centerX - first.printPosition.centerX;
      const printDy = second.printPosition.centerY - first.printPosition.centerY;

      assert.ok(
        Math.abs(printDx - sourceDx * scale) <= toleranceMm,
        `${label} ${first.id}->${second.id} changed the source X vector`
      );
      assert.ok(
        Math.abs(printDy - sourceDy * scale) <= toleranceMm,
        `${label} ${first.id}->${second.id} changed the source Y vector`
      );
    }
  }
}

function assertPageMatchesCanvas(page, width, height, label) {
  const expectedRatio = width / height;
  const actualRatio = page.width / page.height;

  assert.ok(Math.abs(actualRatio - expectedRatio) <= 0.00002, `${label} page aspect ratio must match canvas`);
  assert.equal(page.orientation, width > height ? 'landscape' : 'portrait', `${label} page orientation must follow canvas`);
}

function assertFrameInsidePage(model, label) {
  const frame = model.contentFrame;
  const page = model.page;

  assert.ok(frame.x >= 0, `${label} content frame x must stay inside page`);
  assert.ok(frame.y >= 0, `${label} content frame y must stay inside page`);
  assert.ok(frame.x + frame.width <= page.width + 0.001, `${label} content frame width must stay inside page`);
  assert.ok(frame.y + frame.height <= page.height + 0.001, `${label} content frame height must stay inside page`);
}

function assertManualAdjustmentFrame(model, label) {
  const frame = model.contentFrame;
  const manualFrame = model.manualAdjustmentFrame;
  const headerMetrics = model.headerMetrics;

  assert.ok(manualFrame, `${label} must expose a manual adjustment frame`);
  assert.ok(headerMetrics, `${label} must expose header metrics for the print-date boundary`);
  assert.equal(manualFrame.x, frame.x, `${label} manual frame must use the content frame left edge`);
  assert.equal(manualFrame.width, frame.width, `${label} manual frame must use the content frame width`);
  assert.ok(manualFrame.y < frame.y, `${label} manual frame top must sit above the content frame`);
  assert.ok(
    manualFrame.y >= headerMetrics.metaTextBottomY + headerMetrics.manualAdjustmentClearanceMm - 0.001,
    `${label} manual frame top must stay below the print-date row clearance`
  );
  assert.ok(
    manualFrame.y + manualFrame.height <= frame.y + frame.height + 0.001,
    `${label} manual frame bottom must not exceed the content frame bottom`
  );
  assert.match(model.layoutSignature, /manualFrame:[\d.,]+/);
}

function checkCanvasSizeDrivesExportFrame() {
  const fixtures = [
    { width: 1850, height: 2400 },
    { width: 2560, height: 1440 },
    { width: 2400, height: 2400 },
  ];

  fixtures.forEach(({ width, height }) => {
    const label = `${width}x${height}`;
    const model = buildFloorDesignLayoutModel({
      guests: [],
      tables: [],
      tablePositions: {},
      unassignedGuestIds: [],
      partyRows: [],
    }, {
      canvasWidth: width,
      canvasHeight: height,
    });

    assert.equal(model.sourceCanvas.width, width, `${label} source canvas width must sync`);
    assert.equal(model.sourceCanvas.height, height, `${label} source canvas height must sync`);
    assertPageMatchesCanvas(model.page, width, height, label);
    assertFrameInsidePage(model, label);
    assertManualAdjustmentFrame(model, label);
    assert.match(model.layoutSignature, new RegExp(`canvas:${width}x${height}`));
    assert.match(model.layoutSignature, /page:[\d.]+x[\d.]+:(portrait|landscape)/);
    assert.match(model.baseLayoutSignature, new RegExp(`canvas:${width}x${height}`));
    assert.match(model.baseLayoutSignature, /page:[\d.]+x[\d.]+:(portrait|landscape)/);
  });
}

function assertTablesInsideContentFrame(model) {
  const frame = model.contentFrame;

  function assertRectInsideFrame(rect, label) {
    assert.ok(
      rect.x >= frame.x - 0.001,
      `${label} left must stay inside content frame`
    );
    assert.ok(
      rect.y >= frame.y - 0.001,
      `${label} top must stay inside content frame`
    );
    assert.ok(
      rect.x + rect.width <= frame.x + frame.width + 0.001,
      `${label} right must stay inside content frame`
    );
    assert.ok(
      rect.y + rect.height <= frame.y + frame.height + 0.001,
      `${label} bottom must stay inside content frame`
    );
  }

  model.tables.forEach(table => {
    assertRectInsideFrame({
      x: table.printPosition.x,
      y: table.printPosition.y,
      width: table.printPosition.diameter,
      height: table.printPosition.diameter,
    }, `${table.label} print footprint`);

    table.seatDots.forEach(dot => {
      assertRectInsideFrame({
        x: dot.printPoint.x - dot.dotRadius,
        y: dot.printPoint.y - dot.dotRadius,
        width: dot.dotRadius * 2,
        height: dot.dotRadius * 2,
      }, `${table.label} seat ${dot.seatNumber}`);
    });

    table.seatLabels.forEach(label => {
      assertRectInsideFrame(label.labelBox, `${table.label} ${label.guestName} label`);
    });
  });
}

function checkStoredPositionsRemainSourceOfTruth() {
  const state = {
    guests: [
      makeGuest('g1', '主桌賓客', '新郎親友', 'main'),
      makeGuest('g2', '二桌賓客', '新娘親友', 't2'),
      makeGuest('g3', '十桌賓客', '共同朋友', 't10'),
      makeGuest('g4', '五桌賓客', '其他', 't5'),
    ],
    tables: [
      makeTable('t10', '10桌', ['g3']),
      makeTable('main', '主桌', ['g1']),
      makeTable('t5', '5桌', ['g4']),
      makeTable('t2', '2桌', ['g2']),
    ],
    tablePositions: {
      t10: { x: 1450, y: 300 },
      main: { x: 240, y: 1180 },
      t5: { x: 1060, y: 2020 },
      t2: { x: 760, y: 820 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const model = buildFloorDesignLayoutModel(state, { autoSpacing: false });

  assert.deepEqual(
    model.tables.map(table => table.id),
    ['t10', 'main', 't5', 't2'],
    'Layout model must preserve input table order and must not sort into a fixed grid'
  );
  assert.equal(Object.hasOwn(model, 'regularTablePages'), false, 'Source-position model must not expose regularTablePages');
  assert.equal(model.sourceCanvas.width, 1850);
  assert.equal(model.sourceCanvas.height, 2400);

  model.tables.forEach(table => {
    assert.equal(table.positionSource, 'stored', `${table.label} must use stored tablePositions`);
    assert.equal(table.usedDefaultPosition, false, `${table.label} must not fallback when stored position exists`);
    assert.notDeepEqual(
      { x: table.sourcePosition.x, y: table.sourcePosition.y },
      defaultTablePosition(table.originalIndex),
      `${table.label} stored position must not be overwritten by defaultTablePosition`
    );
  });

  assertAllPairScaleFactorsMatch(model, 'stored position model');
  assertAllPairVectorsUseUniformTransform(model, 'stored position model');
  assertTablesInsideContentFrame(model);
  assert.match(model.layoutSignature, /floor-design-layout-v12/);
  assert.match(model.layoutSignature, /mode:source-position/);
  assert.match(model.layoutSignature, /t10@round@stored/);
}

function checkDefaultSourcePositionPreservesIrregularVectors() {
  const model = buildFloorDesignLayoutModel({
    guests: [],
    tables: [
      makeTable('a', 'A桌'),
      makeTable('b', 'B桌'),
      makeTable('c', 'C桌'),
    ],
    tablePositions: {
      a: { x: 220, y: 120 },
      b: { x: 760, y: 730 },
      c: { x: 1545, y: 1790 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  });

  assert.equal(model.layoutMode, 'source-position');
  assertAllPairVectorsUseUniformTransform(
    model,
    'default irregular source-position model'
  );
}

function checkDefaultFallbackOnlyWhenMissing() {
  const state = {
    guests: [],
    tables: [
      makeTable('a', 'A桌'),
      makeTable('b', 'B桌'),
    ],
    tablePositions: {
      a: { x: 900, y: 1000 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const model = buildFloorDesignLayoutModel(state);
  const storedTable = model.tables.find(table => table.id === 'a');
  const fallbackTable = model.tables.find(table => table.id === 'b');

  assert.equal(storedTable.positionSource, 'stored');
  assert.equal(fallbackTable.positionSource, 'default');
  assert.deepEqual(
    { x: fallbackTable.sourcePosition.x, y: fallbackTable.sourcePosition.y },
    defaultTablePosition(1),
    'Missing tablePositions entry must use defaultTablePosition(index)'
  );
}

function checkCanvasMappingKeepsFixedTableSize() {
  const state = {
    guests: [],
    tables: [
      makeTable('west', '西側桌'),
      makeTable('north', '北側桌'),
      makeTable('east', '東側桌'),
      makeTable('south', '南側桌'),
    ],
    tablePositions: {
      west: { x: 220, y: 1100 },
      north: { x: 820, y: 240 },
      east: { x: 1420, y: 1100 },
      south: { x: 820, y: 1920 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const tight = buildFloorDesignLayoutModel(state, { minTableGapMm: 0 });
  const spacious = buildFloorDesignLayoutModel(state, { minTableGapMm: 16 });

  assert.equal(tight.breathingScale, 1);
  assert.equal(spacious.breathingScale, 1);
  assert.equal(tight.positionTransform.scaleX, tight.positionTransform.scaleY);
  assert.equal(spacious.positionTransform.scalePxToMm, tight.positionTransform.scalePxToMm);
  assert.deepEqual(
    spacious.tables.map(table => table.printPosition.radius),
    tight.tables.map(table => table.printPosition.radius),
    'Changing minimum spacing must not resize tables'
  );
  assert.deepEqual(
    spacious.tables.flatMap(table => table.seatDots.map(dot => dot.dotRadius)),
    tight.tables.flatMap(table => table.seatDots.map(dot => dot.dotRadius)),
    'Changing minimum spacing must not resize seat dots'
  );
  assertTablesInsideContentFrame(tight);
  assertTablesInsideContentFrame(spacious);
}

function checkSeatDotsAndGuestPayloadStayAttachedToTables() {
  const state = {
    guests: [
      makeGuest('g1', '王小明', '新郎親友', 'main'),
      makeGuest('g2', '陳美麗', '新娘親友', 'main'),
    ],
    tables: [
      makeTable('main', '主桌', ['g1', 'g2']),
    ],
    tablePositions: {
      main: { x: 1000, y: 1200 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const model = buildFloorDesignLayoutModel(state);
  const table = model.tables[0];

  assert.equal(table.seats.length, 10);
  assert.equal(table.seatDots.length, 10);
  assert.equal(table.occupancy, 2);
  assert.equal(table.seatDots[0].guestId, 'g1');
  assert.equal(table.seatDots[1].guestId, 'g2');
  assert.equal(table.seatDots[2].isEmpty, true);
  assert.equal(table.seatLabels.length, 2, 'Only occupied seats should receive labels');
  assert.deepEqual(
    table.seatLabels.map(label => label.guestId),
    ['g1', 'g2'],
    'Seat labels must stay attached to occupied guests'
  );
  table.seatDots.forEach(dot => {
    assert.equal(typeof dot.printPoint.x, 'number');
    assert.equal(typeof dot.printPoint.y, 'number');
  });
  table.seatLabels.forEach(label => {
    assert.ok(Number.isFinite(label.cornerRadius), `${label.guestName} label must expose its rounded border radius`);
    assert.ok(label.distance.withinLimit, `${label.guestName} label must stay close to the seat dot`);
    assert.ok(label.distance.edgeDistance <= label.distance.edgeMax, `${label.guestName} edge distance too large`);
    assert.ok(label.distance.centerDistance <= label.distance.centerMax, `${label.guestName} center distance too large`);
    assert.ok(label.connector.length <= label.distance.connectorMax, `${label.guestName} connector too long`);
    assert.ok(
      ['top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left', 'top-left'].includes(label.localSector),
      `${label.guestName} must use a local label sector`
    );
  });
}

function checkCrowdedTablesStillUseNearbyLabels() {
  const guests = Array.from({ length: 10 }, (_, index) =>
    makeGuest(`g${index + 1}`, `長姓名賓客${index + 1}`, index % 2 === 0 ? '新郎親友' : '新娘親友', 't1')
  );
  const model = buildFloorDesignLayoutModel({
    guests,
    tables: [
      makeTable('t1', '2桌', guests.map(guest => guest.id)),
    ],
    tablePositions: {
      t1: { x: 700, y: 900 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  });
  const table = model.tables[0];

  assert.equal(table.seatLabels.length, 10, 'A full table must still render one nearby label per occupied seat');
  assert.equal(Object.hasOwn(model, 'detailPages'), false, 'Source-position model must not use detail pages for labels');
  table.seatLabels.forEach(label => {
    assert.ok(label.distance.withinLimit, `${label.guestName} must not be pushed into a remote label lane`);
    assert.ok(label.textFit.lines.length <= 2, `${label.guestName} should fit into at most two lines`);
  });
}

function checkOneTableUsesRegularLabelsWhenExplicitMainExists() {
  const model = buildFloorDesignLayoutModel({
    guests: [
      makeGuest('main-guest', '主桌賓客', '新郎親友', 'main'),
      makeGuest('one-guest', '一桌賓客', '新娘親友', 't1'),
    ],
    tables: [
      makeTable('main', '主桌', ['main-guest']),
      makeTable('t1', '1桌', ['one-guest']),
    ],
    tablePositions: {
      main: { x: 620, y: 720 },
      t1: { x: 920, y: 980 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  });
  const oneTable = model.tables.find(table => table.label === '1桌');
  const oneLabel = oneTable.seatLabels.find(label => label.guestId === 'one-guest');

  assert.ok(oneLabel, '1桌 fixture must render the occupied guest label');
  assert.ok(
    oneLabel.textFit.fontSizePt <= 7,
    '1桌 must use regular label sizing when an explicit 主桌 exists'
  );
}

function checkOneTableUsesRegularLabelsWithoutExplicitMain() {
  const model = buildFloorDesignLayoutModel({
    guests: [
      makeGuest('one-guest', '一桌賓客', '新娘親友', 't1'),
    ],
    tables: [
      makeTable('t1', '1桌', ['one-guest']),
    ],
    tablePositions: {
      t1: { x: 620, y: 720 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  });
  const oneTable = model.tables[0];
  const oneLabel = oneTable.seatLabels.find(label => label.guestId === 'one-guest');

  assert.ok(oneLabel, '1桌 fixture must render the occupied guest label');
  assert.ok(
    oneLabel.textFit.fontSizePt <= 7,
    '1桌 must use regular label sizing even when there is no explicit 主桌'
  );
}

function checkAxisSpacingPreservesRowsAndColumns() {
  const state = {
    guests: [],
    tables: [
      makeTable('t11', '11桌'),
      makeTable('t12', '12桌'),
      makeTable('t13', '13桌'),
      makeTable('t14', '14桌'),
    ],
    tablePositions: {
      t11: { x: 670, y: 870 },
      t12: { x: 970, y: 870 },
      t13: { x: 670, y: 1170 },
      t14: { x: 970, y: 1170 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const tight = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 0,
    minVerticalTableGapMm: 0,
  });
  const spacious = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 12,
    minVerticalTableGapMm: 12,
  });
  const tightById = Object.fromEntries(tight.tables.map(table => [table.id, table]));
  const byId = Object.fromEntries(spacious.tables.map(table => [table.id, table]));

  assert.equal(
    byId.t12.printPosition.centerX,
    byId.t14.printPosition.centerX,
    'Tables that share the same source X axis must stay on the same print X axis'
  );
  assert.equal(
    byId.t11.printPosition.centerY,
    byId.t12.printPosition.centerY,
    'Tables that share the same source Y axis must stay on the same print Y axis'
  );
  assert.equal(
    byId.t13.printPosition.centerY,
    byId.t14.printPosition.centerY,
    'Lower row tables that share the same source Y axis must stay aligned'
  );
  assert.ok(
    byId.t11.printPosition.centerX < tightById.t11.printPosition.centerX,
    'Increasing horizontal spacing must move left-side tables left instead of pinning them'
  );
  assert.ok(
    byId.t12.printPosition.centerX > tightById.t12.printPosition.centerX,
    'Increasing horizontal spacing must move right-side tables right'
  );
  assert.ok(
    byId.t11.printPosition.centerY < tightById.t11.printPosition.centerY,
    'Increasing vertical spacing must move upper-row tables upward'
  );
  assert.ok(
    byId.t13.printPosition.centerY > tightById.t13.printPosition.centerY,
    'Increasing vertical spacing must move lower-row tables downward'
  );
  assert.ok(
    spacious.axisSpacing.horizontal.movedNegativeCount > 0 &&
      spacious.axisSpacing.horizontal.movedPositiveCount > 0,
    'Horizontal spacing must expand both sides from the chart center'
  );
  assert.ok(
    spacious.axisSpacing.vertical.movedNegativeCount > 0 &&
      spacious.axisSpacing.vertical.movedPositiveCount > 0,
    'Vertical spacing must expand both sides from the chart center'
  );
  assert.deepEqual(
    spacious.tables.map(table => table.printPosition.radius),
    tight.tables.map(table => table.printPosition.radius),
    'Axis spacing must not resize tables'
  );
  assert.ok(spacious.spacingMetrics.minimumHorizontalTableGapMm >= 12);
  assert.ok(spacious.spacingMetrics.minimumVerticalTableGapMm >= 12);
}

function checkCenterAisleStaysEightMmWider() {
  const state = {
    guests: [],
    tables: [
      makeTable('head', '1桌'),
      makeTable('t11', '11桌'),
      makeTable('t12', '12桌'),
      makeTable('t2', '2桌'),
      makeTable('t3', '3桌'),
      makeTable('t14', '14桌'),
      makeTable('t4', '4桌'),
    ],
    tablePositions: {
      head: { x: 795, y: 180 },
      t11: { x: 115, y: 720 },
      t12: { x: 455, y: 720 },
      t2: { x: 1135, y: 720 },
      t3: { x: 1475, y: 720 },
      t14: { x: 455, y: 1090 },
      t4: { x: 1135, y: 1090 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const base = buildFloorDesignLayoutModel(state, { autoSpacing: false });
  const model = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 25,
    minVerticalTableGapMm: 14,
  });
  const baseById = Object.fromEntries(base.tables.map(table => [table.id, table]));
  const byId = Object.fromEntries(model.tables.map(table => [table.id, table]));
  const centerX = byId.head.printPosition.centerX;
  const leftInnerDistance = centerX - byId.t12.printPosition.centerX;
  const rightInnerDistance = byId.t2.printPosition.centerX - centerX;
  const leftColumnGap = byId.t12.printPosition.centerX - byId.t11.printPosition.centerX;
  const centerAisleGap = byId.t2.printPosition.centerX - byId.t12.printPosition.centerX;

  assert.equal(
    model.axisSpacing.horizontal.anchorCount,
    1,
    'A centered head table above the regular rows must be an independent horizontal anchor'
  );
  assert.equal(
    byId.head.printPosition.centerX,
    baseById.head.printPosition.centerX,
    'Horizontal spacing must keep the centered head table fixed'
  );
  assert.ok(
    Math.abs(leftInnerDistance - rightInnerDistance) <= 0.001,
    '12桌 and 2桌 columns must move toward the center aisle symmetrically'
  );
  assert.ok(
    Math.abs(centerAisleGap - leftColumnGap - 8) <= 0.002,
    'The center aisle between 12桌 and 2桌 columns must stay 8 mm wider'
  );
  assert.equal(
    model.axisSpacing.horizontal.actualMinimumGapMm,
    25,
    'A 25 mm horizontal setting must preserve 25 mm ordinary column gaps'
  );
  assert.equal(
    model.axisSpacing.horizontal.actualCenterAisleGapMm,
    33,
    'A 25 mm horizontal setting must produce a fixed 33 mm center aisle'
  );
  assert.equal(
    byId.t12.printPosition.centerX,
    byId.t14.printPosition.centerX,
    '12桌 vertical column must stay aligned after moving inward'
  );
  assert.equal(
    byId.t2.printPosition.centerX,
    byId.t4.printPosition.centerX,
    '2桌 vertical column must stay aligned after moving inward'
  );
  assert.deepEqual(
    model.tables.map(table => table.printPosition.radius),
    base.tables.map(table => table.printPosition.radius),
    'Moving the inner columns toward the center aisle must not resize tables'
  );
}

function checkAutoSpacingPreservesCanvasTopology() {
  const guests = Array.from({ length: 16 }, (_, index) =>
    makeGuest(
      `spacing-${index + 1}`,
      `桌距賓客${index + 1}`,
      index % 2 === 0 ? '新郎親友' : '新娘親友',
      index < 8 ? 'a' : 'b'
    )
  );
  const state = {
    guests,
    tables: [
      makeTable('a', '2桌', guests.slice(0, 8).map(guest => guest.id)),
      makeTable('b', '3桌', guests.slice(8).map(guest => guest.id)),
    ],
    tablePositions: {
      a: { x: 700, y: 900 },
      b: { x: 900, y: 900 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const tight = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 0,
    minVerticalTableGapMm: 0,
  });
  const spacious = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 16,
    minVerticalTableGapMm: 0,
  });
  const disabled = buildFloorDesignLayoutModel(state, {
    autoSpacing: false,
    minHorizontalTableGapMm: 12,
    minVerticalTableGapMm: 12,
  });

  assert.deepEqual(
    spacious.tables.map(table => table.id),
    ['a', 'b'],
    'Auto spacing must preserve the interactive canvas table order'
  );
  assert.deepEqual(
    spacious.tables.map(table => table.sourcePosition),
    tight.tables.map(table => table.sourcePosition),
    'Changing export spacing must not modify interactive canvas source positions'
  );
  assert.ok(
    spacious.spacingMetrics.minimumHorizontalTableGapMm >= 16,
    'Resolved export must satisfy the requested horizontal table gap when A4 has enough room'
  );
  assert.equal(disabled.breathingScale, 1, 'Disabling auto spacing must preserve the requested base scale');
  assert.equal(disabled.autoSpacing, false);
  assert.equal(spacious.positionTransform.scalePxToMm, tight.positionTransform.scalePxToMm);
  assert.deepEqual(
    spacious.tables.map(table => table.printPosition.radius),
    tight.tables.map(table => table.printPosition.radius),
    'Auto spacing must move table centers without changing table sizes'
  );
  assert.notDeepEqual(
    spacious.tables.map(table => table.printPosition),
    tight.tables.map(table => table.printPosition),
    'A larger minimum table gap must visibly move table centers'
  );
  assertTablesInsideContentFrame(spacious);
}

function checkVenueElementsStayCanvasAnchoredDuringAlignedSpacing() {
  const state = {
    guests: [],
    tables: [
      makeTable('left', '2桌'),
      makeTable('right', '3桌'),
    ],
    tablePositions: {
      left: { x: 700, y: 900 },
      right: { x: 900, y: 900 },
    },
    venueElements: [
      { id: 'entry', type: 'rectangle', label: '入口', x: 500, y: 760, width: 140, height: 70 },
      { id: 'pillar-a', type: 'pillar', label: '圓柱', x: 1160, y: 1040, width: 90, height: 90 },
    ],
    unassignedGuestIds: [],
    partyRows: [],
  };
  const tight = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 0,
    minVerticalTableGapMm: 0,
  });
  const spacious = buildFloorDesignLayoutModel(state, {
    layoutMode: 'aligned-grid',
    minHorizontalTableGapMm: 18,
    minVerticalTableGapMm: 0,
  });

  assert.equal(tight.venueElements.length, 2);
  assert.deepEqual(
    spacious.venueElements.map(element => element.sourceBox),
    tight.venueElements.map(element => element.sourceBox),
    'Export spacing must not rewrite venue object source canvas boxes'
  );
  assert.deepEqual(
    spacious.venueElements.map(element => element.printBox),
    tight.venueElements.map(element => element.printBox),
    'According-to-settings spacing must not move venue objects with table gap expansion'
  );
  assert.notDeepEqual(
    spacious.tables.map(table => table.printPosition),
    tight.tables.map(table => table.printPosition),
    'The fixture must still prove table centers move when export spacing changes'
  );
  assert.notEqual(
    spacious.layoutSignature,
    tight.layoutSignature,
    'Venue-stable aligned spacing must still produce a distinct layout signature for the moved tables'
  );
}

function checkVenueObjectSizingFontAndEditedTableGeometryExport() {
  const model = buildFloorDesignLayoutModel({
    guests: [],
    tables: [
      makeTable('long-rotated', '旋轉長桌', [], 'long', { rotation: 90 }),
      makeTable('custom-edited', '自訂桌', [], 'custom', {
        rotation: 30,
        customShape: EDITED_CUSTOM_SHAPE,
      }),
    ],
    tablePositions: {
      'long-rotated': { x: 420, y: 560 },
      'custom-edited': { x: 780, y: 940 },
    },
    venueElements: [
      { id: 'entry', type: 'rectangle', label: '入口', x: 360, y: 360, width: 320, height: 140, labelFontSize: MAX_VENUE_LABEL_FONT_SIZE, rotation: 35 },
      { id: 'stage-label', type: 'rectangle', label: '舞台', x: 180, y: 90, width: 1500, height: 72, labelFontSize: 24 },
      { id: 'small-label', type: 'pillar', label: '小字', x: 1080, y: 980, width: 92, height: 92, labelFontSize: 10 },
      { id: 'empty-label', type: 'rectangle', label: '', x: 1120, y: 1080, width: 180, height: 72, labelFontSize: 14 },
      { id: 'custom-shape', type: 'custom-shape', label: '自訂形', x: 840, y: 720, width: 180, height: 96, labelFontSize: 18, rotation: 15, customShape: EDITED_VENUE_CUSTOM_SHAPE },
    ],
    unassignedGuestIds: [],
    partyRows: [],
  }, { autoSpacing: false });
  const entry = model.venueElements.find(element => element.id === 'entry');
  const stage = model.venueElements.find(element => element.id === 'stage-label');
  const smallLabel = model.venueElements.find(element => element.id === 'small-label');
  const emptyLabel = model.venueElements.find(element => element.id === 'empty-label');
  const customShapeVenue = model.venueElements.find(element => element.id === 'custom-shape');
  const longTable = model.tables.find(table => table.id === 'long-rotated');
  const customTable = model.tables.find(table => table.id === 'custom-edited');

  assert.equal(entry.sourceBox.width, 320, 'Resized venue object width must remain in export source box');
  assert.equal(entry.sourceBox.height, 140, 'Resized venue object height must remain in export source box');
  assert.equal(entry.labelFontSize, MAX_VENUE_LABEL_FONT_SIZE, 'Venue label font size must carry the larger max into the export model');
  assert.ok(
    entry.labelFontSize > (26.4 * 96 / 72),
    'Venue label font size max must be larger than the wedding floor chart title reference'
  );
  assert.equal(stage.label, '舞台', 'User-created venue object labeled 舞台 must remain in the export model');
  assert.equal(emptyLabel.label, '', 'Manually cleared venue object labels must remain empty in the export model');
  assert.equal(customShapeVenue.type, 'custom-shape', 'Custom-shape venue object type must remain in the export model');
  assert.equal(customShapeVenue.sourceBox.width, 180, 'Custom-shape venue object width must export from the canvas state');
  assert.equal(customShapeVenue.sourceBox.height, 96, 'Custom-shape venue object height must export from the canvas state');
  assert.deepEqual(customShapeVenue.customShape.points, EDITED_VENUE_CUSTOM_SHAPE.points, 'Custom-shape venue edited points must remain in the export model');
  assert.equal(stage.sourceBox.width, 1500, 'Stage-labeled venue object width above the old 1200 cap must export from the canvas state');
  assert.ok(
    entry.printLabelFontSize > smallLabel.printLabelFontSize,
    'Larger venue label font size must produce a larger print font size'
  );
  assert.equal(longTable.rotation, 90, 'Table rotation must be preserved in the layout model');
  assert.equal(longTable.printGeometry.rotation, 90, 'Table rotation must be preserved in print geometry');
  assert.equal(longTable.printGeometry.surface.kind, 'rect');
  assert.equal(longTable.printGeometry.surface.rotation, 90, 'Rotated long table surface must export its direction');
  assert.equal(customTable.printGeometry.surface.kind, 'polygon');
  assert.equal(
    customTable.printGeometry.surface.points.length,
    EDITED_CUSTOM_SHAPE.surface.points.length,
    'Edited custom table polygon must be used instead of the default custom table shape'
  );
  assert.ok(
    customTable.customShapeSignature.includes('surface:130,34;232,112;190,232;70,210;30,96'),
    'Edited custom table shape must be represented in the export signature'
  );
  assert.match(model.layoutSignature, /custom-shape@自訂形@15/);
  assert.match(model.layoutSignature, /shape:v1\|8,10;66,8;96,45;70,92;16,82/);
  assert.match(model.layoutSignature, /rot:90/);
  assert.match(model.layoutSignature, /shape:v1\|surface:130,34;232,112;190,232;70,210;30,96/);
}

function checkTableTypesProduceDistinctGeometry() {
  const types = ['round', 'long', 'square', 'oval', 'head', 'custom'];
  const model = buildFloorDesignLayoutModel({
    guests: [],
    tables: types.map((type, index) => makeTable('t-' + type, String(index + 1) + '桌', [], type)),
    tablePositions: Object.fromEntries(types.map((type, index) => [
      't-' + type,
      { x: 180 + index * 250, y: 820 + (index % 2) * 320 },
    ])),
    unassignedGuestIds: [],
    partyRows: [],
  }, { autoSpacing: false });
  const byType = Object.fromEntries(model.tables.map(table => [table.type, table]));

  assert.equal(byType.round.printGeometry.surface.kind, 'circle');
  assert.equal(byType.long.printGeometry.surface.kind, 'rect');
  assert.ok(
    byType.long.printGeometry.surface.width > byType.long.printGeometry.surface.height,
    'Long tables must export a wide rectangular center instead of a circle'
  );
  assert.equal(byType.square.printGeometry.surface.kind, 'rect');
  assertAlmostEqual(
    byType.square.printGeometry.surface.width,
    byType.square.printGeometry.surface.height,
    'Square tables must export a square center'
  );
  assert.equal(byType.oval.printGeometry.surface.kind, 'ellipse');
  assert.ok(
    byType.oval.printGeometry.surface.rx > byType.oval.printGeometry.surface.ry,
    'Oval tables must export a horizontally stretched ellipse'
  );
  assert.equal(byType.head.printGeometry.surface.kind, 'ellipse');
  assert.equal(byType.head.printGeometry.accents.length, 1, 'Head table geometry must keep its accent layer');
  assert.equal(byType.custom.printGeometry.surface.kind, 'polygon');
  assert.equal(byType.custom.printGeometry.surface.points.length, 6, 'Custom tables must export their polygon geometry');
  assert.ok(model.layoutSignature.includes('t-long@long@'), 'Layout signature must include table type changes');
}

function checkTableOverridesAffectOnlyExportPrintPositionsInBothModes() {
  const state = {
    guests: [],
    tables: [
      makeTable('t1', '1桌'),
      makeTable('t2', '2桌'),
      makeTable('t3', '3桌'),
    ],
    tablePositions: {
      t1: { x: 240, y: 360 },
      t2: { x: 640, y: 360 },
      t3: { x: 1040, y: 360 },
    },
    unassignedGuestIds: [],
    partyRows: [],
  };
  const stateSnapshot = JSON.stringify(state);

  for (const layoutMode of ['source-position', 'aligned-grid']) {
    const options = {
      layoutMode,
      minHorizontalTableGapMm: 12,
      minVerticalTableGapMm: 8,
    };
    const base = buildFloorDesignLayoutModel(state, options);
    const baseTable = base.tables.find(table => table.id === 't1');
    const untouchedBaseTable = base.tables.find(table => table.id === 't2');
    const visibleRadius = baseTable.printPosition.seatOrbitRadius ?? baseTable.printPosition.radius;
    const baseVisibleBox = {
      x: baseTable.printPosition.centerX - visibleRadius,
      y: baseTable.printPosition.centerY - visibleRadius,
      diameter: visibleRadius * 2,
    };
    const target = {
      x: Math.min(
        base.contentFrame.x + base.contentFrame.width - baseVisibleBox.diameter - 1,
        baseVisibleBox.x + 6
      ),
      y: Math.min(
        base.contentFrame.y + base.contentFrame.height - baseVisibleBox.diameter - 1,
        baseVisibleBox.y + 8
      ),
    };
    const adjusted = buildFloorDesignLayoutModel(state, {
      ...options,
      tableOverrides: {
        t1: target,
      },
    });
    const adjustedTable = adjusted.tables.find(table => table.id === 't1');
    const untouchedAdjustedTable = adjusted.tables.find(table => table.id === 't2');
    const adjustedRadius = adjustedTable.printPosition.seatOrbitRadius ?? adjustedTable.printPosition.radius;

    assert.equal(adjustedTable.printPosition.centerX - adjustedRadius, target.x, layoutMode + ' must apply the table X override');
    assert.equal(adjustedTable.printPosition.centerY - adjustedRadius, target.y, layoutMode + ' must apply the table Y override');
    assert.deepEqual(untouchedAdjustedTable.sourcePosition, untouchedBaseTable.sourcePosition);
    assert.deepEqual(untouchedAdjustedTable.printPosition, untouchedBaseTable.printPosition);
    assert.notEqual(adjusted.layoutSignature, base.layoutSignature);
    assert.match(adjusted.layoutSignature, /tableOverrides:t1:/);
    assertTableSeatOrbitsInsideContentFrame(adjusted);

    const clamped = buildFloorDesignLayoutModel(state, {
      ...options,
      tableOverrides: {
        t1: { x: -999, y: -999 },
      },
    });
    assertTableSeatOrbitsInsideContentFrame(clamped);
  }

  const sourceBase = buildFloorDesignLayoutModel(state, { layoutMode: 'source-position' });
  const alignedBase = buildFloorDesignLayoutModel(state, { layoutMode: 'aligned-grid' });
  assert.notEqual(sourceBase.baseLayoutSignature, alignedBase.baseLayoutSignature);
  assert.notEqual(
    buildFloorDesignTableOverrideStorageKey(sourceBase.baseLayoutSignature),
    buildFloorDesignTableOverrideStorageKey(alignedBase.baseLayoutSignature),
    'Each layout mode must keep an independent table override storage key'
  );
  assert.equal(JSON.stringify(state), stateSnapshot, 'Table overrides must not mutate AppState table positions');
}

function checkManualAdjustmentsCanReachPrintDateBoundary() {
  const state = {
    guests: [makeGuest('g-manual', '上移賓客', '新郎親友', 't1')],
    tables: [makeTable('t1', '2桌', ['g-manual'])],
    tablePositions: {
      t1: { x: 760, y: 920 },
    },
    venueElements: [
      { id: 'entrance-sign', type: 'rectangle', label: '入口', x: 420, y: 420, width: 180, height: 72, labelFontSize: 24 },
    ],
    unassignedGuestIds: [],
    partyRows: [],
  };
  const base = buildFloorDesignLayoutModel(state);
  const manualFrame = base.manualAdjustmentFrame;
  const target = {
    x: manualFrame.x + 2,
    y: manualFrame.y,
  };
  const adjusted = buildFloorDesignLayoutModel(state, {
    labelOverrides: {
      'g-manual': target,
    },
    venueElementOverrides: {
      'entrance-sign': target,
    },
  });
  const label = adjusted.tables[0].seatLabels.find(item => item.guestId === 'g-manual');
  const venue = adjusted.venueElements.find(item => item.id === 'entrance-sign');

  assertManualAdjustmentFrame(base, 'manual adjustment fixture');
  assert.ok(base.tables[0].seatLabels.every(item => item.labelBox.y >= base.contentFrame.y - 0.001));
  assertAlmostEqual(label.labelBox.y, target.y, 'Manual label override must be allowed above the content frame');
  assertAlmostEqual(venue.printBox.y, target.y, 'Manual venue override must be allowed above the content frame');
  assert.ok(label.labelBox.y < adjusted.contentFrame.y, 'Manual label override should sit in the header-adjacent area');
  assert.ok(venue.printBox.y < adjusted.contentFrame.y, 'Manual venue override should sit in the header-adjacent area');
  assert.match(adjusted.layoutSignature, /labelOverrides:g-manual:/);
  assert.match(adjusted.layoutSignature, /venueOverrides:entrance-sign:/);
}

function checkEmptyStateDoesNotCrash() {
  const model = buildFloorDesignLayoutModel({
    guests: [],
    tables: [],
    tablePositions: {},
    unassignedGuestIds: [],
    partyRows: [],
  });

  assert.deepEqual(model.tables, []);
  assert.equal(model.positionTransform.type, 'uniform-scale-translate');
  assert.equal(model.breathingScale, 1);
}

checkCanvasSizeDrivesExportFrame();
checkStoredPositionsRemainSourceOfTruth();
checkDefaultSourcePositionPreservesIrregularVectors();
checkDefaultFallbackOnlyWhenMissing();
checkCanvasMappingKeepsFixedTableSize();
checkSeatDotsAndGuestPayloadStayAttachedToTables();
checkCrowdedTablesStillUseNearbyLabels();
checkOneTableUsesRegularLabelsWhenExplicitMainExists();
checkOneTableUsesRegularLabelsWithoutExplicitMain();
checkAxisSpacingPreservesRowsAndColumns();
checkCenterAisleStaysEightMmWider();
checkAutoSpacingPreservesCanvasTopology();
checkVenueElementsStayCanvasAnchoredDuringAlignedSpacing();
checkVenueObjectSizingFontAndEditedTableGeometryExport();
checkTableTypesProduceDistinctGeometry();
checkTableOverridesAffectOnlyExportPrintPositionsInBothModes();
checkManualAdjustmentsCanReachPrintDateBoundary();
checkEmptyStateDoesNotCrash();

console.log('Floor design source-position layout checks passed');
