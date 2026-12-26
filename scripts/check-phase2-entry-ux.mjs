import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAppSources } from './lib/read-module-sources.mjs';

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

const appSource = readAppSources(projectRoot);
const appShellSource = read('src/components/AppShell.jsx');
const dashboardSource = read('src/components/DashboardHome.jsx');
const eventManagerSource = read('src/components/EventManager.jsx');
const plannerTabsSource = read('src/components/PlannerTabs.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const floorModalSource = read('src/components/FloorDesignExportModal.jsx');
const onboardingSource = read('src/components/OnboardingOverlay.jsx');
const onboardingCoordinatorSource = read('src/utils/onboardingCoordinator.js');
const onboardingCss = read('src/components/OnboardingOverlay.css');
const dashboardCss = read('src/components/DashboardHome.css');

const stepsStart = onboardingSource.indexOf('const TOUR_STEPS = [');
const stepsEnd = onboardingSource.indexOf('\n];', stepsStart);
const stepsSource = onboardingSource.slice(stepsStart, stepsEnd);
const stepIds = [...stepsSource.matchAll(/^\s+id: '([^']+)'/gm)].map(match => match[1]);
assert.deepEqual(stepIds, [
  'newlywed-setting',
  'activity-management',
  'activity-management-create',
  'activity-management-dialog',
  'main-menu',
  'seat-map',
  'import-example',
  'export-menu-png',
  'floor-design-png',
  'floor-preview-generate',
  'floor-preview-download',
  'floor-preview-close',
  'backup-warning',
  'export-menu-backup',
  'portable-snapshot-export',
], 'Onboarding guided tour must keep the approved 15-step sequence');

// The key lives outside the overlay, which is only downloaded when the tour runs.
assertIncludes(onboardingCoordinatorSource, ['wedding-seat-onboarding-done'], 'The onboarding storage key must not change');
assertIncludes(onboardingSource, [
  '先設定新人名稱',
  '新郎名稱',
  '新娘名稱',
  '結束引導',
  'getBoundingClientRect',
  'scrollIntoView',
  'ResizeObserver',
  'MutationObserver',
  'TARGET_READY_TIMEOUT_MS = 5_000',
  'resolveVisibleTourElement',
  'querySelectorAll',
  '這個步驟目前無法顯示',
  '>重試</button>',
], 'OnboardingOverlay must implement the required first-step form, visible target resolver, and explicit retry recovery');

assert.equal(
  /Wedding Seating 本機版|開啟空白活動|onImportBackup|onboarding-overlay__entry-actions|onboarding-overlay__entry-btn/.test(onboardingSource),
  false,
  'OnboardingOverlay must not retain the old centered welcome modal actions'
);

assert.equal(
  /🎉|📋|🖱|🪑|💾/.test(onboardingSource),
  false,
  'Onboarding guided tour must not use emoji icons'
);

assertIncludes(onboardingCss, [
  '.onboarding-overlay__dialog-card',
  '.onboarding-overlay__dialog-backdrop',
  '.onboarding-overlay__spotlight',
  '.onboarding-overlay__tour-card',
  '.onboarding-overlay__chapter',
  '.onboarding-overlay__progress',
], 'Onboarding CSS must style the first-step sheet, highlight-only spotlight, chapter header, and linear progress');
assertExcludes(`${onboardingSource}\n${onboardingCss}`, [
  'maskStyles(',
  '.onboarding-overlay__mask',
], 'Onboarding spotlight steps must not render or style dimmed mask blocks');

assertIncludes(appSource, [
  'ONBOARDING_STORAGE_KEY',
  'onboardingRunId',
  'onboardingActive',
  'finishOnboarding',
  'startOnboarding',
  'skipConfirm',
  'prepareOnboardingStep',
  'executeOnboardingStep',
  'reverseOnboardingStep',
  'reportOnboardingResult',
  'onPrepareOnboardingStep={onboardingFlow.prepareOnboardingStep}',
  'onFinishOnboarding={onboardingFlow.finishOnboarding}',
  'onPrepareStep={onPrepareOnboardingStep}',
  'onFinish={onFinishOnboarding}',
], 'App must wire manual/automatic onboarding state through its single intent coordinator');

assertIncludes(appShellSource, [
  'isOnboardingActive',
  'onStartOnboarding',
  'onSkipOnboarding',
  '新手引導',
  '結束引導',
  'event.currentTarget',
  '尚未備份',
  '上次備份',
], 'AppShell must expose permanent tour exit, focus restoration trigger, and compact backup status');

assertIncludes(`${appShellSource}\n${eventManagerSource}\n${plannerTabsSource}\n${toolbarSource}\n${floorModalSource}\n${dashboardSource}`, [
  'data-tour="activity-management"',
  'data-tour="activity-management-create"',
  'data-tour="activity-management-dialog-name"',
  'data-tour-action="activity-management-dialog-submit"',
  'data-tour="activity-management-dialog-submit"',
  'data-tour="main-menu"',
  "data-tour={tab.id === 'seating' ? 'seat-map' : undefined}",
  'data-tour="import-list"',
  'data-tour="import-example"',
  'data-tour="export-menu"',
  'dataTour="floor-design-png"',
  'data-tour="floor-preview-generate"',
  'data-tour="floor-preview-download"',
  'data-tour="floor-preview-close"',
  'dataTour="portable-snapshot-export"',
  'data-tour="backup-warning"',
  'data-tour="newlywed-setting"',
], 'Tour targets must be attached to the actual DOM controls and visible app surfaces');

assertIncludes(dashboardSource, [
  '資料只保存在此瀏覽器',
  '清除瀏覽器資料',
  '立即備份',
  '上次備份',
  '備份提醒',
  'lastBackupExportedAt',
], 'Dashboard must explain local data risk and backup reminder state');
assertIncludes(dashboardCss, [
  '.dashboard-home__local-notice',
  '.dashboard-home__local-notice-actions',
], 'Dashboard CSS must style the Local-first data-risk notice');

assert.equal(
  /Firebase|firebaseStatus|useFirebaseStatus|syncToGoogleSheets|performManualSave|btn-sync-sheets|同步試算表|同步到試算表/.test(`${appSource}\n${appShellSource}\n${dashboardSource}\n${onboardingSource}`),
  false,
  'Phase 2 public entry and dashboard must not show Firebase or Google Sheets write-back sync UI'
);

console.log('Phase 2 entry UX smoke passed.');
