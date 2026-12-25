import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const appShellSource = read('src/components/AppShell.jsx');
const appShellCss = read('src/components/AppShell.css');
const dashboardSource = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const donateDialogSource = read('src/components/DonateDialog.jsx');
const donatePanelSource = read('src/components/DonatePanel.jsx');
const donateCss = read('src/components/DonatePanel.css');
const dialogFocusScopeSource = read('src/hooks/useDialogFocusScope.js');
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
  'useMobileWorkspaceMode',
  'donateOpen && !isMobileDonate',
  'donateOpen && isMobileDonate',
  'returnFocusRef={donateButtonRef}',
  'data-tour="backup-warning"',
], 'AppShell must separate compact mobile actions and switch Donate at the existing workspace boundary');

assertIncludes(appShellCss, [
  '@media (width <= 760px)',
  ".app-shell[data-active-tab='overview'] .app-shell__utility-actions",
  ".app-shell[data-active-tab='overview'] .planner-tabs",
  'grid-template-columns: repeat(4, minmax(0, 1fr))',
  'min-height: 44px',
  '.app-shell__donate-popover',
  'background: var(--color-bg-card)',
], 'Overview AppShell must keep compact actions, touch-sized tabs, and an opaque desktop Donate popover');

assertIncludes(dashboardSource, [
  'useMobileWorkspaceMode',
  'secondaryToolsOpen',
  'completedTasksOpen',
  'dashboard-home__secondary-toggle',
  'dashboard-home__completed-toggle',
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

assertIncludes(`${donateDialogSource}\n${donatePanelSource}\n${donateCss}\n${dialogFocusScopeSource}`, [
  'createPortal',
  'data-mobile-modal="true"',
  'aria-modal="true"',
  'useDialogFocusScope',
  'returnFocusRef',
  '<DonatePanel variant="mobile"',
  "const mobile = variant === 'mobile'",
  '{!mobile ? (',
  "html .donate-dialog[data-mobile-modal='true']",
  '--mobile-visual-viewport-height',
  '--mobile-visual-viewport-offset-top',
  '--mobile-visual-viewport-offset-left',
  'env(safe-area-inset-bottom)',
  '.donate-panel--mobile .donate-panel__body',
  '.donate-panel--mobile .donate-panel__actions',
  'overflow-y: auto',
  'min-width: 44px',
  'min-height: 44px',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
], 'Donate must use a focus-scoped opaque full-screen mobile payment surface without rendering the desktop QR flow');

assertIncludes(onboardingSource, [
  'useDialogFocusScope',
  'window.visualViewport',
  'getVisibleViewportBounds',
  "target: 'backup-warning'",
  'createPortal',
  'data-mobile-modal="true"',
], 'Onboarding must retain its 15-step flow while using a visible backup target, modal host, and Visual Viewport geometry');

assertIncludes(onboardingCss, [
  '--onboarding-viewport-height',
  '--onboarding-coach-height',
  '--onboarding-coach-max-height',
  'env(safe-area-inset-bottom)',
  'overflow-y: auto',
  'min-height: 44px',
  'background: var(--color-bg-card)',
], 'Onboarding cards and actions must stay opaque and reachable inside the visible Safari viewport');

assertIncludes(`${eventManagerSource}\n${eventManagerCss}`, [
  'data-mobile-modal="true"',
  'font-size: 16px',
  'min-height: 44px',
  '--mobile-visual-viewport-height',
], 'Overview activity controls must avoid iOS focus zoom and keyboard clipping');

console.log('Overview Safari mobile source gate passed.');
