import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const rootUrl = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, rootUrl), 'utf8');
const readOptional = path => {
  const url = new URL(path, rootUrl);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};

const managerSource = read('src/components/GroupManager.jsx');
const cardSource = read('src/components/GroupCard.jsx');
const memberPickerSource = read('src/components/GroupMemberPicker.jsx');
const createPanelSource = readOptional('src/components/GroupCreatePanel.jsx');
const mobileModeSource = read('src/hooks/useMobileWorkspaceMode.js');
const managerCss = read('src/components/GroupManager.css');
const appShellCss = read('src/components/AppShell.css');

const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

function checkIncludes(source, fragments, label) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  if (missing.length > 0) {
    failures.push(`${label}; missing: ${missing.join(', ')}`);
  }
}

function checkMatches(source, expressions, label) {
  const missing = expressions.filter(expression => !expression.test(source));
  if (missing.length > 0) {
    failures.push(`${label}; missing patterns: ${missing.map(expression => expression.toString()).join(', ')}`);
  }
}

function extractCssBlock(source, marker) {
  const markerIndex = source.indexOf(marker);
  if (markerIndex === -1) {
    failures.push(`Missing CSS block marker: ${marker}`);
    return '';
  }

  const openingBrace = source.indexOf('{', markerIndex);
  if (openingBrace === -1) {
    failures.push(`Missing opening brace after: ${marker}`);
    return '';
  }

  let depth = 0;
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(openingBrace + 1, index);
  }

  failures.push(`Missing closing brace after: ${marker}`);
  return '';
}

checkIncludes(managerSource, [
  "import GroupCreatePanel from './GroupCreatePanel'",
  "import { useMobileWorkspaceMode } from '../hooks/useMobileWorkspaceMode'",
  'useDeferredValue(groupSearch)',
  "useState('all')",
  'statusFilter',
  'filteredGroups',
  'conflictGroupIds',
  'group.guestIds',
  'guestById.get',
  '全部狀態',
  '待整理',
  '有未分配',
  '已拆桌',
  '已鎖定',
  '顯示 ${filteredGroups.length} / ${sortedGroups.length} 組',
  '沒有符合',
  'isMobile={isMobile}',
], 'GroupManager must derive mobile group search and all five fixed status filters without persisted state');

check(
  (mobileModeSource.match(/window\.matchMedia\('\(width <= 760px\)'\)/g) ?? []).length === 2,
  'GroupManager mobile mode must use the same inclusive 760px breakpoint for initial and live state'
);
checkIncludes(mobileModeSource, [
  "mediaQuery.addEventListener('change', handleChange)",
  "mediaQuery.removeEventListener('change', handleChange)",
  "window.addEventListener('resize', handleResize)",
  "window.removeEventListener('resize', handleResize)",
], 'The shared mobile mode hook must synchronize and clean up the inclusive 760px breakpoint');

checkMatches(managerSource, [
  /stats\??\.violatesRule/,
  /stats\??\.unassigned\s*>\s*0/,
  /stats\??\.isSplit/,
  /group\.locked/,
], 'GroupManager status filters must reuse existing conflict, allocation, split, and whole-group lock semantics');

check(
  !managerSource.includes('setFilteredGroups'),
  'Filtered groups must remain derived data instead of synchronized effect state'
);
check(
  managerSource.split('<GroupCreatePanel').length - 1 === 1,
  'GroupManager must render exactly one shared GroupCreatePanel flow'
);
checkIncludes(managerSource, [
  'onGoToSeats',
  '座位圖',
], 'Desktop GroupManager must retain the existing seat shortcut contract');

check(createPanelSource.length > 0, 'src/components/GroupCreatePanel.jsx must exist');
checkIncludes(createPanelSource, [
  "from 'react-dom'",
  'createPortal(',
  'useDeferredValue',
  'useDialogFocusScope',
  'initialFocusRef',
  'data-mobile-modal="true"',
  'role="dialog"',
  'aria-modal="true"',
  'group-manager__create',
  '沒有符合搜尋的賓客',
  'onCreateGroup({',
  'name,',
  'guestIds:',
  'preference,',
  'notes,',
], 'GroupCreatePanel must share one draft/callback flow and portal its accessible mobile dialog');
checkMatches(createPanelSource, [
  /ref=\{close(?:Button)?Ref\}/,
  /type="search"/,
  /type="checkbox"/,
], 'GroupCreatePanel must initially focus its close control and preserve searchable content-sized guest choices');

checkIncludes(cardSource, [
  'isMobile',
  'detailsOpen',
  'hidden={',
  'aria-expanded=',
  'aria-controls=',
  '群組設定',
  "event.key === 'Escape'",
  '.focus(',
], 'GroupCard must keep independently staged advanced settings mounted behind a mobile disclosure');
checkMatches(cardSource, [
  /setDetailsOpen\(false\)/,
  /onToggleGroupLock/,
  /confirmRemove/,
], 'GroupCard must collapse/refocus while preserving existing lock and two-step remove actions');

