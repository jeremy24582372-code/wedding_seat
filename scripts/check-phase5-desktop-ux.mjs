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
const dashboardSource = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const eventManagerSource = read('src/components/EventManager.jsx');
const confirmSource = read('src/components/ConfirmDialog.jsx');

assertIncludes(dashboardSource, [
  'currentEvent',
  'formatEventSummary',
  '目前活動只存在此裝置的瀏覽器',
  'dashboard-home__local-event',
  '立即備份',
  '匯入備份',
  '清除目前活動資料',
  'onClearCurrentEvent',
  '本機資料',
  '<dt>目前活動</dt>',
], 'Dashboard must make local event context, backup, restore, and clear-current actions visible');

assertIncludes(appSource, [
  'handleClearCurrentEvent',
  'buildClearCurrentEventConfirmConfig',
  'resetAll()',
  '清除目前活動資料',
  '若還需要保留這份排座，請先匯出備份。',
  'onClearCurrentEvent={eventActions.handleClearCurrentEvent}',
], 'App must protect clear-current-data behind a confirmation and wire it to Dashboard');

assertIncludes(`${eventManagerSource}\n${appSource}`, [
  '刪除目前活動',
  'buildEventDeleteConfirmConfig',
  '刪除活動',
], 'Activity deletion must keep explicit dangerous-action confirmation');

assertIncludes(`${confirmSource}\n${appSource}`, [
  'secondaryLabel',
  '覆蓋目前活動',
  '建立新活動',
], 'Overwrite activity and import-as-new must remain explicit choices');

assertIncludes(dashboardCss, [
  '.dashboard-home__local-event',
  '.dashboard-home__danger-action',
  '.dashboard-home__danger-action:hover:not(:disabled)',
], 'Dashboard CSS must style local event context and dangerous action affordance');

assertExcludes(`${appSource}\n${dashboardSource}\n${eventManagerSource}`, [
  'Firebase',
  'firebaseStatus',
  'syncToGoogleSheets',
  '同步試算表',
  '同步到試算表',
], 'Phase 5 desktop UX must not reintroduce Firebase or Google Sheets write-back wording');

console.log('Phase 5 desktop UX smoke passed.');
