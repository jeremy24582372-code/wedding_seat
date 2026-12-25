/** P1-4: a restore point brings back the settings too, and two tabs do not undo each other. */
import assert from 'node:assert/strict';
import { openApp, openTab, readLocalStorage, readStore } from './lib.mjs';

const PREFIX = 'wedding-seating-event:default-event:';
const SETTINGS = `${PREFIX}workspace-settings:v1`;
const OVERRIDES = {
  label: 'wedding-floor-label-overrides:check',
  venue: 'wedding-floor-venue-overrides:check',
  table: 'wedding-floor-table-overrides:check',
};

async function setNames(page, groom, bride) {
  await openTab(page, '總覽');
  await page.locator('#dashboard-groom-name').fill(groom);
  await page.locator('#dashboard-bride-name').fill(bride);
}

async function importGuest(page, name) {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.waitForFunction(() => document.activeElement?.closest('.import-guests-modal'));
  await page.getByRole('textbox', { name: '第 1 列姓名' }).fill(name);
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
}

/** Canvas size, export settings and positions, which take many gestures to set by hand. */
async function setDesign(page, value) {
  await page.evaluate(({ settingsKey, prefix, keys, value }) => {
    const settings = JSON.parse(localStorage.getItem(settingsKey));
    settings.floorPlan.canvasWidth = 1600 + value * 100;
    settings.floorDesignExport.horizontal = value;
    localStorage.setItem(settingsKey, JSON.stringify(settings));
    Object.values(keys).forEach(key => {
      localStorage.setItem(prefix + key, JSON.stringify({ item: { x: value, y: value } }));
    });
  }, { settingsKey: SETTINGS, prefix: PREFIX, keys: OVERRIDES, value });
  await page.reload();
  await page.locator('.app-shell').waitFor();
}

async function summary(page) {
  await page.waitForTimeout(900);
  const storage = await readLocalStorage(page);
  const settings = JSON.parse(storage[SETTINGS]);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  return {
    groom: settings.coupleNames.groomName,
    canvasWidth: settings.floorPlan.canvasWidth,
    horizontal: settings.floorDesignExport.horizontal,
    overrides: Object.values(OVERRIDES).map(key => JSON.parse(storage[PREFIX + key] ?? '{}').item?.x ?? null),
    guests: snapshot.appState.guests.map(guest => guest.name),
  };
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  // The backup to import later: names 丙, design 2, one guest.
  await setNames(page, '丙郎', '丙娘');
  await importGuest(page, '丙賓客');
  await setDesign(page, 2);
  await openTab(page, '總覽');
  await page.getByRole('button', { name: '立即備份' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '不加密匯出' }).click();
  const backup = await (await downloading).path();

  // What the user has: names 甲, design 1, two guests.
  await setNames(page, '甲郎', '甲娘');
  await importGuest(page, '甲賓客');
  await setDesign(page, 1);
  const original = await summary(page);
  assert.deepEqual(original.overrides, [1, 1, 1]);

  await openTab(page, '總覽');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^匯入備份/ }).click();
  await (await chooser).setFiles(backup);
  await page.getByRole('button', { name: '覆蓋目前活動' }).click();
  await page.getByText(/已覆蓋目前活動/).first().waitFor();
  const overwritten = await summary(page);
  assert.equal(overwritten.groom, '丙郎');
  assert.deepEqual(overwritten.overrides, [2, 2, 2]);
  assert.deepEqual(overwritten.guests, ['丙賓客']);

  await page.locator('[data-restore-point="overwrite-import"]').click();
  const dialog = page.getByRole('dialog');
  assert.match(await dialog.innerText(), /一併還原這個活動的新人名稱、畫布與匯出設定、桌次圖微調/);
  await page.getByRole('button', { name: '還原資料', exact: true }).click();
  await page.getByText('已還原資料與這個活動的設定').first().waitFor();
  assert.equal(await page.locator('#dashboard-groom-name').inputValue(), '甲郎', 'the screen follows');
  assert.deepEqual(await summary(page), original);
  await page.reload();
  await page.locator('#dashboard-groom-name').waitFor();
  assert.equal(await page.locator('#dashboard-groom-name').inputValue(), '甲郎');
  assert.deepEqual(await summary(page), original);
  log('覆蓋匯入後按還原點：賓客、新人名稱、畫布、匯出設定與三種微調都回到覆蓋前');

  // ── Two tabs, one activity ────────────────────────────────────────────────
  const second = await openApp(browser, server.url, { context: app.context });
  await setNames(page, '分頁一郎', '甲娘');
  await openTab(second.page, '總覽');
  assert.equal(await second.page.locator('#dashboard-groom-name').inputValue(), '甲郎', 'the second tab is behind');
  await second.page.locator('#dashboard-bride-name').fill('分頁二娘');
  await second.page.waitForTimeout(300);
  const stored = JSON.parse((await readLocalStorage(page))[SETTINGS]);
  assert.deepEqual(stored.coupleNames, { groomName: '分頁一郎', brideName: '分頁二娘' });
  assert.equal(stored.floorPlan.canvasWidth, 1700);
  log('同一活動兩個分頁各改一欄：兩邊的修改都保留');

  await second.close({ keepContext: true });
  await app.close();
  await server.close();
}
