import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], message);
}

const appSource = read('src/App.jsx');
const unassignedPoolSource = read('src/components/UnassignedPool.jsx');
const guestCardSource = read('src/components/GuestCard.jsx');
const guestDndSource = read('src/hooks/useGuestDragAndDrop.js');
const guestCardCss = read('src/components/GuestCard.css');

assert.equal(
  appSource.includes('dragFromCardSurface='),
  false,
  'App must not couple unassigned-card drag activation to a responsive breakpoint'
);

assert.equal(
  unassignedPoolSource.includes('dragFromCardSurface'),
  false,
  'UnassignedPool must own the cross-device card-surface contract directly'
);

assertIncludes(unassignedPoolSource, [
  'surfaceDraggable={!selectMode}',
  'dragDisabled={selectMode}',
  'if (e.target !== e.currentTarget) return;',
], 'Unassigned guests must use the whole card outside multi-select mode and fully disable drag during multi-select');

assertIncludes(guestCardSource, [
  'surfaceDraggable = false',
  'dragDisabled = false',
  'disabled: dragDisabled',
  'const usesCardSurface = !dragDisabled && (compact || surfaceDraggable)',
  'const gripIsDecorative = dragDisabled || usesCardSurface',
  'const rootDragProps = usesCardSurface',
  'const gripDragProps = !dragDisabled && !usesCardSurface',
  'setSurfaceDraggableNodeRef',
  'ref={surfaceDraggable && !dragDisabled ? setSurfaceDraggableNodeRef : setNodeRef}',
  'ref={gripIsDecorative ? undefined : setActivatorNodeRef}',
  "surfaceDraggable && !dragDisabled ? 'guest-card--surface-draggable' : ''",
], 'GuestCard must keep the reusable whole-card activator without changing other card surfaces');

for (const eventProp of [
  'onPointerDown={stopDragActivation}',
  'onMouseDown={stopDragActivation}',
  'onTouchStart={stopDragActivation}',
  'onKeyDown={stopDragActivation}',
]) {
  assert.equal(
    guestCardSource.split(eventProp).length - 1,
    2,
    `Both guest action buttons must isolate ${eventProp}`
  );
}

assertIncludes(guestDndSource, [
  'MouseSensor',
  'activationConstraint: { distance: 8 }',
  'TouchSensor',
  'activationConstraint: { delay: 250, tolerance: 8 }',
], 'Cross-device whole-card drag must retain the established mouse and touch activation guards');

assertIncludes(guestCardCss, [
  'touch-action: pan-y',
  '.guest-card__grip',
  'touch-action: none',
  '.guest-card.guest-card--surface-draggable',
  'cursor: grab',
  'cursor: grabbing',
], 'The expanded card activator must preserve vertical touch scrolling');

assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable\s*\{[^}]*cursor:\s*grab/,
  'Whole-card draggable guests must expose a matching grab cursor'
);

assert.match(
  guestCardCss,
  /\.guest-card\.guest-card--surface-draggable:active\s*\{[^}]*cursor:\s*grabbing/,
  'Active whole-card draggable guests must expose a matching grabbing cursor'
);

console.log('Cross-device unassigned guest card drag checks passed.');
