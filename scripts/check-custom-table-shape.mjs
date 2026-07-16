import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTableGeometry } from '../src/utils/tableGeometry.js';
import {
  MAX_TABLE_CUSTOM_SHAPE_POINTS,
  createDefaultTableCustomShape,
  insertTableCustomShapePoint,
  normalizeTableCustomShape,
  removeTableCustomShapePoint,
  updateTableCustomShapePoint,
} from '../src/utils/tableCustomShape.js';
import { normalizeSeatingState } from '../src/utils/seatingIntegrity.js';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function shapeSignature(shape) {
  if (shape.kind === 'circle') return `circle:${shape.r}`;
  if (shape.kind === 'ellipse') return `ellipse:${shape.rx}:${shape.ry}`;
  if (shape.kind === 'rect') return `rect:${shape.width}:${shape.height}:${shape.rx}`;
  return `polygon:${shape.points.map(point => `${Math.round(point.x)}:${Math.round(point.y)}`).join('|')}`;
}

function seatSignature(geometry) {
  return geometry.seats.map(seat => `${Math.round(seat.x)}:${Math.round(seat.y)}`).join('|');
}

function assertFiniteGeometry(geometry, label) {
  assert.equal(geometry.seats.length > 0, true, `${label} must expose seat positions`);
  for (const seat of geometry.seats) {
    for (const key of ['x', 'y', 'labelX', 'labelY']) {
      assert.equal(Number.isFinite(seat[key]), true, `${label} ${key} must be finite`);
    }
  }
  for (const key of ['left', 'top', 'right', 'bottom']) {
    assert.equal(Number.isFinite(geometry.bounds[key]), true, `${label} bounds.${key} must be finite`);
  }
}

const validCustomShape = normalizeTableCustomShape({
  version: 1,
  surface: {
    points: [
      { x: 58, y: 54 },
      { x: 220, y: 76 },
      { x: 196, y: 214 },
      { x: 72, y: 188 },
    ],
  },
  seatPath: {
    points: [
      { x: 58, y: 54 },
      { x: 220, y: 76 },
      { x: 196, y: 214 },
      { x: 72, y: 188 },
    ],
  },
  seatOffset: 30,
});
assert.ok(validCustomShape, 'Valid customShape should normalize');

const defaultCustomGeometry = buildTableGeometry('custom', 8);
const shapedCustomGeometry = buildTableGeometry('custom', 8, { customShape: validCustomShape });
assert.notEqual(
  shapeSignature(shapedCustomGeometry.surface),
  shapeSignature(defaultCustomGeometry.surface),
  'customShape surface should override default custom hexagon'
);
assert.notEqual(
  seatSignature(shapedCustomGeometry),
  seatSignature(defaultCustomGeometry),
  'customShape seat positions should follow the custom perimeter'
);
assertFiniteGeometry(shapedCustomGeometry, 'customShape geometry');

const invalidCustomGeometry = buildTableGeometry('custom', 8, {
  customShape: { surface: { points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] } },
});
assert.equal(
  shapeSignature(invalidCustomGeometry.surface),
  shapeSignature(defaultCustomGeometry.surface),
  'Invalid customShape should fall back to default custom geometry'
);
assertFiniteGeometry(invalidCustomGeometry, 'invalid customShape fallback');

