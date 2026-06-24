import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTableGeometry, TABLE_GEOMETRY_TYPES } from '../src/utils/tableGeometry.js';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function shapeSignature(shape) {
  if (shape.kind === 'circle') return `circle:${shape.r}`;
  if (shape.kind === 'ellipse') return `ellipse:${shape.rx}:${shape.ry}`;
  if (shape.kind === 'rect') return `rect:${shape.width}:${shape.height}:${shape.rx}`;
  return `polygon:${shape.points.length}:${shape.points.map(point => `${Math.round(point.x)}:${Math.round(point.y)}`).join('|')}`;
}

function assertFiniteBounds(bounds, type) {
  for (const key of ['left', 'top', 'right', 'bottom']) {
    assert.equal(Number.isFinite(bounds[key]), true, `${type} geometry bound ${key} must be finite`);
  }
  assert.ok(bounds.right > bounds.left, `${type} geometry must have positive width`);
  assert.ok(bounds.bottom > bounds.top, `${type} geometry must have positive height`);
}

const expectedTypes = ['round', 'long', 'square', 'oval', 'head', 'custom'];
assert.deepEqual(TABLE_GEOMETRY_TYPES, expectedTypes, 'Only supported visible table types should be exposed');

const geometries = new Map(TABLE_GEOMETRY_TYPES.map(type => [type, buildTableGeometry(type, 10)]));
const signatures = new Map(Array.from(geometries, ([type, geometry]) => [type, shapeSignature(geometry.surface)]));

assert.equal(signatures.size, expectedTypes.length, 'All table geometry types must be covered');
assert.equal(new Set(signatures.values()).size, signatures.size, 'Every table type must expose a distinct visible surface geometry');

for (const [type, geometry] of geometries) {
  assert.equal(geometry.type, type, `${type} geometry should preserve normalized type`);
  assert.equal(geometry.seats.length, 10, `${type} geometry should create one seat position per seat`);
  assertFiniteBounds(geometry.bounds, type);
  geometry.seats.forEach((seat, index) => {
    assert.equal(Number.isFinite(seat.x), true, `${type} seat ${index} x must be finite`);
    assert.equal(Number.isFinite(seat.y), true, `${type} seat ${index} y must be finite`);
    assert.equal(Number.isFinite(seat.labelX), true, `${type} seat ${index} labelX must be finite`);
    assert.equal(Number.isFinite(seat.labelY), true, `${type} seat ${index} labelY must be finite`);
  });
}

const round = geometries.get('round');
const long = geometries.get('long');
const roundDistances = new Set(round.seats.map(seat => Math.round(Math.hypot(seat.x - round.centerX, seat.y - round.centerY))));
const longDistances = new Set(long.seats.map(seat => Math.round(Math.hypot(seat.x - long.centerX, seat.y - long.centerY))));
assert.equal(roundDistances.size, 1, 'Round table seats should stay on a circular orbit');
assert.ok(longDistances.size > 1, 'Long table seats should follow a rectangular perimeter instead of a circular orbit');
assert.equal(buildTableGeometry('table-only', 10).type, 'round', 'Legacy table-only values should normalize back to the default round table');

const constantsSource = read('../src/utils/constants.js');
const eventManagerSource = read('../src/components/EventManager.jsx');
const dashboardSource = read('../src/components/DashboardHome.jsx');
const appSource = read('../src/App.jsx');
const indexedDbSource = read('../src/utils/indexedDbPersistence.js');
const portableSnapshotSource = read('../src/utils/portableSnapshot.js');
const tableZoneSource = read('../src/components/TableZone.jsx');
const tableZoneCss = read('../src/components/TableZone.css');
const previewSource = read('../src/components/AutoSeatCanvasPreview.jsx');
const previewCss = read('../src/components/AutoSeatRulesModal.css');
const checkQaSource = read('../scripts/check-qa.mjs');

assert.equal(constantsSource.includes("id: 'table-only'"), false, 'TABLE_TYPES must not expose the removed table-only option');
assert.equal(constantsSource.includes('只排桌號'), false, 'TABLE_TYPES must not expose removed table-only copy');
assert.equal(eventManagerSource.includes('只排桌號'), false, 'Activity creation must not show the removed table-only seating mode');
assert.equal(eventManagerSource.includes('value="table-only"'), false, 'Activity creation must not submit table-only seating mode');
assert.equal(dashboardSource.includes('只排桌號'), false, 'Dashboard templates must not advertise removed table-only mode');
assert.equal(appSource.includes("seatingMode: 'table-only'"), false, 'Template creation must not create table-only activities');
assert.equal(indexedDbSource.includes("'table-only'"), false, 'IndexedDB event normalization must not preserve table-only mode');
assert.equal(portableSnapshotSource.includes("'table-only'"), false, 'Portable snapshot normalization must not preserve table-only mode');

assert.equal(tableZoneSource.includes('function seatPosition'), false, 'TableZone must not keep the old hard-coded circular seatPosition helper');
assert.equal(tableZoneSource.includes('cx={CENTER + x}'), false, 'TableZone seats must come from table geometry, not circular offsets');
assert.match(tableZoneSource, /buildTableGeometry\(tableType, capacity/, 'TableZone must build geometry from the current table type');
assert.match(tableZoneSource, /data-table-type=\{tableType\}/, 'TableZone must expose the current table type for visual/state inspection');
assert.match(tableZoneSource, /`table-zone--type-\$\{tableType\}`/, 'TableZone must add a type class for shape-specific CSS');
assert.match(tableZoneSource, /renderTableShape\(geometry\.surface, 'table-zone__surface'\)/, 'TableZone must render geometry surface');
assert.match(tableZoneSource, /renderTableShape\(geometry\.orbit, 'table-zone__orbit'\)/, 'TableZone must render geometry orbit');

assert.match(tableZoneCss, /\.table-zone__orbit/, 'TableZone CSS must style the geometry orbit');
assert.match(tableZoneCss, /\.table-zone--type-long \.table-zone__surface/, 'TableZone CSS must include long table styling');
assert.match(tableZoneCss, /\.table-zone--type-head \.table-zone__surface-accent/, 'TableZone CSS must include head table accent styling');
assert.equal(tableZoneCss.includes('table-zone--type-table-only'), false, 'TableZone CSS must not retain removed table-only styling');

assert.match(previewSource, /buildTableGeometry\(table\.type, capacity/, 'AutoSeatCanvasPreview must use shared table geometry');
assert.equal(/TABLE_RADIUS|SEAT_ORBIT/.test(previewSource), false, 'AutoSeatCanvasPreview must not keep fixed round-table radius constants');
assert.match(previewSource, /data-table-type=\{table\.type\}/, 'AutoSeatCanvasPreview must expose preview table type');
assert.match(previewSource, /table\.geometry\.bounds\.left/, 'AutoSeatCanvasPreview bounds must use shared geometry bounds');
assert.match(previewCss, /\.auto-seat-canvas__table--type-long \.auto-seat-canvas__surface/, 'Preview CSS must include long table styling');
assert.match(previewCss, /\.auto-seat-canvas__surface-accent/, 'Preview CSS must include geometry accent styling');
assert.equal(previewCss.includes('auto-seat-canvas__table--type-table-only'), false, 'Preview CSS must not retain removed table-only styling');

assert.match(checkQaSource, /check-table-geometry\.mjs/, 'Aggregate QA must include table geometry visual sync smoke');

console.log('Table geometry visual sync and table-only removal smoke passed.');
