import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, defaultTablePosition } from '../src/utils/constants.js';
import {
  buildBuiltInExampleEventInput,
  buildBuiltInExampleWorkspaceSettings,
} from '../src/utils/builtInExampleActivity.js';
import * as imageExport from '../src/utils/floorDesignImageExport.js';
import * as layout from '../src/utils/floorDesignLayoutModel.js';
import * as labelStore from '../src/utils/floorDesignLabelOverrides.js';
import * as tableStore from '../src/utils/floorDesignTableOverrides.js';
import * as venueStore from '../src/utils/floorDesignVenueOverrides.js';
import { resolveFloorDesignPreviewDragCommit } from '../src/utils/floorDesignPreviewGestures.js';
import { DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS } from '../src/utils/workspaceSettings.js';

const BACKGROUND_PNG = readFileSync(new URL('../public/floor-design-background/OUTPUT.png', import.meta.url));
const BACKGROUND_DATA_URL = `data:image/png;base64,${BACKGROUND_PNG.toString('base64')}`;
// The lowest ink of the artwork header (the heart) in the 1055x1491 OUTPUT.png, which
// is stretched over the whole page. Measured from the file, not from the layout code.
const ARTWORK_HEADER_BOTTOM_RATIO = 421 / 1491;
const LAYOUT_MODES = ['source-position', 'aligned-grid'];
// Full 10-seat tables at default positions that have enough spare room to clear the header.
const MUST_CLEAR_FULL_TABLE_COUNTS = [1, 2, 6, 12];
const EPSILON = 0.002;

const exampleState = buildBuiltInExampleEventInput(new Date(2026, 0, 1)).appState;
const exampleSettings = buildBuiltInExampleWorkspaceSettings().floorDesignExport;

function floorDesignOptions(settings, layoutMode, extra = {}) {
  return {
    layoutMode,
    minHorizontalTableGapMm: settings.horizontal,
    minVerticalTableGapMm: settings.vertical,
    guestNameFontScale: settings.guestNameFontScale,
    showTableOccupancy: settings.showTableOccupancy,
    contentOffsetY: settings.contentOffsetY,
    centerAisleGap: settings.centerAisleGap,
    canvasWidth: DEFAULT_CANVAS_WIDTH,
    canvasHeight: DEFAULT_CANVAS_HEIGHT,
    ...extra,
  };
}

/** Full tables at the positions the canvas gives new tables. */
function fullTablesState(count) {
  const guests = [];
  const tables = Array.from({ length: count }, (_, tableIndex) => {
    const guestIds = Array.from({ length: 10 }, (__, seatIndex) => {
      const id = `g${tableIndex}-${seatIndex}`;
      guests.push({ id, name: `賓客姓名${tableIndex}-${seatIndex}`, category: '新郎親友' });
      return id;
    });
    return { id: `t${tableIndex}`, label: `${tableIndex + 1}桌`, seats: 10, guestIds, type: 'round' };
  });

  return {
    guests,
    tables,
    tablePositions: Object.fromEntries(tables.map((table, index) => [table.id, defaultTablePosition(index)])),
  };
}

function buildArtifact(state, floorDesign, extra = {}) {
  return imageExport.buildFloorDesignSvgExport(state, { date: new Date(2026, 0, 1), floorDesign, ...extra });
}