const defaultShape = createDefaultTableCustomShape();
const movedShape = updateTableCustomShapePoint(defaultShape, 0, { x: 210, y: 42 });
assert.notDeepEqual(movedShape.surface.points[0], defaultShape.surface.points[0], 'Dragging a handle should move that point');
const insertedShape = insertTableCustomShapePoint(defaultShape, { x: 130, y: 38 });
assert.equal(insertedShape.surface.points.length, defaultShape.surface.points.length + 1, 'Double-click insertion should add one point');
const removedShape = removeTableCustomShapePoint(insertedShape, 0);
assert.equal(removedShape.surface.points.length, insertedShape.surface.points.length - 1, 'Delete should remove one selected point');
let cappedShape = defaultShape;
const capCandidatePoints = [
  { x: 130, y: 30 },
  { x: 208, y: 62 },
  { x: 232, y: 152 },
  { x: 174, y: 228 },
  { x: 86, y: 228 },
  { x: 28, y: 152 },
  { x: 52, y: 62 },
  { x: 130, y: 236 },
  { x: 236, y: 130 },
  { x: 24, y: 130 },
];
for (const point of capCandidatePoints) {
  if (cappedShape.surface.points.length >= MAX_TABLE_CUSTOM_SHAPE_POINTS) break;
  cappedShape = insertTableCustomShapePoint(cappedShape, point);
}
assert.equal(
  cappedShape.surface.points.length,
  MAX_TABLE_CUSTOM_SHAPE_POINTS,
  'Custom table editor cap fixture should reach the supported maximum before testing the cap'
);
assert.equal(
  insertTableCustomShapePoint(cappedShape, { x: 130, y: 130 }).surface.points.length,
  MAX_TABLE_CUSTOM_SHAPE_POINTS,
  'Custom table editor should cap points at the supported maximum'
);

const restored = normalizeSeatingState({
  guests: [],
  tables: [
    { id: 'table-a', label: 'A桌', type: 'custom', seats: 8, guestIds: [], customShape: validCustomShape },
    { id: 'table-b', label: 'B桌', type: 'custom', seats: 8, guestIds: [], customShape: { surface: { points: [{ x: 1, y: 1 }] } } },
  ],
});
assert.equal(restored.tables[0].customShape.surface.points.length, 4, 'seatingIntegrity should preserve valid customShape');
assert.equal(restored.tables[1].customShape, undefined, 'seatingIntegrity should remove invalid customShape');

const tableZoneSource = read('../src/components/TableZone.jsx');
const tableZoneCss = read('../src/components/TableZone.css');
const previewSource = read('../src/components/AutoSeatCanvasPreview.jsx');
const seatingStateSource = read('../src/hooks/useSeatingState.js');
const checkQaSource = read('../scripts/check-qa.mjs');

assert.match(tableZoneSource, /customEditMode/, 'TableZone should expose custom edit mode state');
assert.match(tableZoneSource, /編輯桌型/, 'TableZone should expose a custom-shape edit command');
assert.match(tableZoneSource, /完成/, 'TableZone should expose a custom-shape completion command');
assert.match(tableZoneSource, /const canEditCustomShape = isCustomTable && !tableLocked/, 'Locked tables must not be editable');
assert.match(
  tableZoneSource,
  /className="table-zone__custom-edit-btn"[\s\S]{0,240}disabled=\{tableLocked \|\| seatInteractionDisabled\}/,
  'Custom edit button should be disabled when tables are locked or mobile seat editing is unavailable'
);
assert.match(tableZoneSource, /disabled=\{customEditModeActive \|\| seatInteractionDisabled\}/, 'Seat drag/drop should pause while editing custom table geometry or in mobile overview mode');
assert.match(tableZoneSource, /updateTableCustomShapePoint/, 'TableZone should move custom shape vertices');
assert.match(tableZoneSource, /insertTableCustomShapePoint/, 'TableZone should insert custom shape vertices');
assert.match(tableZoneSource, /removeTableCustomShapePoint/, 'TableZone should delete custom shape vertices');
assert.match(tableZoneSource, /data-custom-shape-editing/, 'TableZone should expose custom edit state for inspection');

assert.match(tableZoneCss, /\.table-zone--editing-custom/, 'TableZone CSS should style custom editing state');
assert.match(tableZoneCss, /\.table-zone__custom-editor-point/, 'TableZone CSS should style draggable custom shape handles');
assert.match(tableZoneCss, /\.table-zone__custom-edit-btn/, 'TableZone CSS should style custom edit control');

assert.match(previewSource, /customShape: table\.customShape/, 'AutoSeatCanvasPreview should use shared customShape geometry');
assert.match(seatingStateSource, /hasCustomShapePatch/, 'updateTableSettings should detect explicit customShape patches');
assert.match(seatingStateSource, /customShape: customShape \?\? undefined/, 'updateTableSettings should persist normalized customShape');
assert.match(checkQaSource, /check-custom-table-shape\.mjs/, 'Aggregate QA must include custom table shape smoke');

console.log('Custom table shape editor smoke passed.');
