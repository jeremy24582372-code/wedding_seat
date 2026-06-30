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

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], message);
}

const tokens = read('src/design-tokens.css');
const dashboardSource = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const toolbarSource = read('src/components/Toolbar.jsx');
const toolbarCss = read('src/components/Toolbar.css');
const floorPlanSource = read('src/components/FloorPlan.jsx');
const floorPlanCss = read('src/components/FloorPlan.css');
const appShellCss = read('src/components/AppShell.css');
const tableZoneCss = read('src/components/TableZone.css');
const unassignedPoolCss = read('src/components/UnassignedPool.css');
const guestCardCss = read('src/components/GuestCard.css');
const onboardingCss = read('src/components/OnboardingOverlay.css');
const allSources = [
  dashboardSource,
  toolbarSource,
  floorPlanSource,
  dashboardCss,
  toolbarCss,
  floorPlanCss,
  appShellCss,
  tableZoneCss,
  unassignedPoolCss,
  guestCardCss,
  onboardingCss,
].join('\n');

assertExcludes(tokens, [
  'fonts.googleapis.com',
  '@import url(',
  "'Geist'",
], 'Design tokens must not load runtime Google Fonts or depend on the removed Geist webfont');
assertIncludes(tokens, [
  'Product token contract',
  '--color-bg-panel',
  '--color-status-neutral',
  '--z-shell-header',
  '--z-shell-popover',
  '--z-toolbar-menu',
  '--z-canvas-floating',
  '--z-canvas-tip',
  '--z-tour-overlay',
], 'Design tokens must define the surface, status, and layering contract used by the UI');

assertIncludes(appShellCss, [
  'z-index: var(--z-shell-header)',
  'z-index: var(--z-shell-popover)',
  'z-index: var(--z-modal)',
], 'AppShell layering must use named z-index tokens');
assertIncludes(toolbarCss, [
  'z-index: var(--z-toolbar)',
  'z-index: var(--z-toolbar-tooltip)',
  'z-index: var(--z-toolbar-menu)',
], 'Toolbar must use named z-index tokens');
assertExcludes(toolbarCss, [
  '.toolbar__data-menu',
  '.toolbar__data-section',
  '.toolbar__data-heading',
], 'Toolbar CSS must not keep the removed consolidated data menu styles');
assertIncludes(floorPlanCss, [
  'z-index: var(--z-canvas-floating)',
  'z-index: var(--z-canvas-guide)',
  'z-index: var(--z-canvas-selection)',
  'z-index: var(--z-canvas-tip)',
  'background: var(--color-accent-dim);',
], 'FloorPlan overlays must use named z-index tokens and non-gold generic selection feedback');

assertIncludes(dashboardSource, [
  'dashboard-home__data-safety',
  '資料安全',
  '匯入備份',
  '匯入完整快照，還原資料與畫布設定',
  'dashboard-home__task-state',
  'function formatTaskState',
], 'Dashboard must separate data safety actions and use text task-state badges');
assertExcludes(dashboardSource, [
  'dashboard-home__task-dot',
  '<span>匯入完整快照</span>\n              <small>還原資料與畫布設定</small>',
], 'Dashboard must not keep the old dot-only task state or duplicate snapshot quick actions');
assertIncludes(dashboardCss, [
  '.dashboard-home__data-safety',
  '.dashboard-home__data-card--danger',
  '.dashboard-home__task-state--warning',
], 'Dashboard CSS must style data safety and semantic task states');

assertIncludes(toolbarSource, [
  'const [importOpen',
  'const [exportOpen',
  'ToolbarGroup label="資料"',
  'ToolbarGroup label="輸出"',
  'id="btn-import-sheets"',
  'id="btn-use-example"',
  'id="btn-import-snapshot"',
  'id="btn-export"',
  'data-tour="import-list"',
  'data-tour="import-example"',
  'data-tour="export-menu"',
  'dataTour="floor-design-png"',
  'dataTour="portable-snapshot-export"',
], 'Toolbar must preserve separate import/export controls while keeping onboarding targets');
assertExcludes(toolbarSource, [
  'aria-label="開啟資料選單"',
  'id="toolbar-data-menu"',
  'toolbar__data-section',
], 'Toolbar must not consolidate import/export into one data menu');

assertIncludes(floorPlanSource, [
  'toggleHelpPanel',
  'toggleLayerPanel',
  "{tablesLocked ? '已鎖' : '移動'}",
  'floor-plan__edit-hint">改名',
], 'FloorPlan must keep help/layer panels mutually exclusive and use clear drag/edit labels');

assertIncludes(tableZoneCss, ['@media (prefers-reduced-motion: reduce)', '.table-zone__seat-delete--confirm'], 'TableZone must disable seat/drop/delete pulse under reduced motion');
assertIncludes(unassignedPoolCss, ['@media (prefers-reduced-motion: reduce)', '.unassigned-pool__body--drop-active::after'], 'UnassignedPool must disable drop hint and batch bar animation under reduced motion');
assertIncludes(guestCardCss, ['@media (prefers-reduced-motion: reduce)', '.guest-card__delete-btn--confirm'], 'GuestCard must disable delete-confirm pulse under reduced motion');
assertIncludes(toolbarCss, ['@media (prefers-reduced-motion: reduce)', '.toolbar__export-menu'], 'Toolbar dropdown animation must respect reduced motion');
assertIncludes(floorPlanCss, ['@media (prefers-reduced-motion: reduce)', '.floor-plan__select-tip'], 'FloorPlan select-tip animation must respect reduced motion');
assertIncludes(onboardingCss, ['@media (prefers-reduced-motion: reduce)', '.onboarding-overlay__spotlight'], 'Onboarding spotlight animation must respect reduced motion');

assert.equal(
  /window\.addEventListener\(['"]scroll['"]/.test(allSources),
  false,
  'Taste UI gate must not introduce scroll-driven DOM listeners for these UI refinements'
);

console.log('Taste UI review improvement gate passed.');