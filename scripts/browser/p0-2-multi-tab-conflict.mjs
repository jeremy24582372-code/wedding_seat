/** P0-2: two tabs editing the same activity surface version conflict and resolve via reload-latest or save-as-new without clobbering. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

async function getCurrentTableCount(page) {
  return page.locator('.table-zone').count();
}

async function addManualGuest(page, name) {
  await page.locator('#btn-add-guest').click();
  await page.locator('#guest-name').waitFor();
  await page.locator('#guest-name').fill(name);
  await page.locator('.modal button[type="submit"]').click();
  await page.locator('#guest-name').waitFor({ state: 'detached' });
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
  await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));

  // ── Path A: Stale tab resolves conflict by loading the latest version ─────
  const tab1 = await openApp(browser, server.url, { context });
  const tab2 = await openApp(browser, server.url, { context });
  await openTab(tab1.page, '座位');
  await openTab(tab2.page, '座位');
  const initialTables = await getCurrentTableCount(tab1.page);

  // Tab 2 adds a new table and persists to IndexedDB
  await tab2.page.locator('#btn-add-table').click();
  await tab2.page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTables + 1);
  await tab2.page.waitForTimeout(1000);

  // Tab 1 makes a conflicting local edit -> conflict banner appears
  await addManualGuest(tab1.page, '分頁一草稿客');

  const reloadLatestBtn = tab1.page.getByRole('button', { name: '載入最新版' });
  await reloadLatestBtn.waitFor({ timeout: 5000 });
  await reloadLatestBtn.click();
  await tab1.page.getByText('已載入最新版').first().waitFor();
  await tab1.page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTables + 1);

  const snapshotsAfterReload = await readStore(tab1.page, 'eventSnapshots');
  assert.equal(snapshotsAfterReload[0].appState.tables.length, initialTables + 1, 'Tab 2 added table must remain intact after Tab 1 reloads latest');
  log('雙分頁衝突（載入最新版）：舊分頁提示衝突並載入新分頁新增的桌次，未覆蓋新資料');

  // ── Path B: Stale tab resolves conflict by saving as a new activity ───────
  const tab3 = await openApp(browser, server.url, { context });
  await openTab(tab3.page, '座位');
  const beforeSecondAdd = await getCurrentTableCount(tab2.page);

  // Tab 2 adds another table and saves
  await tab2.page.locator('#btn-add-table').click();
  await tab2.page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, beforeSecondAdd + 1);
  await tab2.page.waitForTimeout(1000);

  // Tab 3 makes a conflicting edit and chooses "另存為新活動"
  await addManualGuest(tab3.page, '分頁三保留客');

  const saveAsNewBtn = tab3.page.getByRole('button', { name: '另存為新活動' });
  await saveAsNewBtn.waitFor({ timeout: 5000 });
  await saveAsNewBtn.click();
  await tab3.page.getByText(/已另存為新活動/).first().waitFor();
  await tab3.page.waitForTimeout(900);

  const events = await readStore(tab3.page, 'events');
  const snapshots = await readStore(tab3.page, 'eventSnapshots');
  assert.equal(events.length, 2, 'saving conflict copy as new activity must create a second event');
  const originalSnap = snapshots.find(s => s.eventId === 'default-event');
  const newSnap = snapshots.find(s => s.eventId !== 'default-event');
  assert.equal(originalSnap.appState.tables.length, beforeSecondAdd + 1, 'original event must preserve Tab 2 added tables');
  assert.ok(newSnap.appState.guests.some(g => g.name === '分頁三保留客'), 'new activity must preserve Tab 3 unsaved guest');
  log('雙分頁衝突（另存為新活動）：原活動桌次完好，舊分頁變更安全存成新活動');

  await tab3.close({ keepContext: true });
  await tab2.close({ keepContext: true });
  await tab1.close();
  await server.close();
}