checkIncludes(memberPickerSource, [
  'aria-controls=',
  "event.key === 'Escape'",
  'event.stopPropagation()',
  '.focus(',
], 'The staged member picker must close before its parent disclosure and restore trigger focus');
checkIncludes(cardSource, [
  'group-card__avoid-picker',
  'aria-controls=',
  'event.stopPropagation()',
], 'The immediate avoid-same-table picker must expose the same nested Escape contract');

checkIncludes(managerCss, [
  'position: absolute',
], 'Desktop member picker popovers must retain their existing absolute presentation');

const managerMobileCss = extractCssBlock(managerCss, '@media (width <= 760px)');
checkIncludes(managerMobileCss, [
  'padding-left: max(var(--space-3), env(safe-area-inset-left))',
  'padding-right: max(var(--space-3), env(safe-area-inset-right))',
  '.group-manager .page-header__actions',
  'display: none',
  'grid-template-columns: repeat(5, minmax(0, 1fr))',
  'clip: rect(0 0 0 0)',
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'font-size: 16px',
  'min-height: 44px',
  'gap: var(--space-2)',
  '.group-card__member-menu-popover',
  'position: static',
  'overflow-x: hidden',
  'overscroll-behavior: contain',
  'env(safe-area-inset-bottom)',
], '760px GroupManager CSS must provide the compact, safe-area-aware, zero-overflow Safari layout');
checkMatches(managerMobileCss, [
  /\.group-create-(?:dialog|modal)[^{]*\{[^}]*height:\s*(?:100%|var\(--mobile-visual-viewport-height)/s,
  /\.group-create-(?:dialog|modal)[^{]*(?:body|content)[^{]*\{[^}]*overflow-y:\s*auto/s,
], 'Mobile create panel must be full-height with an independently scrolling body');

checkIncludes(extractCssBlock(managerMobileCss, '.group-manager__filters input,'), [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile group search and status filter must keep Safari-safe field sizing');
checkIncludes(extractCssBlock(managerMobileCss, '.group-manager__create-trigger'), [
  'min-height: 44px',
], 'Mobile create trigger must remain a 44px touch target');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__name'), [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile group name must remain a Safari-safe editable field');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__header-actions button'), [
  'min-height: 44px',
], 'Mobile group header actions must remain 44px touch targets');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__member-actions button'), [
  'min-width: 44px',
  'min-height: 44px',
], 'Mobile member lock and split actions must remain 44px touch targets');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__details-toggle'), [
  'min-height: 44px',
], 'Mobile group settings disclosure must remain a 44px touch target');
checkIncludes(extractCssBlock(managerMobileCss, ".group-card__meta input:not([type='checkbox'])"), [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile advanced fields and picker triggers must keep Safari-safe sizing');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__add-member > button,'), [
  'min-height: 44px',
], 'Mobile advanced action buttons must remain 44px touch targets');
checkIncludes(extractCssBlock(managerMobileCss, '.group-card__member-check-option'), [
  'min-height: 44px',
], 'Mobile inline picker rows must remain 44px touch targets');
checkIncludes(extractCssBlock(managerMobileCss, ".group-create-dialog input:not([type='checkbox'])"), [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile create dialog fields must keep Safari-safe sizing');
checkIncludes(extractCssBlock(managerMobileCss, '.group-create-dialog__header button'), [
  'min-width: 44px',
  'min-height: 44px',
], 'Mobile create dialog close control must remain a 44px touch target');
checkIncludes(extractCssBlock(managerMobileCss, '.group-create-dialog .group-manager__guest-option'), [
  'min-height: 44px',
], 'Mobile create dialog guest rows must remain 44px touch targets');
checkIncludes(extractCssBlock(managerMobileCss, '.group-create-dialog__footer .btn'), [
  'min-height: 44px',
], 'Mobile create dialog footer actions must remain 44px touch targets');

const shellMobileCss = extractCssBlock(appShellCss, '@media (width <= 760px)');
checkIncludes(shellMobileCss, [
  ".app-shell[data-active-tab='groups'] .app-shell__header",
  ".app-shell[data-active-tab='groups'] .app-shell__eyebrow",
  ".app-shell[data-active-tab='groups'] .app-shell__tour-button",
  ".app-shell[data-active-tab='groups'] .app-shell__donate-menu",
  ".app-shell[data-active-tab='groups'] .app-shell__saved",
  ".app-shell[data-active-tab='groups'] .planner-tabs",
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'min-height: 44px',
], 'Groups tab must share the accepted compact Safari app shell while preserving the local-storage status');

assert.deepEqual(
  failures,
  [],
  `Group manager mobile contract failed (${failures.length} issue${failures.length === 1 ? '' : 's'})`
);

console.log('Group manager mobile Safari contract passed.');