/** Bottom of the artwork title and of the couple's names as the SVG actually draws them. */
function headerBottom({ svg, layoutModel }) {
  const nameY = Number(svg.match(/wfp-design-couple-name--groom"\s+x="[\d.]+"\s+y="([\d.]+)"/)[1]);
  const scale = Number(svg.match(/--wfp-page-scale:([\d.]+)/)[1]);
  return Math.max(ARTWORK_HEADER_BOTTOM_RATIO * layoutModel.page.height, nameY + 8.5 * scale * 0.5);
}

// WebKit does not pass `dominant-baseline` from <text> down to <tspan>, so the Chinese
// part of a name is drawn higher, over the artwork title, unless each tspan sets it.
function checkCoupleNameSpansKeepTheNameBaseline() {
  const { svg } = buildArtifact(exampleState, floorDesignOptions(exampleSettings, 'aligned-grid'), {
    coupleNames: { groomName: '王小明', brideName: 'Amy 陳' },
  });
  const names = [...svg.matchAll(/<text class="wfp-design-couple-name [^>]*>([\s\S]*?)<\/text>/g)];
  assert.equal(names.length, 2, 'both couple names are drawn');
  const spans = names.flatMap(([, content]) => content.match(/<tspan[^>]*>/g) ?? []);
  assert.equal(spans.length, 2, 'the Chinese names are drawn in tspans');
  spans.forEach(span => assert.match(span, /dominant-baseline="central"/, `name baseline on ${span}`));
}

function topOfTable(table) {
  return Math.min(
    table.printGeometry.bounds.top,
    ...table.seatDots.map(dot => dot.printPoint.y - Math.max(0.9, dot.dotRadius)),
  );
}

function assertHeaderClear(artifact, label, { skipTableIds = new Set() } = {}) {
  const limit = headerBottom(artifact);
  artifact.layoutModel.tables
    .filter(table => !skipTableIds.has(table.id))
    .forEach(table => {
      assert.ok(
        topOfTable(table) >= limit - EPSILON,
        `${label}: table ${table.label} starts at ${topOfTable(table).toFixed(2)}mm, inside the header (ends ${limit.toFixed(2)}mm)`,
      );
      table.seatLabels.forEach(seatLabel => {
        assert.ok(
          seatLabel.labelBox.y >= limit - EPSILON,
          `${label}: label ${seatLabel.guestName} starts at ${seatLabel.labelBox.y}mm, inside the header (ends ${limit.toFixed(2)}mm)`,
        );
      });
    });
}

function intrudesHeader(artifact) {
  const limit = headerBottom(artifact);
  return artifact.layoutModel.tables.some(table => (
    topOfTable(table) < limit - EPSILON
      || table.seatLabels.some(seatLabel => seatLabel.labelBox.y < limit - EPSILON)
  ));
}

function headerWarning({ layoutModel }) {
  return layoutModel.warnings.find(warning => warning.code === 'floor-design-header-space');
}

function assertHeaderClearOrExplained(artifact, label) {
  const warning = headerWarning(artifact);
  if (intrudesHeader(artifact)) {
    assert.ok(warning, `${label}: the header is still covered and no header-space warning is raised`);
  }
  if (warning) {
    assert.ok(warning.details.unsatisfiedConstraints.includes('header-space'), `${label}: warning id`);
    assert.match(warning.message, /畫布/, `${label}: the warning must say what to do`);
    assert.match(warning.message, /拖/, `${label}: the warning must say what to do`);
  }
}

// Charts with spare room must clear the header completely.
function checkHeaderStaysClear() {
  for (const layoutMode of LAYOUT_MODES) {
    for (const [name, settings] of [['app defaults', DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS], ['example', exampleSettings]]) {
      const defaults = { ...DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS, ...settings };
      const example = buildArtifact(exampleState, floorDesignOptions(defaults, layoutMode));
      assertHeaderClear(example, `example activity, ${name}, ${layoutMode}`);
      assert.equal(headerWarning(example), undefined, `example activity, ${name}, ${layoutMode}: no header warning`);

      for (const count of MUST_CLEAR_FULL_TABLE_COUNTS) {
        const artifact = buildArtifact(fullTablesState(count), floorDesignOptions(defaults, layoutMode));
        assertHeaderClear(artifact, `${count} tables, ${name}, ${layoutMode}`);
      }
      for (const count of [20, 30, 40, 60]) {
        const artifact = buildArtifact(fullTablesState(count), floorDesignOptions(defaults, layoutMode));
        assertHeaderClearOrExplained(artifact, `${count} tables, ${name}, ${layoutMode}`);
        if (count >= 30) {
          assert.ok(
            artifact.layoutModel.warnings.length > 0,
            `${count} full tables cannot fit without overlap and must raise a warning (${layoutMode})`,
          );
        }
      }
    }
  }
}

function checkOtherCanvasShapes() {
  for (const [width, height] of [[2560, 1440], [2400, 2400], [1200, 3000]]) {
    for (const layoutMode of LAYOUT_MODES) {
      const floorDesign = floorDesignOptions(DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS, layoutMode, {
        canvasWidth: width,
        canvasHeight: height,
      });
      assertHeaderClear(buildArtifact(fullTablesState(2), floorDesign), `${width}x${height} ${layoutMode}`);
      assertHeaderClearOrExplained(buildArtifact(fullTablesState(8), floorDesign), `${width}x${height} ${layoutMode}`);
    }
  }
}

const SWEEP_NAMES = {
  zh: ['歐陽詩涵', '王小明', '司徒浩然家屬代表', '林美華', '張簡文彥'],
  en: ['Christopher Alexander Montgomery', 'Elizabeth Wang', 'Bartholomew Featherstonehaugh', 'Amy Li'],
};

/** Tables laid out on a grid across the canvas, or at the positions new tables get. */
function sweepState({ count, seats, names, width, height, placement, stageY }) {
  const columns = Math.ceil(Math.sqrt(count * width / height));
  const rows = Math.ceil(count / columns);
  const guests = [];
  const tablePositions = {};
  const tables = Array.from({ length: count }, (_, index) => {
    const guestIds = Array.from({ length: seats }, (__, seat) => {
      const id = `g${index}_${seat}`;
      const pool = SWEEP_NAMES[names];
      guests.push({ id, name: pool[(index + seat) % pool.length], category: '男方親友' });
      return id;
    });
    if (placement === 'grid') {
      tablePositions[`t${index}`] = {
        x: 60 + (index % columns) * ((width - 300) / Math.max(1, columns - 1)),
        y: 80 + Math.floor(index / columns) * ((height - 300) / Math.max(1, rows - 1)),
      };
    }
    return { id: `t${index}`, label: `${index + 1}桌`, type: 'round', seats, guestIds };
  });
  const venueElements = stageY === undefined
    ? []
    : [{ id: 'stage', type: 'stage', label: '舞台', x: width / 2 - 200, y: stageY, width: 400, height: 80, rotation: 0 }];

  return { guests, tables, tablePositions, venueElements };
}

const sweepDesign = (layoutMode, width, height, extra = {}) => floorDesignOptions(
  { ...exampleSettings, contentOffsetY: 0 },
  layoutMode,
  { canvasWidth: width, canvasHeight: height, ...extra },
);

function circleTouchesBox(x, y, radius, box) {
  const nearestX = Math.max(box.x, Math.min(x, box.x + box.width));
  const nearestY = Math.max(box.y, Math.min(y, box.y + box.height));
  return Math.hypot(nearestX - x, nearestY - y) < radius - 0.01;
}

/** What makes guest names hard to read. */
function readability({ tables, spacingMetrics }) {
  const labels = tables.flatMap(table => table.seatLabels.map(item => ({ ...item.labelBox, tableId: table.id })));
  const result = { nameOnOtherSeat: 0, nameOnOtherTable: 0, nameOnName: 0, appCollisions: spacingMetrics.collisionCount, tableOverlaps: new Set() };

  labels.forEach((box, index) => {
    labels.slice(index + 1).forEach(other => {
      if (box.x + box.width - 0.05 > other.x && other.x + other.width - 0.05 > box.x
        && box.y + box.height - 0.05 > other.y && other.y + other.height - 0.05 > box.y) result.nameOnName += 1;
    });
    tables.forEach(table => {
      if (table.id === box.tableId) return;
      const { centerX, centerY, radius } = table.printPosition;
      if (circleTouchesBox(centerX, centerY, radius, box)) result.nameOnOtherTable += 1;
      table.seatDots.forEach(dot => {
        if (circleTouchesBox(dot.printPoint.x, dot.printPoint.y, dot.dotRadius, box)) result.nameOnOtherSeat += 1;
      });
    });
  });
  tables.forEach((first, index) => {
    tables.slice(index + 1).forEach(second => {
      const distance = Math.hypot(
        first.printPosition.centerX - second.printPosition.centerX,
        first.printPosition.centerY - second.printPosition.centerY,
      );
      if (distance < first.printPosition.seatOrbitRadius + second.printPosition.seatOrbitRadius - 0.01) {
        result.tableOverlaps.add(`${first.id}+${second.id}`);
      }
    });
  });

  return result;
}

function assertNoLessReadable(state, floorDesign, label) {
  const plain = buildArtifact(state, { ...floorDesign, avoidHeader: false });
  const avoided = buildArtifact(state, floorDesign);
  const before = readability(plain.layoutModel);
  const after = readability(avoided.layoutModel);

  for (const metric of ['nameOnOtherSeat', 'nameOnOtherTable', 'nameOnName', 'appCollisions']) {
    assert.ok(after[metric] <= before[metric], `${label}: ${metric} ${before[metric]} -> ${after[metric]}`);
  }
  const added = [...after.tableOverlaps].filter(pair => !before.tableOverlaps.has(pair));
  assert.deepEqual(added, [], `${label}: tables newly overlap`);
  avoided.layoutModel.tables.forEach((table, index) => {
    assert.ok(
      table.printPosition.seatOrbitRadius >= plain.layoutModel.tables[index].printPosition.seatOrbitRadius * 0.95,
      `${label}: table ${table.label} shrank by more than 5%`,
    );
  });
  assertHeaderClearOrExplained(avoided, label);
}

function checkNamesStayAsReadableAsWithoutHeaderAvoidance() {
  const failures = [];
  let fixtures = 0;
  const run = (state, floorDesign, label) => {
    fixtures += 1;
    try {
      assertNoLessReadable(state, floorDesign, label);
    } catch (error) {
      failures.push(error.message.split('\n')[0]);
    }
  };

  for (const [width, height] of [[1850, 2400], [2560, 1440], [3000, 1200], [1600, 1000]]) {
    for (const layoutMode of LAYOUT_MODES) {
      for (const count of [10, 12, 20, 25, 30]) {
        for (const seats of [10, 12]) {
          for (const names of ['zh', 'en']) {
            for (const placement of ['grid', 'default']) {
              run(
                sweepState({ count, seats, names, width, height, placement }),
                sweepDesign(layoutMode, width, height),
                `${count}x${seats} ${names} ${width}x${height} ${placement} ${layoutMode}`,
              );
            }
          }
        }
      }
      for (const stageY of [40, height * 0.3, height * 0.55]) {
        run(
          sweepState({ count: 8, seats: 10, names: 'zh', width, height, placement: 'grid', stageY }),
          sweepDesign(layoutMode, width, height),
          `8 tables + stage at ${Math.round(stageY)} ${width}x${height} ${layoutMode}`,
        );
      }
    }
  }

  assert.equal(failures.length, 0, `${failures.length}/${fixtures} fixtures less readable, e.g. ${failures.slice(0, 4).join(' | ')}`);
}

// ---- Positions the user dragged ----

function dragFixtures() {
  return [
    ['example', exampleState, DEFAULT_CANVAS_WIDTH, DEFAULT_CANVAS_HEIGHT],
    ['20x12', sweepState({ count: 20, seats: 12, names: 'zh', width: 1850, height: 2400, placement: 'grid' }), 1850, 2400],
    ['12x10 landscape', sweepState({ count: 12, seats: 10, names: 'zh', width: 2560, height: 1440, placement: 'grid' }), 2560, 1440],
    ['6 tables + stage', sweepState({ count: 6, seats: 10, names: 'zh', width: 1850, height: 2400, placement: 'grid', stageY: 900 }), 1850, 2400],
  ];
}

const topLeftOfTable = table => ({
  x: table.printPosition.centerX - table.printPosition.seatOrbitRadius,
  y: table.printPosition.centerY - table.printPosition.seatOrbitRadius,
});
const tableById = (model, id) => model.tables.find(table => table.id === id);
const labelById = (model, guestId) => model.tables.flatMap(table => table.seatLabels).find(item => item.guestId === guestId);
const venueById = (model, id) => model.venueElements.find(element => element.id === id);

function assertSamePoint(actual, expected, label, tolerance = 0.01) {
  assert.ok(
    Math.abs(actual.x - expected.x) <= tolerance && Math.abs(actual.y - expected.y) <= tolerance,
    `${label}: (${actual.x.toFixed(3)}, ${actual.y.toFixed(3)}) instead of (${expected.x.toFixed(3)}, ${expected.y.toFixed(3)})`,
  );
}

function assertLabelsKeepTheirOffset(picture, stored, label) {
  picture.tables.forEach(table => {
    const reference = tableById(stored, table.id);
    table.seatLabels.forEach(item => {
      const was = labelById(stored, item.guestId).labelBox;
      assertSamePoint(
        { x: item.labelBox.x - table.printPosition.centerX, y: item.labelBox.y - table.printPosition.centerY },
        { x: was.x - reference.printPosition.centerX, y: was.y - reference.printPosition.centerY },
        `${label}: name ${item.guestId} moved away from table ${table.label}`,
      );
    });
  });
}

// Overrides saved before header avoidance are positions in the layout without it.
function checkDragsStoredBeforeHeaderAvoidanceFollowTheirTables() {
  for (const [name, state, width, height] of dragFixtures()) {
    for (const layoutMode of LAYOUT_MODES) {
      const floorDesign = sweepDesign(layoutMode, width, height);
      const old = extra => buildArtifact(state, { ...floorDesign, avoidHeader: false, ...extra }).layoutModel;
      const now = extra => buildArtifact(state, { ...floorDesign, ...extra }).layoutModel;
      const plain = old({});
      const [first] = plain.tables.filter(table => table.seatLabels.length > 0);
      const label = `${name} ${layoutMode}`;

      const labelOverrides = Object.fromEntries(first.seatLabels.map(item => (
        [item.guestId, { x: item.labelBox.x + 1, y: item.labelBox.y + 1 }]
      )));
      assertLabelsKeepTheirOffset(now({ labelOverrides }), old({ labelOverrides }), `${label}, dragged names`);

      // A dragged table (nudged 3mm), alone and together with dragged names.
      const nudged = topLeftOfTable(first);
      const tableOverrides = { [first.id]: { x: nudged.x + 3, y: nudged.y + 3 } };
      const nudgedLabels = Object.fromEntries(Object.entries(labelOverrides).map(([id, point]) => (
        [id, { x: point.x + 3, y: point.y + 3 }]
      )));
      for (const extra of [{ tableOverrides }, { tableOverrides, labelOverrides: nudgedLabels }]) {
        const picture = now(extra);
        const stored = old(extra);
        assertLabelsKeepTheirOffset(picture, stored, `${label}, dragged table`);
        const drop = tableById(picture, first.id).printPosition.centerY - tableById(now({}), first.id).printPosition.centerY;
        assert.ok(drop >= -0.01 && drop <= 3.01, `${label}: a table nudged 3mm must stay with its row, moved ${drop.toFixed(2)}mm`);
      }

      // A table dragged to the bottom of the page must not be pushed past the bottom row.
      const lowest = Math.max(...plain.tables.map(table => table.printPosition.centerY));
      const farAway = { [first.id]: { x: nudged.x, y: lowest - first.printPosition.seatOrbitRadius } };
      const bottomRow = Math.max(...now({}).tables.map(table => table.printPosition.centerY));
      const farDropped = tableById(now({ tableOverrides: farAway }), first.id).printPosition.centerY;
      assert.ok(farDropped <= bottomRow + 0.01, `${label}: table dragged to the bottom is at ${farDropped}mm, below the bottom row (${bottomRow}mm)`);

      // Venue objects follow the floor in source-position mode and never move in aligned mode.
      plain.venueElements.forEach(element => {
        const venueElementOverrides = { [element.id]: { x: element.printBox.x + 2, y: element.printBox.y + 2 } };
        const nudgeNow = venueById(now({ venueElementOverrides }), element.id).printBox.y
          - venueById(now({}), element.id).printBox.y;
        assert.ok(Math.abs(nudgeNow - 2) <= 2.01, `${label}: a venue object nudged 2mm moved ${nudgeNow.toFixed(2)}mm`);
        if (layoutMode === 'aligned-grid') {
          assertSamePoint(
            venueById(now({ venueElementOverrides }), element.id).printBox,
            venueById(old({ venueElementOverrides }), element.id).printBox,
            `${label}: venue object`,
          );
        }
      });
    }
  }
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

const STORES = {
  label: [labelStore, 'LabelOverride', 'labelOverrides'],
  table: [tableStore, 'TableOverride', 'tableOverrides'],
  venue: [venueStore, 'VenueOverride', 'venueElementOverrides'],
};

/** Saves like the preview does, then restores through a backup into another browser. */
function throughStorageAndBackup(overrides) {
  return Object.fromEntries(Object.entries(overrides).map(([type, values]) => {
    const [store, name, option] = STORES[type];
    const browser = memoryStorage();
    const restored = memoryStorage();
    const key = store[`buildFloorDesign${name}StorageKey`]('signature');
    store[`persistFloorDesign${name}s`](key, values, browser);
    store[`replaceAllFloorDesign${name}s`](store[`readAllFloorDesign${name}s`](browser), restored);
    return [option, store[`readFloorDesign${name}s`](key, restored)];
  }));
}

// A drag made now lands where it was dropped and stays there after reopening.
function checkNewDragsLandWhereDropped() {
  for (const [name, state, width, height] of dragFixtures()) {
    for (const layoutMode of LAYOUT_MODES) {
      for (const contentOffsetY of [0, 6]) {
        const floorDesign = { ...sweepDesign(layoutMode, width, height), contentOffsetY };
        const overrides = { label: {}, table: {}, venue: {} };
        const build = () => buildArtifact(state, { ...floorDesign, ...throughStorageAndBackup(overrides) }).layoutModel;
        const label = `${name} ${layoutMode} offset ${contentOffsetY}`;
        const drag = (type, id, delta, seen) => {
          const model = build();
          let dropped;
          let commit;
          if (type === 'label') {
            // Desktop: the visible top-left is clamped to the manual adjustment frame.
            const box = labelById(model, id).labelBox;
            const frame = layout.getManualAdjustmentFrame(model);
            dropped = {
              x: Math.min(Math.max(box.x + delta.x, frame.x), frame.x + frame.width - box.width),
              y: Math.min(Math.max(box.y + delta.y, frame.y), frame.y + frame.height - box.height),
            };
            commit = dropped;
          } else {
            // Touch, and desktop tables: the gesture resolver yields the commit point.
            const resolution = resolveFloorDesignPreviewDragCommit({
              layoutModel: model,
              selection: { type, id },
              delta,
              requestedContentOffsetY: contentOffsetY,
            });
            dropped = resolution.visiblePoint;
            commit = resolution.overridePoint;
          }
          overrides[type][id] = layout.toStoredOverridePoint(model, type, id, commit);
          seen(build(), dropped);
        };

        const [first, second] = build().tables.filter(table => table.seatLabels.length > 0);
        const guestId = first.seatLabels[0].guestId;
        const landedName = (model, at) => assertSamePoint(labelById(model, guestId).labelBox, at, `${label}: dragged name`);
        drag('label', guestId, { x: 5, y: 4 }, landedName);
        drag('label', guestId, { x: -3, y: -500 }, landedName);

        const landedTable = (model, at) => assertSamePoint(topLeftOfTable(tableById(model, first.id)), at, `${label}: dragged table`);
        drag('table', first.id, { x: 6, y: 5 }, landedTable);
        drag('table', first.id, { x: 0, y: -500 }, landedTable);
        drag('table', first.id, { x: 2, y: 9 }, landedTable);
        // A name on an already dragged table.
        drag('label', guestId, { x: 4, y: 7 }, landedName);
        if (second) {
          const other = second.seatLabels[0].guestId;
          drag('label', other, { x: -4, y: 3 }, (model, at) => assertSamePoint(labelById(model, other).labelBox, at, `${label}: second name`));
        }

        build().venueElements.forEach(element => {
          drag('venue', element.id, { x: 7, y: 8 }, (model, at) => (
            assertSamePoint(venueById(model, element.id).printBox, at, `${label}: dragged venue object`)
          ));
        });
      }
    }
  }
}

function checkLayoutThatAlreadyClearsTheHeaderIsUnchanged() {
  const state = {
    guests: [],
    tables: [{ id: 'a', label: '2桌', seats: 10, guestIds: [], type: 'round' }],
    tablePositions: { a: { x: 700, y: 900 } },
  };
  const { layoutModel } = buildArtifact(state, floorDesignOptions(DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS, 'source-position'));
  const { scalePxToMm, translateY } = layoutModel.positionTransform;
  assert.equal(
    layoutModel.tables[0].printPosition.centerY,
    Number(((900 + 130) * scalePxToMm + translateY).toFixed(3)),
  );
  assert.equal(scalePxToMm, 0.080025, 'A floor that already clears the header must keep the canvas scale');
}

function checkStoredKeysAndManualOverrides() {
  // Keys produced by the layout before the header fix. A change here orphans saved drags.
  const expectedKeys = {
    'source-position': 'wedding-floor-table-overrides:ojtiia',
    'aligned-grid': 'wedding-floor-table-overrides:1hakcya',
  };

  for (const layoutMode of LAYOUT_MODES) {
    const floorDesign = floorDesignOptions({ ...exampleSettings, contentOffsetY: 0 }, layoutMode);
    const base = buildArtifact(exampleState, floorDesign).layoutModel;
    assert.equal(
      tableStore.buildFloorDesignTableOverrideStorageKey(base.baseLayoutSignature),
      expectedKeys[layoutMode],
      `${layoutMode} override storage key must survive the header fix`,
    );

    // A position the user drags, deliberately inside the header area, stays put.
    const [headTable] = base.tables;
    const guestId = headTable.seatLabels[0].guestId;
    const tableTarget = { x: base.contentFrame.x + 4, y: base.contentFrame.y };
    const labelTarget = { x: base.contentFrame.x + 30, y: base.manualAdjustmentFrame.y };
    const tableOverrides = { [headTable.id]: layout.toStoredOverridePoint(base, 'table', headTable.id, tableTarget) };
    const dragged = buildArtifact(exampleState, { ...floorDesign, tableOverrides }).layoutModel;
    const adjusted = buildArtifact(exampleState, {
      ...floorDesign,
      tableOverrides,
      labelOverrides: { [guestId]: layout.toStoredOverridePoint(dragged, 'label', guestId, labelTarget) },
    }).layoutModel;
    const moved = adjusted.tables[0];
    const radius = moved.printPosition.seatOrbitRadius;

    assert.ok(Math.abs(moved.printPosition.centerX - radius - tableTarget.x) <= EPSILON, `${layoutMode} table override X`);
    assert.ok(Math.abs(moved.printPosition.centerY - radius - tableTarget.y) <= EPSILON, `${layoutMode} table override Y`);
    const movedLabel = adjusted.tables[0].seatLabels.find(item => item.guestId === guestId);
    assert.equal(movedLabel.labelBox.y, Number(labelTarget.y.toFixed(3)), `${layoutMode} label override Y`);
    assert.deepEqual(
      adjusted.tables.slice(1).map(table => table.printPosition),
      base.tables.slice(1).map(table => table.printPosition),
      `${layoutMode}: dragging one table must not move the others`,
    );
  }
}

/** Every href and CSS url() in the SVG markup that would need the network. */
function externalResources(svg) {
  const markup = svg.match(/<[^>]+>/g) ?? [];
  const styles = svg.match(/<style[\s\S]*?<\/style>/g) ?? [];
  const hrefs = markup.flatMap(tag => [...tag.matchAll(/\s(?:xlink:)?href\s*=\s*"([^"]*)"/g)].map(match => match[1]));
  const cssUrls = [...markup, ...styles].flatMap(chunk => (
    [...chunk.matchAll(/url\(\s*['"]?([^'")]*)/g)].map(match => match[1])
  ));
  return [...hrefs, ...cssUrls].filter(value => !/^(data:|#)/.test(value));
}

function response(body, { status = 200, type = 'image/png' } = {}) {
  return async () => new Response(body, { status, headers: { 'content-type': type } });
}

function recordingFetch(handler) {
  const requests = [];
  const fetchImpl = async url => {
    requests.push(url);
    return handler(url);
  };
  return { fetchImpl, requests };
}

async function checkExportedSvgIsSelfContained() {
  for (const base of ['/', '/wedding_seat/']) {
    const artifact = buildArtifact(exampleState, {}, {
      backgroundImageBaseUrl: `${base}floor-design-background/`,
    });
    assert.deepEqual(externalResources(artifact.svg), [`${base}floor-design-background/OUTPUT.png`]);

    const { fetchImpl, requests } = recordingFetch(response(BACKGROUND_PNG));
    const blob = await imageExport.createFloorDesignDownloadBlob(artifact, 'svg', { fetchImpl });
    const svg = await blob.text();

    assert.equal(blob.type, 'image/svg+xml;charset=utf-8');
    assert.deepEqual(externalResources(svg), [], 'Downloaded SVG must not reference anything outside itself');
    assert.ok(svg.includes(`href="${BACKGROUND_DATA_URL}"`), 'Downloaded SVG must embed the artwork bytes');
    assert.deepEqual(requests, [`${base}floor-design-background/OUTPUT.png`]);
    assert.ok(artifact.svg.includes(`href="${base}floor-design-background/OUTPUT.png"`), 'Preview keeps the URL');
  }
}

async function checkGuestTextIsNotTreatedAsAResource() {
  const state = fullTablesState(1);
  state.guests[0].name = 'url(x.png)';
  state.tables[0].label = 'url(y)';
  const artifact = buildArtifact(state, {}, { backgroundImageUrl: '/text-check/OUTPUT.png' });
  const { fetchImpl, requests } = recordingFetch(response(BACKGROUND_PNG));
  await imageExport.createFloorDesignDownloadBlob(artifact, 'svg', { fetchImpl });
  assert.deepEqual(requests, ['/text-check/OUTPUT.png']);
}

async function checkBadResponsesRejectAndAreNotCached() {
  const failures = {
    'network error': async () => { throw new TypeError('Failed to fetch'); },
    'HTTP 404': response('not found', { status: 404, type: 'text/plain' }),
    'HTTP 500 with image type': response(BACKGROUND_PNG, { status: 500 }),
    'HTML fallback page': response('<!doctype html><title>app</title>', { type: 'text/html' }),
    'HTML labelled as image': response('<!doctype html><title>app</title>'),
    'empty body': response(''),
  };

  for (const [name, handler] of Object.entries(failures)) {
    const artifact = buildArtifact(exampleState, {}, { backgroundImageUrl: `/bad/${encodeURIComponent(name)}.png` });
    for (const format of ['svg', 'png']) {
      const { fetchImpl, requests } = recordingFetch(handler);
      await assert.rejects(
        imageExport.createFloorDesignDownloadBlob(artifact, format, { fetchImpl }),
        error => {
          assert.match(error.userMessage, /無法載入.*底圖.*重試|無法載入.*底圖.*再試/, name);
          return true;
        },
        `${name} must reject the ${format} download`,
      );
      assert.equal(requests.length, 1, `${name}: a failed load must be fetched again (${format})`);
    }

    const retry = recordingFetch(response(BACKGROUND_PNG));
    await imageExport.createFloorDesignDownloadBlob(artifact, 'svg', { fetchImpl: retry.fetchImpl });
    await imageExport.createFloorDesignDownloadBlob(artifact, 'svg', { fetchImpl: retry.fetchImpl });
    assert.equal(retry.requests.length, 1, `${name}: retry must succeed and only the success is cached`);
  }
}

async function checkPngWaitsForDecodeBeforeDrawing() {
  const events = [];
  const originals = { document: globalThis.document, Image: globalThis.Image };
  let loadedSvg = null;
  const createObjectURL = URL.createObjectURL;
  const revokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = blob => { loadedSvg = blob; return 'blob:svg'; };
  URL.revokeObjectURL = () => events.push('revoke');
  globalThis.Image = class {
    set src(value) { this.url = value; queueMicrotask(() => this.onload?.()); }

    decode() {
      return new Promise(resolve => setTimeout(() => { events.push('decoded'); resolve(); }, 5));
    }
  };
  globalThis.document = {
    createElement: () => {
      const canvas = {
        getContext: () => ({
          set fillStyle(value) { events.push(`fill:${value}`); },
          fillRect: () => {},
          drawImage: (_image, _x, _y, width, height) => events.push(`draw:${width}x${height}`),
        }),
        toBlob: callback => callback(new Blob(['png'], { type: 'image/png' })),
      };
      return canvas;
    },
  };

  try {
    const artifact = buildArtifact(exampleState, {}, { backgroundImageUrl: '/decode/OUTPUT.png' });
    const blob = await imageExport.createFloorDesignDownloadBlob(artifact, 'png', {
      fetchImpl: response(BACKGROUND_PNG),
    });
    assert.equal(blob.type, 'image/png');
    assert.deepEqual(events, [
      'decoded',
      'fill:#fffaf3',
      `draw:${artifact.rasterSize.width}x${artifact.rasterSize.height}`,
      'revoke',
    ]);
    assert.deepEqual(externalResources(await loadedSvg.text()), [], 'PNG must rasterize the self-contained SVG');
  } finally {
    Object.assign(globalThis, originals);
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
}

function checkDownloadRevokesLater() {
  const events = [];
  const originals = { document: globalThis.document, window: globalThis.window };
  const createObjectURL = URL.createObjectURL;
  const revokeObjectURL = URL.revokeObjectURL;
  let timer = null;
  URL.createObjectURL = () => 'blob:file';
  URL.revokeObjectURL = url => events.push(`revoke:${url}`);
  globalThis.window = { setTimeout: (callback, delay) => { timer = { callback, delay }; } };
  globalThis.document = {
    body: { appendChild: () => {} },
    createElement: () => ({
      click() { events.push(`click:${this.download}`); },
      remove() {},
    }),
  };

  try {
    imageExport.downloadFloorDesignBlob(new Blob(['x']), '桌次圖.png');
    assert.deepEqual(events, ['click:桌次圖.png'], 'Object URL must still be alive right after the click');
    assert.ok(timer.delay >= 1_000);
    timer.callback();
    assert.deepEqual(events, ['click:桌次圖.png', 'revoke:blob:file']);
  } finally {
    Object.assign(globalThis, originals);
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
}

checkCoupleNameSpansKeepTheNameBaseline();
checkHeaderStaysClear();
checkOtherCanvasShapes();
checkNamesStayAsReadableAsWithoutHeaderAvoidance();
checkDragsStoredBeforeHeaderAvoidanceFollowTheirTables();
checkNewDragsLandWhereDropped();
checkLayoutThatAlreadyClearsTheHeaderIsUnchanged();
checkStoredKeysAndManualOverrides();
await checkExportedSvgIsSelfContained();
await checkGuestTextIsNotTreatedAsAResource();
await checkBadResponsesRejectAndAreNotCached();
await checkPngWaitsForDecodeBeforeDrawing();
checkDownloadRevokesLater();

console.log('Floor design self-contained export checks passed');
