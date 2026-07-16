import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const dashboardSource = read('src/components/GuestDashboard.jsx');
const tableSource = read('src/components/GuestTable.jsx');
const dashboardCss = read('src/components/GuestDashboard.css');
const appShellCss = read('src/components/AppShell.css');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

function extractCssBlock(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `Missing CSS block marker: ${marker}`);
  const openingBrace = source.indexOf('{', markerIndex);
  assert.notEqual(openingBrace, -1, `Missing opening brace after: ${marker}`);

  let depth = 0;
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(openingBrace + 1, index);
  }

  assert.fail(`Missing closing brace after: ${marker}`);
}

assertIncludes(dashboardSource, [
  'className="guest-dashboard__search-field"',
  'className="guest-dashboard__category-field"',
  '<MetricRail',
  '<GuestTable',
], 'GuestDashboard must preserve one search/filter, metric rail, and guest table flow');

assert.equal(
  tableSource.split('<table className="guest-table"').length - 1,
  1,
  'GuestTable must keep exactly one semantic table instead of duplicating mobile markup'
);
assertIncludes(tableSource, [
  'guest-table__cell--party',
  'guest-table__cell--category',
  'guest-table__cell--number',
  'guest-table__cell--units',
  '<th scope="col">來源 / Party</th>',
  '編輯',
  '複製',
  '刪除',
  '再按刪除',
  'aria-label={`編輯 ${unit.name}`}',
  'aria-label={`複製 ${unit.name}`}',
], 'GuestTable must expose every source field and direct per-guest action');

assertIncludes(dashboardCss, [
  'min-width: 820px',
  'border-collapse: collapse',
], 'Desktop guest table contract must remain intact outside the mobile media query');

const mobileCss = extractCssBlock(dashboardCss, '@media (width <= 760px)');
assertIncludes(mobileCss, [
  'padding-left: max(var(--space-3), env(safe-area-inset-left))',
  'padding-right: max(var(--space-3), env(safe-area-inset-right))',
  'flex-direction: column',
  '.guest-dashboard .page-header__actions',
  'display: none',
  'order: 1',
  'order: 2',
  'grid-template-columns: minmax(0, 1fr) minmax(112px, 0.48fr)',
  'grid-template-areas:',
  '"search category"',
  '"actions actions"',
  'font-size: 16px',
  'min-height: 44px',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'overflow-x: visible',
  'min-width: 0',
  'display: block',
  'clip: rect(0 0 0 0)',
  'grid-template-areas: "party category" "number category" "units units"',
  'min-width: 44px',
  'gap: var(--space-2)',
], 'Mobile guest dashboard must implement A cards, compact controls, safe areas, and no horizontal table scroll');

const shellMobileCss = extractCssBlock(appShellCss, '@media (width <= 760px)');
assertIncludes(shellMobileCss, [
  ".app-shell[data-active-tab='guests'] .app-shell__header",
  ".app-shell[data-active-tab='guests'] .app-shell__eyebrow",
  ".app-shell[data-active-tab='guests'] .app-shell__status-group",
  ".app-shell[data-active-tab='guests'] .planner-tabs",
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'min-height: 44px',
], 'Guest tab must use the accepted compact Safari app shell');

console.log('Guest dashboard mobile A-layout smoke passed.');
