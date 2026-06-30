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

const appSource = read('src/App.jsx');
const appShellSource = read('src/components/AppShell.jsx');
const dashboardSource = read('src/components/DashboardHome.jsx');
const eventManagerSource = read('src/components/EventManager.jsx');
const plannerTabsSource = read('src/components/PlannerTabs.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const floorModalSource = read('src/components/FloorDesignExportModal.jsx');
const onboardingSource = read('src/components/OnboardingOverlay.jsx');
const onboardingCss = read('src/components/OnboardingOverlay.css');
const dashboardCss = read('src/components/DashboardHome.css');

const stepIds = [...onboardingSource.matchAll(/id: '([^']+)'/g)].map(match => match[1]);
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

assertIncludes(onboardingSource, [
  'wedding-seat-onboarding-done',
  '先設定新人名稱',
  '新郎名稱',
  '新娘名稱',
  '跳過新手引導',
  '下一步',
  'getBoundingClientRect',
  'scrollIntoView',
  'ResizeObserver',
  "MEASURE_EVENTS = ['resize', 'scroll']",
  'TARGET_MISSING_SKIP_MS',
  'findTourElement',
  'closest?.(`[data-tour="${activeStep.target}"]`)',
], 'OnboardingOverlay must implement first-step required form, localStorage key, spotlight measurement, and safe missing-target handling');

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
  '.onboarding-overlay__step-mark',
], 'Onboarding CSS must style the first-step dialog, modal backdrop, highlight-only spotlight frame, floating card, and step marker');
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
  'onGoToTab={setActiveTab}',
  'onFinish={finishOnboarding}',
], 'App must wire manual/automatic onboarding state, completion persistence, and no-confirm example import while touring');

assertIncludes(appShellSource, [
  'isOnboardingActive',
  'onStartOnboarding',
  'onSkipOnboarding',
  '新手引導',
  '跳過新手引導',
  'data-tour="backup-warning"',
  '尚未備份',
  '上次備份',
], 'AppShell must expose the tour button beside Donate and the backup warning tour target');

assertIncludes(`${eventManagerSource}\n${plannerTabsSource}\n${toolbarSource}\n${floorModalSource}\n${dashboardSource}`, [
  'data-tour="activity-management"',
  'data-tour="activity-management-create"',
  'data-tour="activity-management-dialog"',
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
  'data-tour="backup"',
  'data-tour="newlywed-setting"',
], 'Tour targets must be attached to the actual DOM controls and dashboard panels');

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
