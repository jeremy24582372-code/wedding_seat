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
const appShellSource = read('src/components/AppShell.jsx');
const dashboardSource = read('src/components/DashboardHome.jsx');
const onboardingSource = read('src/components/OnboardingOverlay.jsx');
const onboardingCss = read('src/components/OnboardingOverlay.css');
const dashboardCss = read('src/components/DashboardHome.css');

assertIncludes(onboardingSource, [
  '公開版歡迎頁',
  'Wedding Seating 本機版',
  '建立活動',
  '開啟目前活動',
  '開啟空白活動',
  '匯入備份',
  '桌面瀏覽器',
  '匯出完整快照',
  'onImportBackup',
], 'Phase 2 welcome entry must expose create/open/import-backup actions and desktop Local-first copy');

assert.equal(
  /🎉|📋|🖱|🪑|💾/.test(onboardingSource),
  false,
  'Phase 2 welcome entry must not use emoji icons'
);

assertIncludes(onboardingCss, [
  '.onboarding-overlay__step-mark',
  '.onboarding-overlay__entry-actions',
  '.onboarding-overlay__entry-btn',
], 'Phase 2 welcome entry CSS must style the entry actions and non-emoji step marker');

assertIncludes(appSource, [
  'LAST_BACKUP_EXPORTED_STORAGE_KEY',
  'lastBackupExportedAt',
  'handlePortableSnapshotExported',
  'onPortableSnapshotExported: handlePortableSnapshotExported',
  'hasExistingData',
  'onImportBackup={handleOpenSnapshotImport}',
], 'App must wire last backup time and welcome import-backup entry');

assertIncludes(appShellSource, [
  'lastBackupExportedAt',
  '上次備份',
  '尚未匯出備份',
], 'AppShell must display last local save and backup status');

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
