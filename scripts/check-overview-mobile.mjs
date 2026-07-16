import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const appShellSource = read('src/components/AppShell.jsx');
const appShellCss = read('src/components/AppShell.css');
const dashboardSource = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const donateCss = read('src/components/DonatePanel.css');
const onboardingSource = read('src/components/OnboardingOverlay.jsx');
const onboardingCss = read('src/components/OnboardingOverlay.css');
const eventManagerSource = read('src/components/EventManager.jsx');
const eventManagerCss = read('src/components/EventManager.css');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

assertIncludes(appShellSource, [
  'app-shell__utility-actions',
  'app-shell__storage-summary',
  'app-shell__saved--last',
  'app-shell__saved--backup',
], 'AppShell must separate compact mobile actions from storage status without changing their callbacks');

assertIncludes(appShellCss, [
  "@media (width <= 760px)",
  ".app-shell[data-active-tab='overview'] .app-shell__utility-actions",
  ".app-shell[data-active-tab='overview'] .planner-tabs",
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'min-height: 44px',
  'max-height: calc(var(--mobile-visual-viewport-height, 100dvh) - 72px)',
  'overflow-y: auto',
], 'Overview AppShell must use the 760px contract, compact actions, touch-sized tabs, and a viewport-bounded Donate popover');

assertIncludes(dashboardSource, [
  'useMobileWorkspaceMode',
  'secondaryToolsOpen',
  'completedTasksOpen',
  'dashboard-home__secondary-toggle',
  'dashboard-home__completed-toggle',
  'data-tour="backup-warning"',
  "hidden={isMobile && !secondaryToolsOpen}",
], 'DashboardHome must use one responsive DOM with mobile-only secondary and completed-task disclosures');

assertIncludes(dashboardCss, [
  '@media (width <= 760px)',
  'padding-left: max(var(--space-4), env(safe-area-inset-left))',
  'padding-right: max(var(--space-4), env(safe-area-inset-right))',
  'grid-template-columns: repeat(3, minmax(0, 1fr))',
  'font-size: 16px',
  'min-height: 44px',
  '.dashboard-home__content-grid',
  'display: contents',
  '.dashboard-home__data-safety[hidden]',
  'display: none',
  '.dashboard-home__secondary-toggle',
  '.dashboard-home__completed-toggle',
], 'Mobile overview must implement the accepted data-safety-first order, compact metrics, safe areas, and Safari-safe controls');

assertIncludes(donateCss, [
  '@media (width <= 760px), (760px < width <= 1024px) and (height <= 500px) and (pointer: coarse)',
  '.donate-panel__close',
  '.donate-panel__preset',
  'min-width: 44px',
  'min-height: 44px',
  'position: sticky',
], 'Donate controls and close affordance must remain reachable in portrait and short landscape Safari');

assertIncludes(onboardingSource, [
  'useDialogFocusScope',
  'window.visualViewport',
  'getVisibleViewportBounds',
  "target: 'backup-warning'",
  "tab: 'overview'",
  'data-mobile-modal="true"',
], 'Onboarding must retain its 15-step flow while using a visible backup target and Visual Viewport geometry');

assertIncludes(onboardingCss, [
  '--mobile-visual-viewport-height',
  'max-height: 100%',
  'overflow-y: auto',
  'min-height: 44px',
], 'Onboarding cards and actions must stay reachable inside the visible Safari viewport');

assertIncludes(`${eventManagerSource}\n${eventManagerCss}`, [
  'data-mobile-modal="true"',
  'font-size: 16px',
  'min-height: 44px',
  '--mobile-visual-viewport-height',
], 'Overview activity controls must avoid iOS focus zoom and keyboard clipping');

console.log('Overview Safari mobile source gate passed.');
